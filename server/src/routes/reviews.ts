import { Router } from 'express'
import { z } from 'zod'
import rateLimit from 'express-rate-limit'
import { prisma } from '../db.js'
import { requireAuth, optionalAuth } from '../middleware/auth.js'
import { containsProfanity } from '../constants/profanity.js'
import { isPremiumActive, visibleFrame } from '../constants/premium.js'
import { requireTurnstile } from '../middleware/turnstile.js'

export const reviewsRouter = Router()

/*
  Отзывы читателей на работы авторов (Originals): оценка 1..10 и текст.
  Один отзыв одного читателя на одну работу, повторная отправка обновляет его.
  Читать можно всем, писать только вошедшим; как и у комментариев, без
  предварительной модерации: барьеры это лимит запросов и словарь стоп-слов.
  Свой отзыв читатель удаляет сам, админ удаляет любой (soft delete).
*/

const MIN_TEXT = 20
const MAX_TEXT = 3000

const reviewLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много отзывов, подождите немного' },
})

const USER_SELECT = {
  id: true,
  name: true,
  authorProfile: { select: { username: true, displayName: true, avatarUrl: true } },
  isAdmin: true,
  premiumUntil: true,
  avatarFrame: true,
  ownedFrames: true,
  accentColor: true,
} as const

type ReviewUser = {
  id: string
  name: string
  authorProfile: { username: string; displayName: string; avatarUrl: string | null } | null
  isAdmin: boolean
  premiumUntil: Date | null
  avatarFrame: string | null
  ownedFrames: string[]
  accentColor: string | null
}

function publicReviewer(u: ReviewUser) {
  const premium = isPremiumActive(u)
  return {
    id: u.id,
    name: u.authorProfile?.displayName ?? u.name,
    avatarUrl: u.authorProfile?.avatarUrl ?? null,
    username: u.authorProfile?.username ?? null,
    isPremium: premium,
    avatarFrame: visibleFrame(u),
    accentColor: premium ? u.accentColor : null,
  }
}

const listQuerySchema = z.object({ mangaId: z.string().min(1) })

/** Отзывы на работу + сводка (средняя оценка и число). Публично; optionalAuth только чтобы пометить свой отзыв. */
reviewsRouter.get('/', optionalAuth, async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query)
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные параметры запроса' })
    return
  }
  const { mangaId } = parsed.data
  const rows = await prisma.review.findMany({
    where: { mangaId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: { user: { select: USER_SELECT } },
    take: 200,
  })
  const count = rows.length
  const average = count > 0 ? Math.round((rows.reduce((n, r) => n + r.score, 0) / count) * 10) / 10 : null
  res.json({
    count,
    average,
    reviews: rows.map((r) => ({
      id: r.id,
      score: r.score,
      text: r.text,
      createdAt: r.createdAt,
      author: publicReviewer(r.user),
      mine: r.userId === req.userId,
    })),
  })
})

/** Свежие отзывы к опубликованным работам для главной. Публично, текст обрезан. */
reviewsRouter.get('/recent', async (_req, res) => {
  const rows = await prisma.review.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: { user: { select: USER_SELECT } },
    take: 40,
  })
  const mangas = await prisma.userManga.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.mangaId))] }, status: 'published' },
    select: { id: true, title: true, coverUrl: true },
  })
  const byId = new Map(mangas.map((m) => [m.id, m]))
  const out = rows
    .filter((r) => byId.has(r.mangaId))
    .slice(0, 6)
    .map((r) => {
      const m = byId.get(r.mangaId)!
      return {
        id: r.id,
        score: r.score,
        text: r.text.length > 220 ? `${r.text.slice(0, 217)}...` : r.text,
        createdAt: r.createdAt,
        author: publicReviewer(r.user),
        manga: { id: m.id, title: m.title, coverUrl: m.coverUrl },
      }
    })
  res.set('Cache-Control', 'public, max-age=60')
  res.json(out)
})

const upsertSchema = z.object({
  mangaId: z.string().min(1),
  score: z.number().int().min(1, 'Оценка от 1 до 10').max(10, 'Оценка от 1 до 10'),
  text: z.string().trim().min(MIN_TEXT, `Отзыв не короче ${MIN_TEXT} символов`).max(MAX_TEXT, `Не длиннее ${MAX_TEXT} символов`),
})

/** Создать или обновить свой отзыв. Только на опубликованную работу; автор не оценивает собственную работу. */
reviewsRouter.post('/', requireAuth, reviewLimiter, requireTurnstile, async (req, res) => {
  const parsed = upsertSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }
  const { mangaId, score, text } = parsed.data
  if (containsProfanity(text)) {
    res.status(400).json({ error: 'Отзыв содержит недопустимые слова' })
    return
  }
  const manga = await prisma.userManga.findUnique({ where: { id: mangaId }, select: { status: true, author: { select: { userId: true } } } })
  if (!manga || manga.status !== 'published') {
    res.status(404).json({ error: 'Работа не найдена' })
    return
  }
  if (manga.author.userId === req.userId) {
    res.status(403).json({ error: 'Автор не может оценить собственную работу' })
    return
  }
  const review = await prisma.review.upsert({
    where: { userId_mangaId: { userId: req.userId!, mangaId } },
    create: { userId: req.userId!, mangaId, score, text },
    update: { score, text, deletedAt: null },
    include: { user: { select: USER_SELECT } },
  })
  res.status(201).json({
    id: review.id,
    score: review.score,
    text: review.text,
    createdAt: review.createdAt,
    author: publicReviewer(review.user),
    mine: true,
  })
})

/** Удаляет свой отзыв; админ может удалить любой. */
reviewsRouter.delete('/:id', requireAuth, async (req, res) => {
  const review = await prisma.review.findUnique({ where: { id: req.params.id } })
  if (!review || review.deletedAt) {
    res.status(404).json({ error: 'Отзыв не найден' })
    return
  }
  if (review.userId !== req.userId) {
    const me = await prisma.user.findUnique({ where: { id: req.userId! }, select: { isAdmin: true } })
    if (!me?.isAdmin) {
      res.status(403).json({ error: 'Можно удалить только свой отзыв' })
      return
    }
  }
  await prisma.review.update({ where: { id: review.id }, data: { deletedAt: new Date() } })
  res.json({ ok: true })
})
