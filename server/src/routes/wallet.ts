import { Router } from 'express'
import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { requireAdmin } from '../middleware/admin.js'
import { isPremiumActive } from '../constants/premium.js'
import { CARDS, CARD_PRICES, MAX_CHAPTER_PRICE, PACK_ODDS, PACK_PRICE, PREMIUM_PLANS, TOPUP_PACKS, authorSharePercent, walletEnabled } from '../constants/wallet.js'
import { WalletError, buyCard, buyPremium, credit, openPack, spend, unlockChapter } from '../services/wallet.js'

export const walletRouter = Router()

/** Фронтенд спрашивает это, чтобы решить, показывать ли кошелёк вообще. */
walletRouter.get('/config', (_req, res) => {
  res.json({ enabled: walletEnabled() })
})

walletRouter.use((_req, res, next) => {
  if (!walletEnabled()) {
    res.status(404).json({ error: 'Кошелёк не включён' })
    return
  }
  next()
})

/** WalletError превращаем в ответ с кодом, по которому фронтенд выбирает перевод. */
function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await fn(req, res)
    } catch (err) {
      if (err instanceof WalletError) {
        res.status(err.status).json({ error: err.message, code: err.code })
        return
      }
      next(err)
    }
  }
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new WalletError(400, 'bad_request', 'Некорректные данные')
  return parsed.data
}

walletRouter.get('/catalog', (_req, res) => {
  res.json({
    topupPacks: TOPUP_PACKS,
    paymentsReady: false,
    premiumPlans: PREMIUM_PLANS,
    cards: CARDS.map((c) => ({ ...c, price: CARD_PRICES[c.rarity] })),
    packPrice: PACK_PRICE,
    packOdds: PACK_ODDS,
    maxChapterPrice: MAX_CHAPTER_PRICE,
  })
})

walletRouter.get(
  '/me',
  requireAuth,
  handle(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { coinBalance: true, isAdmin: true, premiumUntil: true } })
    if (!user) throw new WalletError(404, 'not_found', 'Пользователь не найден')
    const [transactions, cards] = await Promise.all([
      prisma.coinTransaction.findMany({
        where: { userId: req.userId! },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: { id: true, amount: true, kind: true, createdAt: true },
      }),
      prisma.userCard.findMany({ where: { userId: req.userId! }, select: { cardId: true } }),
    ])
    res.json({
      balance: user.coinBalance,
      isPremium: isPremiumActive(user),
      premiumUntil: user.premiumUntil,
      transactions,
      cards: cards.map((c) => c.cardId),
    })
  }),
)

walletRouter.post(
  '/premium',
  requireAuth,
  handle(async (req, res) => {
    const { planId } = parse(z.object({ planId: z.string() }), req.body)
    res.json(await buyPremium(req.userId!, planId))
  }),
)

walletRouter.post(
  '/unlock',
  requireAuth,
  handle(async (req, res) => {
    const { chapterId, price } = parse(z.object({ chapterId: z.string().uuid(), price: z.number().int().positive() }), req.body)
    res.json(await unlockChapter(req.userId!, chapterId, price))
  }),
)

walletRouter.post(
  '/cards/buy',
  requireAuth,
  handle(async (req, res) => {
    const { cardId } = parse(z.object({ cardId: z.string() }), req.body)
    res.json(await buyCard(req.userId!, cardId))
  }),
)

walletRouter.post(
  '/cards/pack',
  requireAuth,
  handle(async (req, res) => {
    res.json(await openPack(req.userId!))
  }),
)

// Сюда подключается платёжный сервис: его уведомление об оплате должно звать
// credit() с externalId = номер платежа, тогда повтор не зачислит монеты дважды.
walletRouter.post('/topup', requireAuth, (_req, res) => {
  res.status(503).json({ error: 'Пополнение пока не подключено', code: 'payments_not_ready' })
})

/** Цену главы ставит только автор работы (0 = бесплатно). */
walletRouter.put(
  '/chapters/:chapterId/price',
  requireAuth,
  handle(async (req, res) => {
    const { price } = parse(z.object({ price: z.number().int().min(0).max(MAX_CHAPTER_PRICE) }), req.body)
    const chapter = await prisma.chapter.findUnique({
      where: { id: req.params.chapterId },
      select: { id: true, manga: { select: { author: { select: { userId: true } } } } },
    })
    if (!chapter || chapter.manga.author.userId !== req.userId) throw new WalletError(404, 'not_found', 'Глава не найдена')
    await prisma.chapter.update({ where: { id: chapter.id }, data: { priceCoins: price } })
    res.json({ priceCoins: price })
  }),
)

/** Сколько заработал автор на продажах глав. */
walletRouter.get(
  '/earnings',
  requireAuth,
  handle(async (req, res) => {
    const author = await prisma.authorProfile.findUnique({ where: { userId: req.userId! }, select: { id: true } })
    const totals = author
      ? await prisma.chapterUnlock.aggregate({ where: { authorId: author.id }, _sum: { authorShare: true }, _count: true })
      : null
    res.json({ sales: totals?._count ?? 0, earned: totals?._sum.authorShare ?? 0, sharePercent: authorSharePercent() })
  }),
)

/** Ручная выдача (или исправление) монет администратором. Пока это единственный способ пополнить кошелёк. */
walletRouter.post(
  '/admin/grant',
  requireAuth,
  requireAdmin,
  handle(async (req, res) => {
    const { login, amount, note } = parse(
      z.object({
        login: z.string().trim().min(1).max(200),
        amount: z.number().int().min(-100000).max(100000).refine((n) => n !== 0),
        note: z.string().trim().max(200).optional(),
      }),
      req.body,
    )
    const target = login.includes('@')
      ? await prisma.user.findFirst({ where: { email: { equals: login, mode: 'insensitive' } }, select: { id: true, name: true } })
      : (await prisma.authorProfile.findFirst({ where: { username: { equals: login, mode: 'insensitive' } }, select: { user: { select: { id: true, name: true } } } }))?.user
    if (!target) throw new WalletError(404, 'user_not_found', 'Пользователь не найден')
    const admin = await prisma.user.findUniqueOrThrow({ where: { id: req.userId! }, select: { name: true } })
    const balance = await prisma.$transaction(async (tx) => {
      const next = amount > 0 ? await credit(tx, target.id, amount, 'grant', { note }) : await spend(tx, target.id, -amount, 'grant', undefined, note)
      await tx.adminActionLog.create({
        data: { adminId: req.userId!, adminName: admin.name, action: 'wallet.grant', targetType: 'user', targetId: target.id, details: `${target.name}: ${amount}` },
      })
      return next
    })
    res.json({ balance, name: target.name })
  }),
)
