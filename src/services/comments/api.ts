import { authorizedFetch } from '../auth/api'
import { captchaHeaders } from '../turnstile'
import { API_BASE } from '../../config/api'

export interface CommentAuthor {
  id: string
  name: string
  avatarUrl: string | null
  username: string | null
  // Premium-оформление (корона/рамка/акцент) — приходит только пока Premium активен; старый бэкенд может не прислать вовсе.
  isPremium?: boolean
  avatarFrame?: string | null
  accentColor?: string | null
}

export interface CommentEntry {
  id: string
  text: string
  createdAt: string
  author: CommentAuthor
  /** Свой комментарий этого пользователя — только если запрос был с токеном (см. optionalAuth на бэкенде). */
  mine: boolean
}

/** Публично, без авторизации — читать может кто угодно, комментировать только вошедшие (см. postComment). */
export async function getComments(mangaId: string, chapterId?: string, token?: string | null): Promise<CommentEntry[]> {
  const qs = new URLSearchParams({ mangaId })
  if (chapterId) qs.set('chapterId', chapterId)
  const res = await fetch(`${API_BASE}/comments?${qs.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
  if (!res.ok) return []
  return res.json()
}

export async function postComment(token: string, mangaId: string, text: string, chapterId?: string): Promise<CommentEntry> {
  return authorizedFetch('/comments', token, { method: 'POST', headers: await captchaHeaders(), body: JSON.stringify({ mangaId, chapterId, text }) })
}

export function deleteComment(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/comments/${id}`, token, { method: 'DELETE' })
}

export async function reportComment(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/comments/${id}/report`, token, { method: 'POST', headers: await captchaHeaders() })
}

export interface RecentComment {
  id: string
  text: string
  createdAt: string
  author: CommentAuthor
  manga: { id: string; title: string; coverUrl: string | null }
}

/** Последние комментарии к работам авторов для главной. Публично; при ошибке пустой список. */
export async function getRecentComments(): Promise<RecentComment[]> {
  try {
    const res = await fetch(`${API_BASE}/comments/recent`)
    if (!res.ok) return []
    const data: unknown = await res.json()
    return Array.isArray(data) ? (data as RecentComment[]) : []
  } catch {
    return []
  }
}
