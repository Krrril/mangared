/*
  Монеты: единственное место с ценами. Оплата деньгами не подключена, монеты
  выдаёт администратор (см. routes/wallet.ts). Всё выключено, пока в окружении
  нет WALLET_ENABLED=true.

  ВАЖНО: документация MangaDex API запрещает платные услуги на сайте, который
  берёт у них каталог. Перед приёмом настоящих денег каталог нужно отключить
  (см. docs/MONETIZATION.md).
*/

export function walletEnabled(): boolean {
  return process.env.WALLET_ENABLED === 'true'
}

export const PREMIUM_PLANS = [
  { id: 'd30', days: 30, coins: 150 },
  { id: 'd90', days: 90, coins: 400 },
  { id: 'd365', days: 365, coins: 1400 },
] as const

/** Пакеты пополнения. Цены в деньгах появятся вместе с платёжным сервисом. */
export const TOPUP_PACKS = [
  { id: 'c100', coins: 100, bonus: 0 },
  { id: 'c300', coins: 300, bonus: 15 },
  { id: 'c700', coins: 700, bonus: 70 },
  { id: 'c1500', coins: 1500, bonus: 225 },
] as const

export const MAX_CHAPTER_PRICE = 200

/** Доля автора с продажи главы, в процентах. Только учёт: выплаты делает владелец вручную. */
export function authorSharePercent(): number {
  const raw = Number(process.env.AUTHOR_SHARE_PERCENT)
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : 70
}

/** Рамка за монеты остаётся навсегда. С Premium все рамки доступны и так. */
export const FRAME_PRICE = 120

/*
  Авторские карты. Сбор за создание берётся при отправке на проверку и
  возвращается, если карту отклонили. Цену продажи ставит автор.
*/
export const ART_CARD_FEE = 100
export const ART_CARD_MIN_PRICE = 5
export const ART_CARD_MAX_PRICE = 1000
export const ART_CARD_MAX_SUPPLY = 10_000
/** Сколько карт одного автора может одновременно ждать проверки. */
export const ART_CARD_MAX_PENDING = 5

export type CardRarity = 'common' | 'rare' | 'legendary'

export const CARD_PRICES: Record<CardRarity, number> = { common: 40, rare: 90, legendary: 200 }
export const PACK_PRICE = 60
/** Шансы пака в процентах; показываются покупателю. */
export const PACK_ODDS: Record<CardRarity, number> = { common: 70, rare: 25, legendary: 5 }

/*
  Искры даются бесплатно и тратятся только на паки карточек. За главы и Premium
  ими платить нельзя: иначе доля автора начислялась бы с денег, которых никто не платил.
*/
/** Награда по дням подряд, на 8-й день круг начинается заново. */
export const DAILY_REWARDS = [5, 5, 10, 10, 15, 15, 30] as const
export const SPARK_PACK_PRICE = 100
export const SPARK_PACK_ODDS: Record<CardRarity, number> = { common: 85, rare: 14, legendary: 1 }

/** Свои карточки. Картинки рисуются на фронтенде (см. components/CardArt.tsx). */
export const CARDS: readonly { id: string; rarity: CardRarity }[] = [
  { id: 'ember', rarity: 'common' },
  { id: 'frost', rarity: 'common' },
  { id: 'leaf', rarity: 'common' },
  { id: 'wave', rarity: 'common' },
  { id: 'stone', rarity: 'common' },
  { id: 'wind', rarity: 'common' },
  { id: 'sakura', rarity: 'rare' },
  { id: 'thunder', rarity: 'rare' },
  { id: 'moon', rarity: 'rare' },
  { id: 'kitsune', rarity: 'rare' },
  { id: 'dragon', rarity: 'legendary' },
  { id: 'phoenix', rarity: 'legendary' },
]
