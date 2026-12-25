import { randomInt } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { isPremiumActive, isPremiumForever } from '../constants/premium.js'
import { CARDS, CARD_PRICES, DAILY_REWARDS, FRAME_PRICE, PACK_ODDS, PACK_PRICE, PREMIUM_PLANS, SPARK_PACK_ODDS, SPARK_PACK_PRICE, authorSharePercent } from '../constants/wallet.js'
import type { CardRarity } from '../constants/wallet.js'

/*
  Все движения монет идут через spend/credit внутри транзакции: баланс не может
  уйти в минус (условие в самом UPDATE), каждое движение пишется в журнал.
*/

export class WalletError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

type Tx = Prisma.TransactionClient

const isDuplicate = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002'

async function balanceOf(tx: Tx, userId: string): Promise<number> {
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { coinBalance: true } })
  return user.coinBalance
}

export async function spend(tx: Tx, userId: string, amount: number, kind: string, refId?: string, note?: string): Promise<number> {
  const updated = await tx.user.updateMany({
    where: { id: userId, coinBalance: { gte: amount } },
    data: { coinBalance: { decrement: amount } },
  })
  if (updated.count === 0) throw new WalletError(402, 'insufficient', 'Не хватает монет')
  const balance = await balanceOf(tx, userId)
  await tx.coinTransaction.create({ data: { userId, amount: -amount, balanceAfter: balance, kind, refId, note } })
  return balance
}

/** externalId защищает от повторного зачисления одного и того же платежа (уникален в базе). */
export async function credit(tx: Tx, userId: string, amount: number, kind: string, opts: { note?: string; externalId?: string } = {}): Promise<number> {
  await tx.user.update({ where: { id: userId }, data: { coinBalance: { increment: amount } } })
  const balance = await balanceOf(tx, userId)
  await tx.coinTransaction.create({ data: { userId, amount, balanceAfter: balance, kind, ...opts } })
  return balance
}

/** Может ли зритель читать платную главу: админ, сам автор или купивший. */
export async function canReadChapter(userId: string | undefined, chapter: { id: string; priceCoins: number; manga: { authorId: string } }): Promise<boolean> {
  if (chapter.priceCoins <= 0) return true
  if (!userId) return false
  const [user, author, unlock] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true } }),
    prisma.authorProfile.findUnique({ where: { id: chapter.manga.authorId }, select: { userId: true } }),
    prisma.chapterUnlock.findUnique({ where: { userId_chapterId: { userId, chapterId: chapter.id } } }),
  ])
  return !!user?.isAdmin || author?.userId === userId || !!unlock
}

export async function unlockChapter(userId: string, chapterId: string, expectedPrice: number) {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { manga: { select: { authorId: true, status: true, author: { select: { userId: true } } } } },
  })
  if (!chapter || chapter.manga.status !== 'published') throw new WalletError(404, 'not_found', 'Глава не найдена')
  if (chapter.priceCoins <= 0 || chapter.manga.author.userId === userId) throw new WalletError(400, 'free', 'Эта глава открыта без оплаты')
  if (chapter.priceCoins !== expectedPrice) throw new WalletError(409, 'price_changed', 'Цена изменилась, обновите страницу')

  const price = chapter.priceCoins
  try {
    return await prisma.$transaction(async (tx) => {
      // Сначала запись о покупке: уникальная пара пользователь+глава не даст списать дважды.
      await tx.chapterUnlock.create({
        data: { userId, chapterId, authorId: chapter.manga.authorId, priceCoins: price, authorShare: Math.floor((price * authorSharePercent()) / 100) },
      })
      return { balance: await spend(tx, userId, price, 'chapter', chapterId) }
    })
  } catch (err) {
    if (!isDuplicate(err)) throw err
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { coinBalance: true } })
    return { balance: user.coinBalance }
  }
}

export async function buyPremium(userId: string, planId: string) {
  const plan = PREMIUM_PLANS.find((p) => p.id === planId)
  if (!plan) throw new WalletError(400, 'bad_plan', 'Неизвестный срок Premium')

  return prisma.$transaction(async (tx) => {
    // Списание первым: оно блокирует строку пользователя, поэтому две покупки подряд складываются, а не перетирают друг друга.
    const balance = await spend(tx, userId, plan.coins, 'premium', plan.id)
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { isAdmin: true, premiumUntil: true } })
    if (user.isAdmin || isPremiumForever(user.premiumUntil)) throw new WalletError(409, 'already_forever', 'Premium у вас уже бессрочный')
    const base = isPremiumActive(user) ? user.premiumUntil!.getTime() : Date.now()
    const until = new Date(base + plan.days * 24 * 3600 * 1000)
    await tx.user.update({ where: { id: userId }, data: { premiumUntil: until } })
    await tx.premiumGrant.create({ data: { userId, grantedBy: userId, grantedByName: 'Кошелёк', until, note: `Куплено за ${plan.coins} монет` } })
    return { balance, premiumUntil: until }
  })
}

export async function buyCard(userId: string, cardId: string) {
  const card = CARDS.find((c) => c.id === cardId)
  if (!card) throw new WalletError(404, 'not_found', 'Карточка не найдена')
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.userCard.create({ data: { userId, cardId, source: 'shop' } })
      return { cardId, balance: await spend(tx, userId, CARD_PRICES[card.rarity], 'card', cardId) }
    })
  } catch (err) {
    if (isDuplicate(err)) throw new WalletError(409, 'owned', 'Эта карточка у вас уже есть')
    throw err
  }
}

/** Случайная карточка из тех, которых ещё нет; пустые редкости из розыгрыша исключаются. */
export function pickCard(owned: ReadonlySet<string>, odds: Record<CardRarity, number> = PACK_ODDS, roll: (max: number) => number = randomInt): string | null {
  const pools = (Object.keys(odds) as CardRarity[])
    .map((rarity) => ({ weight: odds[rarity], cards: CARDS.filter((c) => c.rarity === rarity && !owned.has(c.id)) }))
    .filter((p) => p.cards.length > 0)
  if (pools.length === 0) return null
  let point = roll(pools.reduce((sum, p) => sum + p.weight, 0))
  const pool = pools.find((p) => (point -= p.weight) < 0) ?? pools[pools.length - 1]
  return pool.cards[roll(pool.cards.length)].id
}

export async function buyFrame(userId: string, frame: string) {
  return prisma.$transaction(async (tx) => {
    // Условие «ещё не куплена» стоит в самом UPDATE: два нажатия подряд не спишут дважды.
    const added = await tx.user.updateMany({
      where: { id: userId, NOT: { ownedFrames: { has: frame } } },
      data: { ownedFrames: { push: frame }, avatarFrame: frame },
    })
    if (added.count === 0) throw new WalletError(409, 'frame_owned', 'Эта рамка у вас уже есть')
    return { balance: await spend(tx, userId, FRAME_PRICE, 'frame', frame) }
  })
}

export async function openPack(userId: string, currency: 'coins' | 'sparks' = 'coins') {
  const owned = await prisma.userCard.findMany({ where: { userId }, select: { cardId: true } })
  const cardId = pickCard(new Set(owned.map((c) => c.cardId)), currency === 'sparks' ? SPARK_PACK_ODDS : PACK_ODDS)
  if (!cardId) throw new WalletError(409, 'collection_complete', 'Вы собрали все карточки')
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.userCard.create({ data: { userId, cardId, source: currency === 'sparks' ? 'spark_pack' : 'pack' } })
      if (currency === 'coins') return { cardId, balance: await spend(tx, userId, PACK_PRICE, 'pack', cardId) }
      const paid = await tx.user.updateMany({ where: { id: userId, sparks: { gte: SPARK_PACK_PRICE } }, data: { sparks: { decrement: SPARK_PACK_PRICE } } })
      if (paid.count === 0) throw new WalletError(402, 'no_sparks', 'Не хватает искр')
      return { cardId }
    })
  } catch (err) {
    if (isDuplicate(err)) throw new WalletError(409, 'retry', 'Попробуйте открыть пак ещё раз')
    throw err
  }
}

const startOfDay = (time: number) => Math.floor(time / 86_400_000) * 86_400_000

/** Какой день подряд будет следующим и можно ли забрать награду сегодня (сутки по UTC). */
export function dailyState(lastDailyAt: Date | null, streak: number, now = Date.now()) {
  const today = startOfDay(now)
  const last = lastDailyAt ? startOfDay(lastDailyAt.getTime()) : null
  if (last === today) return { available: false, streak, today }
  return { available: true, streak: last === today - 86_400_000 ? streak + 1 : 1, today }
}

export async function claimDaily(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { lastDailyAt: true, dailyStreak: true } })
  const state = dailyState(user.lastDailyAt, user.dailyStreak)
  const claimed = () => new WalletError(409, 'claimed', 'Сегодня награда уже получена')
  if (!state.available) throw claimed()
  const reward = DAILY_REWARDS[(state.streak - 1) % DAILY_REWARDS.length]
  // Условие по дате стоит в самом UPDATE, поэтому два нажатия подряд не дадут две награды.
  const updated = await prisma.user.updateMany({
    where: { id: userId, OR: [{ lastDailyAt: null }, { lastDailyAt: { lt: new Date(state.today) } }] },
    data: { sparks: { increment: reward }, lastDailyAt: new Date(), dailyStreak: state.streak },
  })
  if (updated.count === 0) throw claimed()
  return { reward, streak: state.streak }
}

/**
 * Вызывать в той же транзакции перед удалением работы, главы или аккаунта автора:
 * за купленные главы и карты монеты возвращаются, эти продажи автору не
 * засчитываются. Сначала удаляется строка покупки, и монеты начисляются только
 * тому, кто её удалил: два одновременных удаления не вернут деньги дважды.
 */
export async function refundRemoved(tx: Tx, { chapterIds, cardAuthorId, note }: { chapterIds: string[]; cardAuthorId?: string; note: string }) {
  for (const unlock of await tx.chapterUnlock.findMany({ where: { chapterId: { in: chapterIds } } })) {
    const removed = await tx.chapterUnlock.deleteMany({ where: { id: unlock.id } })
    if (removed.count) await credit(tx, unlock.userId, unlock.priceCoins, 'unlock_refund', { note })
  }
  if (!cardAuthorId) return
  // У отклонённых карт монеты покупателям уже вернули при снятии.
  const owners = await tx.artCardOwner.findMany({ where: { card: { authorId: cardAuthorId, status: { not: 'rejected' } } }, include: { card: { select: { title: true } } } })
  for (const owner of owners) {
    const removed = await tx.artCardOwner.deleteMany({ where: { id: owner.id } })
    if (removed.count) await credit(tx, owner.userId, owner.pricePaid, 'artcard_refund', { note: owner.card.title })
  }
}
