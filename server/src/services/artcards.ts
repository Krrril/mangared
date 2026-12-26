import { Prisma } from '@prisma/client'
import type { NotificationType } from '@prisma/client'
import { prisma } from '../db.js'
import { ART_CARD_FEE, ART_CARD_MAX_PENDING, authorSharePercent } from '../constants/wallet.js'
import { WalletError, credit, spend } from './wallet.js'

/** Уведомление не должно ломать саму покупку или проверку, поэтому ошибки глотаем. */
async function notify(userId: string, type: NotificationType, cardId: string, actorId?: string) {
  await prisma.notification.create({ data: { userId, type, cardId, actorId } }).catch((err) => console.error('card notification failed', err))
}

export interface NewArtCard {
  title: string
  description?: string | null
  imageUrl: string
  price: number
  supply?: number | null
}

/**
 * Карту может создать автор с опубликованной работой. Карты администратора
 * считаются официальными: без сбора и без проверки.
 */
export async function createArtCard(userId: string, input: NewArtCard) {
  const [user, author] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true } }),
    prisma.authorProfile.findUnique({ where: { userId }, select: { id: true, _count: { select: { mangas: { where: { status: 'published' } } } } } }),
  ])
  if (!user || !author) throw new WalletError(403, 'card_author_only', 'Карты создают авторы')
  const official = user.isAdmin
  // Адрес картинки виден всем: без этой проверки чужой рисунок можно было бы выпустить своей картой.
  const taken = await prisma.artCard.findFirst({ where: { imageUrl: input.imageUrl, authorId: { not: author.id } }, select: { id: true } })
  if (taken) throw new WalletError(409, 'card_image_taken', 'Эта картинка уже используется в чужой карте')
  if (!official && author._count.mangas === 0) throw new WalletError(403, 'card_author_only', 'Сначала опубликуйте свою работу')

  const card = await prisma.$transaction(async (tx) => {
    const fee = official ? 0 : ART_CARD_FEE
    // Списание идёт первым: оно блокирует строку пользователя, и проверка очереди ниже не обгоняется вторым запросом.
    if (fee) await spend(tx, userId, fee, 'artcard_fee')
    if (!official) {
      const pending = await tx.artCard.count({ where: { authorId: author.id, status: 'pending' } })
      if (pending >= ART_CARD_MAX_PENDING) throw new WalletError(409, 'card_queue_full', 'Дождитесь проверки предыдущих карт')
    }
    return tx.artCard.create({
      data: {
        authorId: author.id,
        title: input.title,
        description: input.description || null,
        imageUrl: input.imageUrl,
        price: input.price,
        supply: input.supply ?? null,
        official,
        status: official ? 'approved' : 'pending',
        feePaid: fee,
      },
    })
  })
  // Без этого о карте в очереди можно узнать только случайно, а автор уже заплатил и ждёт.
  if (!official) {
    const admins = await prisma.user.findMany({ where: { isAdmin: true }, select: { id: true } })
    for (const a of admins) await notify(a.id, 'card_pending', card.id, userId)
  }
  return card
}

export async function buyArtCard(userId: string, cardId: string, expectedPrice: number) {
  const card = await prisma.artCard.findUnique({ where: { id: cardId }, include: { author: { select: { userId: true } } } })
  if (!card || card.status !== 'approved') throw new WalletError(404, 'card_gone', 'Эта карта не продаётся')
  if (card.author.userId === userId) throw new WalletError(400, 'card_own', 'Это ваша карта')
  if (card.price !== expectedPrice) throw new WalletError(409, 'price_changed', 'Цена изменилась, обновите страницу')

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Счётчик растёт одним UPDATE с условием на тираж: лишний экземпляр не появится даже при одновременных покупках.
      const taken = await tx.artCard.updateMany({
        where: { id: cardId, status: 'approved', price: expectedPrice, OR: [{ supply: null }, { sold: { lt: tx.artCard.fields.supply } }] },
        data: { sold: { increment: 1 } },
      })
      if (taken.count === 0) throw new WalletError(409, 'card_sold_out', 'Тираж закончился')
      const { sold } = await tx.artCard.findUniqueOrThrow({ where: { id: cardId }, select: { sold: true } })
      const authorShare = card.official ? 0 : Math.floor((expectedPrice * authorSharePercent()) / 100)
      await tx.artCardOwner.create({ data: { cardId, userId, serial: sold, pricePaid: expectedPrice, authorShare } })
      const balance = await spend(tx, userId, expectedPrice, 'artcard', cardId)
      return { serial: sold, balance }
    })
    await notify(card.author.userId, 'card_sold', cardId, userId)
    return result
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new WalletError(409, 'owned', 'Эта карточка у вас уже есть')
    }
    throw err
  }
}

/** Решение администратора. Отклонённой на проверке карте возвращаем сбор. Снять можно и уже одобренную. */
export async function reviewArtCard(admin: { id: string; name: string }, cardId: string, approve: boolean, reason?: string) {
  const done = await prisma.$transaction(async (tx) => {
    const before = await tx.artCard.findUnique({ where: { id: cardId }, include: { author: { select: { userId: true } } } })
    if (!before) throw new WalletError(404, 'card_gone', 'Карта не найдена')
    const from = approve ? ['pending'] : ['pending', 'approved', 'hidden']
    const changed = await tx.artCard.updateMany({
      where: { id: cardId, status: before.status, AND: { status: { in: from } } },
      data: { status: approve ? 'approved' : 'rejected', rejectReason: approve ? null : reason || null, reviewedAt: new Date() },
    })
    if (changed.count === 0) throw new WalletError(409, 'retry', 'Карта уже проверена')
    if (!approve && before.status === 'pending' && before.feePaid > 0) {
      await credit(tx, before.author.userId, before.feePaid, 'artcard_refund', { note: before.title })
    }
    // Сайт убрал уже проданную карту: покупателям возвращаем монеты, автору эти продажи не засчитываются.
    let buyers: string[] = []
    if (!approve && before.status !== 'pending') {
      const owners = await tx.artCardOwner.findMany({ where: { cardId } })
      for (const o of owners) await credit(tx, o.userId, o.pricePaid, 'artcard_refund', { note: before.title })
      await tx.artCardOwner.updateMany({ where: { cardId }, data: { authorShare: 0 } })
      buyers = owners.map((o) => o.userId)
    }
    await tx.adminActionLog.create({
      data: { adminId: admin.id, adminName: admin.name, action: approve ? 'artcard.approve' : 'artcard.reject', targetType: 'artcard', targetId: cardId, details: before.title },
    })
    return { authorUserId: before.author.userId, buyers }
  })
  // Свои официальные карты администратору напоминать незачем.
  if (done.authorUserId !== admin.id) await notify(done.authorUserId, approve ? 'card_approved' : 'card_rejected', cardId)
  for (const buyer of done.buyers) await notify(buyer, 'card_refunded', cardId)
  return { status: approve ? 'approved' : 'rejected', refunded: done.buyers.length }
}

type CardRow = Prisma.ArtCardGetPayload<{ include: { author: { select: { username: true; displayName: true } } } }>

/** Что видно снаружи о карте. mine: номер экземпляра у смотрящего, если он её купил. */
export function publicArtCard(card: CardRow, mine?: number) {
  return {
    id: card.id,
    title: card.title,
    description: card.description,
    imageUrl: card.imageUrl,
    price: card.price,
    supply: card.supply,
    sold: card.sold,
    official: card.official,
    author: { username: card.author.username, name: card.author.displayName },
    serial: mine ?? null,
  }
}
