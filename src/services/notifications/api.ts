import { authorizedFetch } from '../auth/api'

export type NotificationType = 'follow' | 'like' | 'comment' | 'forum_reply' | 'new_chapter' | 'card_approved' | 'card_rejected' | 'card_sold' | 'card_refunded' | 'card_pending'

export interface NotificationActor {
  name: string
  avatarUrl: string | null
  username: string | null
}

export interface NotificationManga {
  id: string
  title: string
}

export interface NotificationEntry {
  id: string
  type: NotificationType
  read: boolean
  createdAt: string
  actor: NotificationActor | null
  manga: NotificationManga | null
  /** Только для type='forum_reply': тема форума (null, если её уже удалили). */
  topic: { id: string; title: string } | null
  /** Только для уведомлений про авторские карты. */
  card?: { id: string; title: string; username: string } | null
  /** Только для type='comment' под конкретной главой — null, если комментарий был под тайтлом целиком. */
  chapterId: string | null
}

export function getNotifications(token: string): Promise<NotificationEntry[]> {
  return authorizedFetch('/notifications', token)
}

export function getUnreadNotificationCount(token: string): Promise<{ count: number }> {
  return authorizedFetch('/notifications/unread-count', token)
}

export function markAllNotificationsRead(token: string): Promise<{ ok: true }> {
  return authorizedFetch('/notifications/read-all', token, { method: 'POST' })
}

export function markNotificationRead(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/notifications/${id}/read`, token, { method: 'POST' })
}
