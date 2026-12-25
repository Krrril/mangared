import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAuth } from '../middleware/auth.js'

export const notificationsRouter = Router()

notificationsRouter.use(requireAuth)

/**
 * actorId/mangaId в Notification — не foreign key (см. schema.prisma), так
 * что подтягиваем актёра/тайтл вручную, батчем по спискам id, а не через
 * include — и не падаем, если то, на что ссылается уведомление, уже удалено
 * (просто actor/manga придёт null, фронт покажет обобщённый текст).
 */
notificationsRouter.get('/', async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })

  const actorIds = [...new Set(notifications.map((n) => n.actorId).filter((id): id is string => !!id))]
  const mangaIds = [...new Set(notifications.map((n) => n.mangaId).filter((id): id is string => !!id))]

  const topicIds = [...new Set(notifications.map((n) => n.topicId).filter((id): id is string => !!id))]

  const cardIds = [...new Set(notifications.map((n) => n.cardId).filter((id): id is string => !!id))]

  const [actors, mangas, topics, cards] = await Promise.all([
    actorIds.length
      ? prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true, authorProfile: { select: { username: true, displayName: true, avatarUrl: true } } },
        })
      : Promise.resolve([]),
    mangaIds.length ? prisma.userManga.findMany({ where: { id: { in: mangaIds } }, select: { id: true, title: true } }) : Promise.resolve([]),
    topicIds.length ? prisma.forumTopic.findMany({ where: { id: { in: topicIds }, deletedAt: null }, select: { id: true, title: true } }) : Promise.resolve([]),
    cardIds.length ? prisma.artCard.findMany({ where: { id: { in: cardIds } }, select: { id: true, title: true, author: { select: { username: true } } } }) : Promise.resolve([]),
  ])

  const actorById = new Map(
    actors.map((a) => [
      a.id,
      { name: a.authorProfile?.displayName ?? a.name, avatarUrl: a.authorProfile?.avatarUrl ?? null, username: a.authorProfile?.username ?? null },
    ]),
  )
  const mangaById = new Map(mangas.map((m) => [m.id, { id: m.id, title: m.title }]))
  const topicById = new Map(topics.map((t) => [t.id, { id: t.id, title: t.title }]))

  const cardById = new Map(cards.map((c) => [c.id, { id: c.id, title: c.title, username: c.author.username }]))

  res.json(
    notifications.map((n) => ({
      id: n.id,
      type: n.type,
      read: n.read,
      createdAt: n.createdAt,
      actor: n.actorId ? actorById.get(n.actorId) ?? null : null,
      manga: n.mangaId ? mangaById.get(n.mangaId) ?? null : null,
      topic: n.topicId ? topicById.get(n.topicId) ?? null : null,
      card: n.cardId ? cardById.get(n.cardId) ?? null : null,
      // Только для type='comment' под конкретной главой (см. schema.prisma) —
      // фронт ведёт по клику сразу в главу, а не на страницу тайтла.
      chapterId: n.chapterId,
    })),
  )
})

notificationsRouter.get('/unread-count', async (req, res) => {
  const count = await prisma.notification.count({ where: { userId: req.userId, read: false } })
  res.json({ count })
})

notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.userId, read: false }, data: { read: true } })
  res.json({ ok: true })
})

/** Пометить одно уведомление прочитанным (клик по конкретной строке в колокольчике) — не массово, см. POST /read-all выше. */
notificationsRouter.post('/:id/read', async (req, res) => {
  const notification = await prisma.notification.findUnique({ where: { id: req.params.id } })
  if (!notification || notification.userId !== req.userId) {
    res.status(404).json({ error: 'Уведомление не найдено' })
    return
  }
  await prisma.notification.update({ where: { id: notification.id }, data: { read: true } })
  res.json({ ok: true })
})
