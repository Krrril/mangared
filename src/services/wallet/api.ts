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
  maxChapterPrice: number
}

export interface WalletMe {
  balance: number
  isPremium: boolean
  premiumUntil: string | null
  transactions: { id: string; amount: number; kind: string; createdAt: string }[]
  cards: string[]
}

export interface WalletEarnings {
  sales: number
  earned: number
  sharePercent: number
}

/** Ошибка кошелька: code выбирает перевод (wallet.errors.*), message - запасной текст сервера. */
export class WalletError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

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
  return data
}

export const getWalletCatalog = () => request<WalletCatalog>('/catalog')
export const getWallet = () => request<WalletMe>('/me')
export const buyPremium = (planId: string) => request<{ balance: number }>('/premium', 'POST', { planId })
export const unlockChapter = (chapterId: string, price: number) => request<{ balance: number }>('/unlock', 'POST', { chapterId, price })
export const buyCard = (cardId: string) => request<{ cardId: string; balance: number }>('/cards/buy', 'POST', { cardId })
export const openPack = () => request<{ cardId: string; balance: number }>('/cards/pack', 'POST', {})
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
