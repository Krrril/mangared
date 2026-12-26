import { authorizedFetch } from '../auth/api'
import { captchaHeaders } from '../turnstile'
import { API_BASE } from '../../config/api'
import type { CommentAuthor } from '../comments/api'

export interface ForumTopicCard {
  id: string
  title: string
  preview: string
  createdAt: string
  lastPostAt: string
  repliesCount: number
  author: CommentAuthor
}

export interface ForumTopicList {
  total: number
  page: number
  pageSize: number
  topics: ForumTopicCard[]
}

export interface ForumPostEntry {
  id: string
  text: string
  createdAt: string
  author: CommentAuthor
  mine: boolean
}

export interface ForumTopicFull {
  topic: { id: string; title: string; body: string; createdAt: string; repliesCount: number; author: CommentAuthor; mine: boolean }
  posts: ForumPostEntry[]
}

export async function getForumTopics(page: number, q: string): Promise<ForumTopicList | null> {
  try {
    const qs = new URLSearchParams({ page: String(page) })
    if (q) qs.set('q', q)
    const res = await fetch(`${API_BASE}/forum/topics?${qs}`)
    return res.ok ? ((await res.json()) as ForumTopicList) : null
  } catch {
    return null
  }
}

export async function getForumTopic(id: string, token?: string | null): Promise<ForumTopicFull | null> {
  try {
    const res = await fetch(`${API_BASE}/forum/topics/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : undefined })
    return res.ok ? ((await res.json()) as ForumTopicFull) : null
  } catch {
    return null
  }
}

export async function getRecentForumTopics(): Promise<ForumTopicCard[]> {
  try {
    const res = await fetch(`${API_BASE}/forum/recent`)
    if (!res.ok) return []
    const data: unknown = await res.json()
    return Array.isArray(data) ? (data as ForumTopicCard[]) : []
  } catch {
    return []
  }
}

export async function createForumTopic(token: string, title: string, body: string): Promise<{ id: string }> {
  return authorizedFetch('/forum/topics', token, { method: 'POST', headers: await captchaHeaders(), body: JSON.stringify({ title, body }) })
}

export async function createForumPost(token: string, topicId: string, text: string): Promise<ForumPostEntry> {
  return authorizedFetch(`/forum/topics/${topicId}/posts`, token, { method: 'POST', headers: await captchaHeaders(), body: JSON.stringify({ text }) })
}

export function deleteForumTopic(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/forum/topics/${id}`, token, { method: 'DELETE' })
}

export function deleteForumPost(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/forum/posts/${id}`, token, { method: 'DELETE' })
}

export async function reportForumTopic(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/forum/topics/${id}/report`, token, { method: 'POST', headers: await captchaHeaders() })
}

export async function reportForumPost(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/forum/posts/${id}/report`, token, { method: 'POST', headers: await captchaHeaders() })
}
