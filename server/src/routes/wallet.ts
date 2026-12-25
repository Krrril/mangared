import { Router } from 'express'
import { artCardsRouter } from './artcards.js'
import { publicArtCard } from '../services/artcards.js'
import { handle, parse } from '../utils/walletRoute.js'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth } from '../middleware/auth.js'
import { requireAdmin } from '../middleware/admin.js'
import { PREMIUM_FRAMES, isPremiumActive } from '../constants/premium.js'
import { CARDS, CARD_PRICES, ART_CARD_FEE, ART_CARD_MAX_PRICE, ART_CARD_MIN_PRICE, DAILY_REWARDS, FRAME_PRICE, MAX_CHAPTER_PRICE, PACK_ODDS, PACK_PRICE, PREMIUM_PLANS, SPARK_PACK_ODDS, SPARK_PACK_PRICE, TOPUP_PACKS, authorSharePercent, walletEnabled } from '../constants/wallet.js'
import { WalletError, buyCard, buyFrame, buyPremium, claimDaily, credit, dailyState, openPack, spend, unlockChapter } from '../services/wallet.js'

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

walletRouter.use('/artcards', artCardsRouter)

walletRouter.get('/catalog', (_req, res) => {
  res.json({
    topupPacks: TOPUP_PACKS,
    paymentsReady: false,
    premiumPlans: PREMIUM_PLANS,
    cards: CARDS.map((c) => ({ ...c, price: CARD_PRICES[c.rarity] })),
    packPrice: PACK_PRICE,
    packOdds: PACK_ODDS,
    sparkPackPrice: SPARK_PACK_PRICE,
    sparkPackOdds: SPARK_PACK_ODDS,
    dailyRewards: DAILY_REWARDS,
    maxChapterPrice: MAX_CHAPTER_PRICE,
    framePrice: FRAME_PRICE,
    artCard: { fee: ART_CARD_FEE, minPrice: ART_CARD_MIN_PRICE, maxPrice: ART_CARD_MAX_PRICE, sharePercent: authorSharePercent() },
  })
})

walletRouter.get(
  '/me',
  requireAuth,
  handle(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { coinBalance: true, sparks: true, dailyStreak: true, lastDailyAt: true, isAdmin: true, premiumUntil: true, avatarFrame: true, ownedFrames: true } })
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
      sparks: user.sparks,
      daily: (({ available, streak }) => ({ available, streak }))(dailyState(user.lastDailyAt, user.dailyStreak)),
      isPremium: isPremiumActive(user),
      premiumUntil: user.premiumUntil,
      avatarFrame: user.avatarFrame,
      ownedFrames: user.ownedFrames ?? [],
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
  '/daily',
  requireAuth,
  handle(async (req, res) => {
    res.json(await claimDaily(req.userId!))
  }),
)

walletRouter.post(
  '/cards/pack',
  requireAuth,
  handle(async (req, res) => {
    const { currency } = parse(z.object({ currency: z.enum(['coins', 'sparks']).default('coins') }), req.body ?? {})
    res.json(await openPack(req.userId!, currency))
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

/** Одна цена на всю работу: первые freeFirst глав остаются бесплатными, чтобы читателю было с чего начать. */
walletRouter.put(
  '/mangas/:mangaId/price',
  requireAuth,
  handle(async (req, res) => {
    const { price, freeFirst } = parse(
      z.object({ price: z.number().int().min(0).max(MAX_CHAPTER_PRICE), freeFirst: z.number().int().min(0).max(10000) }),
      req.body,
    )
    const manga = await prisma.userManga.findUnique({
      where: { id: req.params.mangaId },
      select: { author: { select: { userId: true } }, chapters: { orderBy: { number: 'asc' }, select: { id: true } } },
    })
    if (!manga || manga.author.userId !== req.userId) throw new WalletError(404, 'not_found', 'Работа не найдена')
    const ids = manga.chapters.map((c) => c.id)
    await prisma.$transaction([
      prisma.chapter.updateMany({ where: { id: { in: ids.slice(0, freeFirst) } }, data: { priceCoins: 0 } }),
      prisma.chapter.updateMany({ where: { id: { in: ids.slice(freeFirst) } }, data: { priceCoins: price } }),
    ])
    res.json({ paid: price > 0 ? Math.max(ids.length - freeFirst, 0) : 0 })
  }),
)

/** Опубликованные работы с платными главами: ряд «Эксклюзивы» на главной. 18+ туда не попадают. */
walletRouter.get(
  '/exclusive',
  handle(async (_req, res) => {
    const works = await prisma.userManga.findMany({
      where: { status: 'published', ageRating: { notIn: ['eighteen_plus', 'unrated'] }, chapters: { some: { priceCoins: { gt: 0 } } } },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: { id: true, title: true, coverUrl: true, _count: { select: { chapters: { where: { priceCoins: { gt: 0 } } } } } },
    })
    res.json(works.map(({ _count, ...w }) => ({ ...w, paidChapters: _count.chapters })))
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
    const cards = author
      ? await prisma.artCardOwner.aggregate({ where: { card: { authorId: author.id, status: { not: 'rejected' } } }, _sum: { authorShare: true }, _count: true })
      : null
    res.json({
      sales: totals?._count ?? 0,
      earned: totals?._sum.authorShare ?? 0,
      cardSales: cards?._count ?? 0,
      cardEarned: cards?._sum.authorShare ?? 0,
      sharePercent: authorSharePercent(),
    })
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

// 'wanderer' оставлен в списке рамок только ради старых записей, его не продаём.
const frameSchema = z.enum(PREMIUM_FRAMES).refine((id) => id !== 'wanderer')

walletRouter.post(
  '/frames/buy',
  requireAuth,
  handle(async (req, res) => {
    const { frame } = parse(z.object({ frame: frameSchema }), req.body)
    res.json(await buyFrame(req.userId!, frame))
  }),
)

/** Надеть купленную (с Premium любую) или снять (frame: null). */
walletRouter.post(
  '/frames/equip',
  requireAuth,
  handle(async (req, res) => {
    const { frame } = parse(z.object({ frame: frameSchema.nullable() }), req.body)
    if (frame) {
      const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { isAdmin: true, premiumUntil: true, ownedFrames: true } })
      if (!isPremiumActive(user) && !user?.ownedFrames?.includes(frame)) throw new WalletError(403, 'frame_locked', 'Сначала купите эту рамку')
    }
    await prisma.user.update({ where: { id: req.userId! }, data: { avatarFrame: frame } })
    res.json({ avatarFrame: frame })
  }),
)

/** Витрина в профиле: какие карточки собрал человек. */
walletRouter.get(
  '/users/:username/cards',
  handle(async (req, res) => {
    const profile = await prisma.authorProfile.findUnique({ where: { username: String(req.params.username) }, select: { userId: true } })
    if (!profile) throw new WalletError(404, 'user_not_found', 'Пользователь не найден')
    const owned = await prisma.userCard.findMany({ where: { userId: profile.userId }, select: { cardId: true } })
    const ids = new Set(owned.map((c) => c.cardId))
    const rank = { legendary: 0, rare: 1, common: 2 }
    const cards = CARDS.filter((c) => ids.has(c.id)).sort((a, b) => rank[a.rarity] - rank[b.rarity])
    const art = await prisma.artCardOwner.findMany({
      where: { userId: profile.userId, card: { status: { in: ['approved', 'hidden'] } } },
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: { card: { include: { author: { select: { username: true, displayName: true } } } } },
    })
    res.json({ total: CARDS.length, cards, art: art.map((o) => publicArtCard(o.card, o.serial)) })
  }),
)
