import { Router } from 'express'
import { z } from 'zod'
import rateLimit from 'express-rate-limit'
import { prisma } from '../db.js'
import { requireAuth, optionalAuth } from '../middleware/auth.js'
import { containsProfanity } from '../constants/profanity.js'
import { isPremiumActive, visibleFrame } from '../constants/premium.js'
import { requireTurnstile } from '../middleware/turnstile.js'

export const forumRouter = Router()

/*
  Форум: темы и ответы. Читать можно всем, писать только вошедшим. Без
  предварительной модерации (как комментарии и отзывы): барьеры это лимиты
  запросов, словарь стоп-слов и удаление админом. Свою тему или ответ удаляет
  автор, любую запись удаляет админ (soft delete). Текст везде выводится как
  обычный текст, разметки нет.
*/

const PAGE_SIZE = 20
const TITLE_MIN = 5
const TITLE_MAX = 120
const BODY_MIN = 10
const BODY_MAX = 5000
const POST_MAX = 3000

const topicLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Слишком много новых тем, подождите немного' } })
const postLimiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Слишком много ответов, подождите немного' } })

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

type ForumUser = {
  id: string
  name: string
  authorProfile: { username: string; displayName: string; avatarUrl: string | null } | null
  isAdmin: boolean
  premiumUntil: Date | null
  avatarFrame: string | null
  ownedFrames: string[]
  accentColor: string | null
}

function publicUser(u: ForumUser) {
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

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 3)}...` : s)

type TopicRow = {
  id: string
  title: string
  body: string
  createdAt: Date
  lastPostAt: Date
  repliesCount: number
  user: ForumUser
}

const topicCard = (t: TopicRow) => ({
  id: t.id,
  title: t.title,
  preview: cut(t.body, 140),
  createdAt: t.createdAt,
  lastPostAt: t.lastPostAt,
  repliesCount: t.repliesCount,
  author: publicUser(t.user),
})

const listSchema = z.object({
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  q: z.string().trim().max(80).optional(),
})

/** Список тем: свежая активность сверху, поиск по названию, по 20 на страницу. Публично. */
forumRouter.get('/topics', async (req, res) => {
  const parsed = listSchema.safeParse(req.query)
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные параметры запроса' })
    return
  }
  const { page, q } = parsed.data
  const where = { deletedAt: null, ...(q ? { title: { contains: q, mode: 'insensitive' as const } } : {}) }
  const [total, rows] = await Promise.all([
    prisma.forumTopic.count({ where }),
    prisma.forumTopic.findMany({
      where,
      orderBy: { lastPostAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: USER_SELECT } },
    }),
  ])
  res.json({ total, page, pageSize: PAGE_SIZE, topics: rows.map(topicCard) })
})

/** Последние темы для главной. Публично, с коротким кэшем. */
forumRouter.get('/recent', async (_req, res) => {
  const rows = await prisma.forumTopic.findMany({
    where: { deletedAt: null },
    orderBy: { lastPostAt: 'desc' },
    take: 6,
    include: { user: { select: USER_SELECT } },
  })
  res.set('Cache-Control', 'public, max-age=60')
  res.json(rows.map(topicCard))
})

/** Тема целиком: текст и все ответы по порядку (до 300). optionalAuth только чтобы пометить свои записи. */
forumRouter.get('/topics/:id', optionalAuth, async (req, res) => {
  const topic = await prisma.forumTopic.findUnique({ where: { id: req.params.id }, include: { user: { select: USER_SELECT } } })
  if (!topic || topic.deletedAt) {
    res.status(404).json({ error: 'Тема не найдена' })
    return
  }
  const posts = await prisma.forumPost.findMany({
    where: { topicId: topic.id, deletedAt: null },
    orderBy: { createdAt: 'asc' },
    take: 300,
    include: { user: { select: USER_SELECT } },
  })
  res.json({
    topic: { id: topic.id, title: topic.title, body: topic.body, createdAt: topic.createdAt, repliesCount: topic.repliesCount, author: publicUser(topic.user), mine: topic.userId === req.userId },
    posts: posts.map((p) => ({ id: p.id, text: p.text, createdAt: p.createdAt, author: publicUser(p.user), mine: p.userId === req.userId })),
  })
})

const createTopicSchema = z.object({
  title: z.string().trim().min(TITLE_MIN, `Название не короче ${TITLE_MIN} символов`).max(TITLE_MAX, `Название не длиннее ${TITLE_MAX} символов`),
  body: z.string().trim().min(BODY_MIN, `Текст не короче ${BODY_MIN} символов`).max(BODY_MAX, `Текст не длиннее ${BODY_MAX} символов`),
})

forumRouter.post('/topics', requireAuth, topicLimiter, requireTurnstile, async (req, res) => {
  const parsed = createTopicSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }
  const { title, body } = parsed.data
  if (containsProfanity(title) || containsProfanity(body)) {
    res.status(400).json({ error: 'Текст содержит недопустимые слова' })
    return
  }
  const topic = await prisma.forumTopic.create({ data: { userId: req.userId!, title, body } })
  res.status(201).json({ id: topic.id })
})

const createPostSchema = z.object({ text: z.string().trim().min(1, 'Ответ не может быть пустым').max(POST_MAX, `Не длиннее ${POST_MAX} символов`) })

forumRouter.post('/topics/:id/posts', requireAuth, postLimiter, requireTurnstile, async (req, res) => {
  const parsed = createPostSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }
  if (containsProfanity(parsed.data.text)) {
    res.status(400).json({ error: 'Текст содержит недопустимые слова' })
    return
  }
  const topic = await prisma.forumTopic.findUnique({ where: { id: req.params.id }, select: { id: true, userId: true, deletedAt: true } })
  if (!topic || topic.deletedAt) {
    res.status(404).json({ error: 'Тема не найдена' })
    return
  }
  const [post] = await prisma.$transaction([
    prisma.forumPost.create({ data: { topicId: topic.id, userId: req.userId!, text: parsed.data.text }, include: { user: { select: USER_SELECT } } }),
    prisma.forumTopic.update({ where: { id: topic.id }, data: { repliesCount: { increment: 1 }, lastPostAt: new Date() } }),
  ])
  // Автору темы: "в вашей теме ответили". Своим ответам не шлём, а пока прошлое
  // такое уведомление не прочитано, новое не создаём (иначе 20 ответов подряд = 20 строк).
  if (topic.userId !== req.userId) {
    const already = await prisma.notification.findFirst({ where: { userId: topic.userId, type: 'forum_reply', topicId: topic.id, read: false }, select: { id: true } })
    if (!already) {
      await prisma.notification.create({ data: { userId: topic.userId, type: 'forum_reply', actorId: req.userId!, topicId: topic.id } }).catch(() => null)
    }
  }
  res.status(201).json({ id: post.id, text: post.text, createdAt: post.createdAt, author: publicUser(post.user), mine: true })
})

const reportLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Слишком много жалоб, подождите немного' } })

/** Жалоба на тему. Повтор от того же человека не считается ошибкой. */
forumRouter.post('/topics/:id/report', requireAuth, reportLimiter, requireTurnstile, async (req, res) => {
  const topic = await prisma.forumTopic.findUnique({ where: { id: req.params.id }, select: { id: true, deletedAt: true } })
  if (!topic || topic.deletedAt) {
    res.status(404).json({ error: 'Тема не найдена' })
    return
  }
  await prisma.forumReport.create({ data: { kind: 'topic', targetId: topic.id, topicId: topic.id, userId: req.userId! } }).catch(() => null)
  res.status(201).json({ ok: true })
})

/** Жалоба на ответ. */
forumRouter.post('/posts/:id/report', requireAuth, reportLimiter, requireTurnstile, async (req, res) => {
  const post = await prisma.forumPost.findUnique({ where: { id: req.params.id }, select: { id: true, topicId: true, deletedAt: true } })
  if (!post || post.deletedAt) {
    res.status(404).json({ error: 'Ответ не найден' })
    return
  }
  await prisma.forumReport.create({ data: { kind: 'post', targetId: post.id, topicId: post.topicId, userId: req.userId! } }).catch(() => null)
  res.status(201).json({ ok: true })
})

async function canModerate(userId: string, ownerId: string): Promise<boolean> {
  if (userId === ownerId) return true
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true } })
  return !!me?.isAdmin
}

/** Удаляет тему (автор или админ). Ответы остаются в базе, но тема больше не показывается. */
forumRouter.delete('/topics/:id', requireAuth, async (req, res) => {
  const topic = await prisma.forumTopic.findUnique({ where: { id: req.params.id } })
  if (!topic || topic.deletedAt) {
    res.status(404).json({ error: 'Тема не найдена' })
    return
  }
  if (!(await canModerate(req.userId!, topic.userId))) {
    res.status(403).json({ error: 'Можно удалить только свою тему' })
    return
  }
  await prisma.forumTopic.update({ where: { id: topic.id }, data: { deletedAt: new Date() } })
  res.json({ ok: true })
})

/** Удаляет ответ (автор или админ) и уменьшает счётчик ответов в теме. */
forumRouter.delete('/posts/:id', requireAuth, async (req, res) => {
  const post = await prisma.forumPost.findUnique({ where: { id: req.params.id } })
  if (!post || post.deletedAt) {
    res.status(404).json({ error: 'Ответ не найден' })
    return
  }
  if (!(await canModerate(req.userId!, post.userId))) {
    res.status(403).json({ error: 'Можно удалить только свой ответ' })
    return
  }
  await prisma.$transaction([
    prisma.forumPost.update({ where: { id: post.id }, data: { deletedAt: new Date() } }),
    prisma.forumTopic.update({ where: { id: post.topicId }, data: { repliesCount: { decrement: 1 } } }),
  ])
  res.json({ ok: true })
})
