import { useEffect, useState } from 'react'
import { API_BASE } from '../../config/api'
import { getStoredToken } from '../auth/token'

export type CardRarity = 'common' | 'rare' | 'legendary'

export interface WalletCatalog {
  topupPacks: { id: string; coins: number; bonus: number }[]
  paymentsReady: boolean
  premiumPlans: { id: string; days: number; coins: number }[]
  cards: { id: string; rarity: CardRarity; price: number }[]
  packPrice: number
  packOdds: Record<CardRarity, number>
  sparkPackPrice: number
  sparkPackOdds: Record<CardRarity, number>
  dailyRewards: number[]
  maxChapterPrice: number
  framePrice: number
  artCard: { fee: number; minPrice: number; maxPrice: number; sharePercent: number }
}

export interface ArtCardData {
  id: string
  title: string
  description: string | null
  imageUrl: string
  price: number
  /** Тираж; null: без ограничения. */
  supply: number | null
  sold: number
  official: boolean
  author: { username: string; name: string }
  /** Номер вашего экземпляра, если карта куплена. */
  serial: number | null
  /** Приходят только автору о своих картах. */
  status?: 'pending' | 'approved' | 'rejected' | 'hidden'
  rejectReason?: string | null
}

export interface WalletMe {
  balance: number
  /** Бесплатная валюта, только на карточки. */
  sparks: number
  /** streak: какой день подряд будет засчитан (или уже засчитан сегодня). */
  daily: { available: boolean; streak: number }
  isPremium: boolean
  premiumUntil: string | null
  avatarFrame: string | null
  /** Рамки, купленные за монеты. */
  ownedFrames: string[]
  transactions: { id: string; amount: number; kind: string; createdAt: string }[]
  cards: string[]
}

export interface WalletEarnings {
  sales: number
  earned: number
  sharePercent: number
  cardSales: number
  cardEarned: number
}

/** Ошибка кошелька: code выбирает перевод (wallet.errors.*), message - запасной текст сервера. */
export class WalletError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** Событие после любой операции: шапка перечитывает баланс. */
export const WALLET_CHANGED = 'wallet:changed'

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = getStoredToken()
  const res = await fetch(`${API_BASE}/wallet${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new WalletError(data.code ?? 'generic', data.error ?? String(res.status))
  if (method !== 'GET') window.dispatchEvent(new Event(WALLET_CHANGED))
  return data
}

export const getWalletCatalog = () => request<WalletCatalog>('/catalog')
export const getWallet = () => request<WalletMe>('/me')
export const buyPremium = (planId: string) => request<{ balance: number }>('/premium', 'POST', { planId })
export const unlockChapter = (chapterId: string, price: number) => request<{ balance: number }>('/unlock', 'POST', { chapterId, price })
export const buyCard = (cardId: string) => request<{ cardId: string; balance: number }>('/cards/buy', 'POST', { cardId })
export const openPack = (currency: 'coins' | 'sparks' = 'coins') => request<{ cardId: string }>('/cards/pack', 'POST', { currency })
export const buyFrame = (frame: string) => request<{ balance: number }>('/frames/buy', 'POST', { frame })
export const equipFrame = (frame: string | null) => request<{ avatarFrame: string | null }>('/frames/equip', 'POST', { frame })
export const getUserCards = (username: string) =>
  request<{ total: number; cards: { id: string; rarity: CardRarity }[]; art: ArtCardData[] }>(`/users/${encodeURIComponent(username)}/cards`)
export const getAuthorArtCards = (username: string) =>
  request<{ own: boolean; canCreate: boolean; cards: ArtCardData[] }>(`/artcards/by/${encodeURIComponent(username)}`)
export const getLatestArtCards = () => request<ArtCardData[]>('/artcards/latest')
export const createArtCard = (input: { title: string; description?: string; imageUrl: string; price: number; supply: number | null; rights: boolean }) =>
  request<{ id: string; status: string }>('/artcards', 'POST', input)
export const buyArtCard = (id: string, price: number) => request<{ serial: number; balance: number }>(`/artcards/${id}/buy`, 'POST', { price })
export const updateArtCard = (id: string, patch: { price?: number; hidden?: boolean }) => request<{ ok: true }>(`/artcards/${id}`, 'PATCH', patch)
export const getPendingArtCards = () => request<ArtCardData[]>('/artcards/admin/pending')
export const reviewArtCard = (id: string, approve: boolean, reason?: string) => request<{ status: string }>(`/artcards/admin/${id}`, 'POST', { approve, reason })
export const claimDaily = () => request<{ reward: number; streak: number }>('/daily', 'POST', {})
export const setWorkPrice = (mangaId: string, price: number, freeFirst: number) =>
  request<{ paid: number }>(`/mangas/${mangaId}/price`, 'PUT', { price, freeFirst })
export const getExclusive = () => request<{ id: string; title: string; coverUrl: string | null; paidChapters: number }[]>('/exclusive')
export const setChapterPrice = (chapterId: string, price: number) => request<{ priceCoins: number }>(`/chapters/${chapterId}/price`, 'PUT', { price })
export const getEarnings = () => request<WalletEarnings>('/earnings')
export const grantCoins = (login: string, amount: number) => request<{ name: string; balance: number }>('/admin/grant', 'POST', { login, amount })

let enabled: Promise<boolean> | null = null

/** Включён ли кошелёк на сервере. Пока нет ответа или сервер старый, считаем, что выключен. */
export function isWalletEnabled(): Promise<boolean> {
  enabled ??= request<{ enabled: boolean }>('/config')
    .then((d) => d.enabled === true)
    .catch(() => {
      enabled = null
      return false
    })
  return enabled
}

/** null пока ответ не пришёл. */
export function useWalletEnabled(): boolean | null {
  const [value, setValue] = useState<boolean | null>(null)
  useEffect(() => {
    isWalletEnabled().then(setValue)
  }, [])
  return value
}
