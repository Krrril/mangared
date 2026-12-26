import type { ReactNode, CSSProperties } from 'react'
import { FrameFlame, FrameFrost, FrameSakura, FrameLeaf, FrameThunder, FrameChains, FrameCatEars, FrameKitsune, FrameCosmos, FrameNeon, FrameMoon, FrameHearts, FrameLaurel, FrameBlade } from './premiumFramesPro'

/*
  MangaGreen Premium, этап 1 — реестр рамок аватара (см. задачу E1-E7).
  Вся графика — своя (SVG), без узнаваемых персонажей/оружия/эмблем из
  чужих франшиз. id рамки — и есть id пресета акцентного цвета (см.
  PREMIUM_ACCENT_COLORS): на этом этапе у каждой рамки ровно один "родной"
  цвет, отдельного реестра для него не нужно.

  Общая система координат для рамок: viewBox 0 0 140 140, аватар — круг
  r=50 в центре (70,70). Декор рамки рисуется СНАРУЖИ этого круга (уши,
  шляпа, хвост, лапки) — общий масштаб контейнера см. FRAME_SCALE в
  AvatarWithFrame.tsx.
*/

export const PREMIUM_FRAME_IDS = ['flame', 'frost', 'sakura', 'leaf', 'thunder', 'chains', 'catears', 'kitsune', 'cosmos', 'neon', 'moon', 'hearts', 'laurel', 'blade'] as const
export type PremiumFrameId = (typeof PREMIUM_FRAME_IDS)[number]

/** Старые id, которые могли быть сохранены раньше: рисуются как соответствующая новая рамка. */
const LEGACY_FRAME_ALIAS: Record<string, PremiumFrameId> = { wanderer: 'blade' }

export const PREMIUM_ACCENT_COLORS: Record<PremiumFrameId, string> = {
  flame: '#ef4444',
  frost: '#38bdf8',
  sakura: '#f472b6',
  leaf: '#4ade80',
  thunder: '#facc15',
  chains: '#94a3b8',
  catears: '#fb923c',
  kitsune: '#f97316',
  cosmos: '#a78bfa',
  neon: '#22d3ee',
  moon: '#818cf8',
  hearts: '#fb7185',
  laurel: '#eab308',
  blade: '#ef4444',
}

/** Приводит сохранённый id к актуальному (или null, если такой рамки нет). */
export function resolveFrameId(v: unknown): PremiumFrameId | null {
  if (typeof v !== 'string') return null
  if ((PREMIUM_FRAME_IDS as readonly string[]).includes(v)) return v as PremiumFrameId
  return LEGACY_FRAME_ALIAS[v] ?? null
}

export function isPremiumFrameId(v: unknown): v is PremiumFrameId {
  return typeof v === 'string' && (PREMIUM_FRAME_IDS as readonly string[]).includes(v)
}

/** Класс ника: эффект под рамку, а если рамки нет, то просто акцентный цвет. */
export function premiumNameClass(frame?: string | null, accent?: string | null): string {
  return nameEffectClass(frame) || (accent ? ACCENT_TEXT_CLASS : '')
}

/** Класс эффекта ника под рамку (см. styles/premium-names.css): огонь, лёд, листва и т.д. */
export function nameEffectClass(frame?: string | null): string {
  const id = resolveFrameId(frame)
  return id ? `pn pn-${id}` : ''
}

/*
  Фон шапки профиля автора (только Premium, косметика). Ничего не грузится:
  фон рисуется обычным CSS-градиентом из двух цветов, поэтому не тормозит
  страницу и одинаково работает в обеих темах (в шапке цвет полупрозрачный).
*/
export const PREMIUM_GRADIENT_THEME_IDS = ['dawn', 'ocean', 'forest', 'aurora', 'ember', 'midnight', 'sakura', 'graphite'] as const
/** Большие нарисованные фоны (SVG лежат в public/premium/bg/<id>.svg), вся графика своя. */
export const PREMIUM_ART_THEME_IDS = ['sakuraTree', 'katanaMoon', 'torii', 'seaStorm', 'darkEnergy', 'snowBamboo', 'neonCity', 'skyDragon', 'lanternLake', 'spiderLily'] as const
export const PREMIUM_PROFILE_THEME_IDS = [...PREMIUM_ART_THEME_IDS, ...PREMIUM_GRADIENT_THEME_IDS] as const
export type PremiumProfileThemeId = (typeof PREMIUM_PROFILE_THEME_IDS)[number]
type GradientThemeId = (typeof PREMIUM_GRADIENT_THEME_IDS)[number]
type ArtThemeId = (typeof PREMIUM_ART_THEME_IDS)[number]

const PROFILE_THEME_COLORS: Record<GradientThemeId, [string, string]> = {
  dawn: ['251,146,60', '244,114,182'],
  ocean: ['56,189,248', '37,99,235'],
  forest: ['74,222,128', '21,128,61'],
  aurora: ['45,212,191', '139,92,246'],
  ember: ['239,68,68', '245,158,11'],
  midnight: ['99,102,241', '30,41,59'],
  sakura: ['244,114,182', '253,164,175'],
  graphite: ['148,163,184', '51,65,85'],
}

export function isArtTheme(id: unknown): id is ArtThemeId {
  return typeof id === 'string' && (PREMIUM_ART_THEME_IDS as readonly string[]).includes(id)
}

/** Адрес картинки большого фона. */
export function profileThemeArtUrl(id: ArtThemeId): string {
  return `/premium/bg/${id}.svg`
}

export function isPremiumProfileThemeId(v: unknown): v is PremiumProfileThemeId {
  return typeof v === 'string' && (PREMIUM_PROFILE_THEME_IDS as readonly string[]).includes(v)
}

/** Фон шапки: диагональный градиент, который к низу карточки гаснет до прозрачного. */
export function profileThemeBackground(id?: string | null): string | undefined {
  if (!isPremiumProfileThemeId(id)) return undefined
  if (isArtTheme(id)) {
    // Слева прозрачная «шторка» цвета карточки: ник и кнопки читаются на любой картинке и в обеих темах.
    return `linear-gradient(90deg, var(--bg-surface) 0%, color-mix(in srgb, var(--bg-surface) 72%, transparent) 32%, transparent 72%), url(${profileThemeArtUrl(id)})`
  }
  const [a, b] = PROFILE_THEME_COLORS[id]
  return `linear-gradient(160deg, rgba(${a},0.42) 0%, rgba(${b},0.26) 58%, rgba(${b},0) 100%)`
}

/** Плотный градиент для кружка выбора и карточки на странице /premium. */
export function profileThemeSwatch(id: PremiumProfileThemeId): string {
  if (isArtTheme(id)) return `url(${profileThemeArtUrl(id)}) center / cover`
  const [a, b] = PROFILE_THEME_COLORS[id]
  return `linear-gradient(135deg, rgb(${a}), rgb(${b}))`
}

interface ArtProps {
  /** false: статично (prefers-reduced-motion или мелкий размер), см. AvatarWithFrame. */
  animated: boolean
}

// Сами рисунки рамок: constants/premiumFramesPro.tsx.
export const FRAME_REGISTRY: Record<PremiumFrameId, (p: ArtProps) => ReactNode> = {
  flame: FrameFlame,
  frost: FrameFrost,
  sakura: FrameSakura,
  leaf: FrameLeaf,
  thunder: FrameThunder,
  chains: FrameChains,
  catears: FrameCatEars,
  kitsune: FrameKitsune,
  cosmos: FrameCosmos,
  neon: FrameNeon,
  moon: FrameMoon,
  hearts: FrameHearts,
  laurel: FrameLaurel,
  blade: FrameBlade,
}

/** Инлайновый CSS для анимаций рамок — один <style>, подключается один раз в AvatarWithFrame (см. usePremiumStyles). prefers-reduced-motion сам глушит их глобально, плюс AvatarWithFrame не ставит className вовсе, когда reducedMotion. */
export const PREMIUM_ANIMATIONS_CSS = `
@keyframes pg-sway { 0%,100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }
@keyframes pg-twinkle { 0%,100% { opacity: 0.35; } 50% { opacity: 1; } }
@keyframes pg-orbit { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
@keyframes pg-flicker { 0%,100% { transform: scale(1, 0.86); } 50% { transform: scale(1.06, 1.1); } }
@keyframes pg-pulse { 0%,100% { transform: scale(0.88); } 50% { transform: scale(1.12); } }
.pg-sway { animation: pg-sway 3.2s ease-in-out infinite; }
.pg-twinkle { animation: pg-twinkle 2.4s ease-in-out infinite; }
.pg-orbit { animation: pg-orbit 14s linear infinite; }
.pg-flicker { animation: pg-flicker 1.1s ease-in-out infinite; }
.pg-pulse { animation: pg-pulse 2.2s ease-in-out infinite; }
@keyframes pg-rise { 0% { transform: translateY(0) scale(1); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateY(-16px) scale(0.3); opacity: 0; } }
@keyframes pg-fall { 0% { transform: translate(0, -6px) rotate(0deg); opacity: 0; } 20% { opacity: 1; } 100% { transform: translate(5px, 14px) rotate(160deg); opacity: 0; } }
@keyframes pg-flash { 0%, 55%, 100% { opacity: 0.25; } 60% { opacity: 1; } 68% { opacity: 0.35; } 74% { opacity: 1; } }
@keyframes pg-twitch { 0%, 86%, 100% { transform: rotate(0deg); } 90% { transform: rotate(-7deg); } 95% { transform: rotate(3deg); } }
@keyframes pg-glow { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }
.pg-rise { animation: pg-rise 2.6s ease-out infinite; }
.pg-fall { animation: pg-fall 3.4s ease-in infinite; }
.pg-flash { animation: pg-flash 2.4s linear infinite; }
.pg-twitch { animation: pg-twitch 5s ease-in-out infinite; }
.pg-glow { animation: pg-glow 2s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .pg-sway, .pg-twinkle, .pg-orbit, .pg-flicker, .pg-pulse, .pg-rise, .pg-fall, .pg-flash, .pg-twitch, .pg-glow {
    animation: none !important;
  }
}
` as const

/**
 * Акцентный цвет ТЕКСТА (ник). Сам цвет — чистый пресет, но на светлой теме
 * он не проходит WCAG AA (2.2–2.9:1 против требуемых 4.5:1), поэтому текст
 * красится классом pg-accent-text (см. styles/global.css): на тёмной теме —
 * сам цвет, на светлой — он, смешанный с чёрным на 40%. Обводки и свотчи
 * остаются чистым цветом (это не текст).
 */
export const ACCENT_TEXT_CLASS = 'pg-accent-text'

/**
 * Фронтовый аналог серверного isPremiumActive(user) (server/src/constants/
 * premium.ts) — ЕДИНАЯ проверка на клиенте: Premium активен для админа
 * (постоянный по роли) или когда сервер прислал isPremium. Сервер уже считает
 * isPremium с учётом роли, isAdmin тут — страховка, если API старее фронта.
 * Публичные объекты автора/комментатора isAdmin не содержат (роль не светим) —
 * для них работает isPremium.
 */
export function isPremiumActive(u?: { isPremium?: boolean; isAdmin?: boolean } | null): boolean {
  return !!u && (!!u.isAdmin || !!u.isPremium)
}
export function accentVars(color?: string | null): CSSProperties | undefined {
  return color ? ({ '--pg-accent': color } as CSSProperties) : undefined
}

export type { CSSProperties }
