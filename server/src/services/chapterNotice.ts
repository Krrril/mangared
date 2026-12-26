import { prisma } from '../db.js'

/*
  Уведомление «вышла новая глава»: подписчикам автора и тем, у кого тайтл в
  избранном. Пока человек его не прочитал, следующие главы того же тайтла не
  создают новых строк, а поднимают прежнюю, поэтому загрузка пачкой из 50 глав
  даёт одно уведомление.
*/

// Главы пачки приходят по четыре сразу: по одному тайтлу обрабатываем строго по очереди.
const queues = new Map<string, Promise<void>>()

export function notifyNewChapter(mangaId: string): void {
  const next = (queues.get(mangaId) ?? Promise.resolve())
    .then(() => deliver(mangaId))
    .catch((err) => console.error('Ошибка уведомления о новой главе', err))
    .finally(() => {
      if (queues.get(mangaId) === next) queues.delete(mangaId)
    })
  queues.set(mangaId, next)
}

async function deliver(mangaId: string): Promise<void> {
  const manga = await prisma.userManga.findUnique({
    where: { id: mangaId },
    select: { status: true, authorId: true, author: { select: { userId: true } } },
  })
  if (!manga || manga.status !== 'published') return

  const [followers, fans] = await Promise.all([
    prisma.authorFollow.findMany({ where: { authorId: manga.authorId }, select: { followerId: true } }),
    prisma.favorite.findMany({ where: { mangaId }, select: { userId: true } }),
  ])
  const recipients = new Set([...followers.map((f) => f.followerId), ...fans.map((f) => f.userId)])
  recipients.delete(manga.author.userId)
  if (recipients.size === 0) return

  const unread = { type: 'new_chapter' as const, mangaId, read: false }
  const waiting = await prisma.notification.findMany({ where: { ...unread, userId: { in: [...recipients] } }, select: { id: true, userId: true } })
  if (waiting.length > 0) {
    await prisma.notification.updateMany({ where: { id: { in: waiting.map((n) => n.id) } }, data: { createdAt: new Date() } })
    for (const n of waiting) recipients.delete(n.userId)
  }
  if (recipients.size > 0) {
    await prisma.notification.createMany({
      data: [...recipients].map((userId) => ({ userId, type: 'new_chapter' as const, actorId: manga.author.userId, mangaId })),
    })
  }
}
