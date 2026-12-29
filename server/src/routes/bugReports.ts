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
