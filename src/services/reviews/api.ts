import { captchaHeaders } from '../turnstile'
import { authorizedFetch } from '../auth/api'
import { API_BASE } from '../../config/api'
import type { CommentAuthor } from '../comments/api'

export interface ReviewEntry {
  id: string
  score: number
  text: string
  createdAt: string
  author: CommentAuthor
  mine: boolean
}

export interface ReviewList {
  count: number
  average: number | null
  reviews: ReviewEntry[]
}

export interface RecentReview {
  id: string
  score: number
  text: string
  createdAt: string
  author: CommentAuthor
  manga: { id: string; title: string; coverUrl: string | null }
}

/** Публично: отзывы на работу и сводка. При ошибке пустой список. */
export async function getReviews(mangaId: string, token?: string | null): Promise<ReviewList> {
  try {
    const res = await fetch(`${API_BASE}/reviews?${new URLSearchParams({ mangaId })}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    if (!res.ok) return { count: 0, average: null, reviews: [] }
    return (await res.json()) as ReviewList
  } catch {
    return { count: 0, average: null, reviews: [] }
  }
}

export async function postReview(token: string, mangaId: string, score: number, text: string): Promise<ReviewEntry> {
  return authorizedFetch('/reviews', token, { method: 'POST', headers: await captchaHeaders(), body: JSON.stringify({ mangaId, score, text }) })
}

export function deleteReview(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/reviews/${id}`, token, { method: 'DELETE' })
}

/** Свежие отзывы для главной. Публично; при ошибке пусто. */
export async function getRecentReviews(): Promise<RecentReview[]> {
  try {
    const res = await fetch(`${API_BASE}/reviews/recent`)
    if (!res.ok) return []
    const data: unknown = await res.json()
    return Array.isArray(data) ? (data as RecentReview[]) : []
  } catch {
    return []
  }
}
