import { Router } from 'express'
import { z } from 'zod'
import rateLimit from 'express-rate-limit'
import { prisma } from '../db.js'
import { optionalAuth } from '../middleware/auth.js'
import { clientKey } from '../utils/clientKey.js'

export const bugReportsRouter = Router()

/*
  «Нашли неисправность?»: писать может и гость, поэтому барьеры это лимит по
  клиенту и скрытое поле website, которое заполняют только боты. Читает и
  закрывает сообщения админ (routes/admin.ts).
*/

const limiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientKey,
  validate: { keyGeneratorIpFallback: false },
  message: { error: 'Слишком много сообщений, подождите немного' },
})

const schema = z.object({
  text: z.string().trim().min(10).max(2000),
  contact: z.string().trim().max(100).optional(),
  page: z.string().max(300).startsWith('/').optional(),
  website: z.string().max(200).optional(),
})

/*
  Читалка сама сообщает о главе, где страница так и не открылась. Одна открытая
  запись на главу, повторы только увеличивают счётчик. Список открытых глав
  доступен без входа: в нём только адрес главы, язык и число сообщений.
*/
const AUTO_TEXT_RE = /^\[авто\] Не открылись страницы главы \(язык ([a-z-]{2,8})\)\. Сообщений: (\d+)$/
const CHAPTER_PATH_RE = /^\/title\/[0-9a-f-]{36}\/read\/[0-9a-f-]{36}$/
const MAX_OPEN_AUTO = 50

const autoText = (language: string, count: number) => `[авто] Не открылись страницы главы (язык ${language}). Сообщений: ${count}`
const openAuto = { resolvedAt: null, contact: null, text: { startsWith: '[авто] ' } }

const readerLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientKey,
  validate: { keyGeneratorIpFallback: false },
  message: { error: 'Слишком много сообщений, подождите немного' },
})

const readerSchema = z.object({
  titleId: z.string().uuid(),
  chapterId: z.string().uuid(),
  language: z.string().regex(/^[a-z]{2}(-[a-z]{2,4})?$/),
})

bugReportsRouter.post('/reader', readerLimiter, async (req, res) => {
  const parsed = readerSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректный репорт' })
    return
  }
  const { titleId, chapterId, language } = parsed.data
  const page = `/title/${titleId}/read/${chapterId}`.toLowerCase()
  const existing = await prisma.bugReport.findFirst({ where: { ...openAuto, page } })
  if (existing) {
    const count = Number(AUTO_TEXT_RE.exec(existing.text)?.[2] ?? 1) + 1
    await prisma.bugReport.update({ where: { id: existing.id }, data: { text: autoText(language, count) } })
  } else if ((await prisma.bugReport.count({ where: openAuto })) < MAX_OPEN_AUTO) {
    await prisma.bugReport.create({
      data: { text: autoText(language, 1), page, userAgent: req.get('user-agent')?.slice(0, 300) ?? null },
    })
  }
  res.status(202).json({ ok: true })
})

bugReportsRouter.get('/reader', async (_req, res) => {
  const rows = await prisma.bugReport.findMany({
    where: openAuto,
    orderBy: { createdAt: 'desc' },
    take: MAX_OPEN_AUTO,
    select: { text: true, page: true, createdAt: true },
  })
  res.json(
    rows.flatMap((r) => {
      const m = AUTO_TEXT_RE.exec(r.text)
      return m && r.page && CHAPTER_PATH_RE.test(r.page) ? [{ page: r.page, language: m[1], count: Number(m[2]), since: r.createdAt }] : []
    }),
  )
})

bugReportsRouter.post('/', limiter, optionalAuth, async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success || parsed.data.text.includes('\0') || parsed.data.contact?.includes('\0')) {
    res.status(400).json({ error: 'Опишите проблему: от 10 до 2000 символов' })
    return
  }
  const { text, contact, page, website } = parsed.data
  if (!website) {
    const user = req.userId ? await prisma.user.findUnique({ where: { id: req.userId }, select: { id: true } }) : null
    await prisma.bugReport.create({
      data: {
        text,
        contact: contact || null,
        page: page ?? null,
        userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
        userId: user?.id ?? null,
      },
    })
  }
  res.status(201).json({ ok: true })
})
