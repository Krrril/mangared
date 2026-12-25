import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { optionalAuth, requireAuth } from '../middleware/auth.js'
import { requireAdmin } from '../middleware/admin.js'
import { ART_CARD_MAX_PRICE, ART_CARD_MAX_SUPPLY, ART_CARD_MIN_PRICE } from '../constants/wallet.js'
import { buyArtCard, createArtCard, publicArtCard, reviewArtCard } from '../services/artcards.js'
import { WalletError } from '../services/wallet.js'
import { isUploadedFile } from '../services/storage.js'
import { handle, parse } from '../utils/walletRoute.js'

/*
  Авторские карты. Подключается внутри walletRouter, поэтому выключается вместе
  с кошельком.
*/
export const artCardsRouter = Router()

const author = { author: { select: { username: true, displayName: true } } } as const

/** Номера экземпляров, которые уже есть у смотрящего. */
async function serialsOf(userId: string | undefined, cardIds: string[]): Promise<Map<string, number>> {
  if (!userId || cardIds.length === 0) return new Map()
  const rows = await prisma.artCardOwner.findMany({ where: { userId, cardId: { in: cardIds } }, select: { cardId: true, serial: true } })
  return new Map(rows.map((r) => [r.cardId, r.serial]))
}

/** Свежие карты для общей страницы. */
artCardsRouter.get(
  '/latest',
  optionalAuth,
  handle(async (req, res) => {
    const cards = await prisma.artCard.findMany({ where: { status: 'approved' }, orderBy: { createdAt: 'desc' }, take: 48, include: author })
    const mine = await serialsOf(req.userId, cards.map((c) => c.id))
    res.json(cards.map((c) => publicArtCard(c, mine.get(c.id))))
  }),
)

/** Карты одного автора. Сам автор видит все свои, вместе с состоянием проверки. */
artCardsRouter.get(
  '/by/:username',
  optionalAuth,
  handle(async (req, res) => {
    const profile = await prisma.authorProfile.findUnique({
      where: { username: String(req.params.username) },
      select: { id: true, userId: true, _count: { select: { mangas: { where: { status: 'published' } } } } },
    })
    if (!profile) throw new WalletError(404, 'user_not_found', 'Пользователь не найден')
    const own = !!req.userId && profile.userId === req.userId
    const viewer = own ? await prisma.user.findUnique({ where: { id: req.userId! }, select: { isAdmin: true } }) : null
    const cards = await prisma.artCard.findMany({
      where: { authorId: profile.id, ...(own ? {} : { status: 'approved' }) },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: author,
    })
    const mine = await serialsOf(req.userId, cards.map((c) => c.id))
    res.json({
      own,
      canCreate: own && (!!viewer?.isAdmin || profile._count.mangas > 0),
      cards: cards.map((c) => ({ ...publicArtCard(c, mine.get(c.id)), ...(own ? { status: c.status, rejectReason: c.rejectReason } : {}) })),
    })
  }),
)

const price = z.number().int().min(ART_CARD_MIN_PRICE).max(ART_CARD_MAX_PRICE)

artCardsRouter.post(
  '/',
  requireAuth,
  handle(async (req, res) => {
    const input = parse(
      z.object({
        title: z.string().trim().min(2).max(60),
        description: z.string().trim().max(200).nullish(),
        imageUrl: z.string().url().max(500),
        price,
        supply: z.number().int().min(1).max(ART_CARD_MAX_SUPPLY).nullish(),
        // Автор подтверждает, что рисунок его или у него есть на него права.
        rights: z.literal(true),
      }),
      req.body,
    )
    // Только картинки, загруженные через наш сайт: чужая ссылка могла бы измениться после проверки.
    if (!isUploadedFile(input.imageUrl, 'cards')) throw new WalletError(400, 'bad_request', 'Загрузите картинку через форму')
    const card = await createArtCard(req.userId!, input)
    res.status(201).json({ id: card.id, status: card.status })
  }),
)

artCardsRouter.post(
  '/:id/buy',
  requireAuth,
  handle(async (req, res) => {
    const body = parse(z.object({ price: z.number().int() }), req.body)
    res.json(await buyArtCard(req.userId!, String(req.params.id), body.price))
  }),
)

/** Автор меняет цену или убирает карту из продажи. У купивших она остаётся. */
artCardsRouter.patch(
  '/:id',
  requireAuth,
  handle(async (req, res) => {
    const body = parse(z.object({ price: price.optional(), hidden: z.boolean().optional() }), req.body)
    const card = await prisma.artCard.findUnique({ where: { id: String(req.params.id) }, include: { author: { select: { userId: true } } } })
    if (!card || card.author.userId !== req.userId) throw new WalletError(404, 'card_gone', 'Карта не найдена')
    const status = body.hidden === undefined ? undefined : body.hidden ? 'hidden' : 'approved'
    // Убрать и вернуть можно только одобренную: очередь и отказ так не обойти.
    if (status && !['approved', 'hidden'].includes(card.status)) throw new WalletError(409, 'retry', 'Эту карту изменить нельзя')
    await prisma.artCard.updateMany({ where: { id: card.id, status: card.status }, data: { price: body.price, status } })
    res.json({ ok: true })
  }),
)

artCardsRouter.get(
  '/admin/pending',
  requireAuth,
  requireAdmin,
  handle(async (_req, res) => {
    const cards = await prisma.artCard.findMany({ where: { status: 'pending' }, orderBy: { createdAt: 'asc' }, take: 50, include: author })
    res.json(cards.map((c) => publicArtCard(c)))
  }),
)

artCardsRouter.post(
  '/admin/:id',
  requireAuth,
  requireAdmin,
  handle(async (req, res) => {
    const body = parse(z.object({ approve: z.boolean(), reason: z.string().trim().max(200).optional() }), req.body)
    const admin = await prisma.user.findUniqueOrThrow({ where: { id: req.userId! }, select: { name: true } })
    res.json(await reviewArtCard({ id: req.userId!, name: admin.name }, String(req.params.id), body.approve, body.reason))
  }),
)
