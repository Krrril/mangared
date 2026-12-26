import { authorizedFetch } from '../auth/api'
import { captchaHeaders } from '../turnstile'
import { getStoredToken } from '../auth/token'
import { API_BASE } from '../../config/api'
import i18n from '../../i18n'
import type {
  AuthorSummary,
  ChapterTranslation,
  CoverChangeRequest,
  CreateChapterInput,
  CreateMangaInput,
  FollowerEntry,
  MangaContentType,
  MyManga,
  MyMangaDetail,
  OriginalsSort,
  PublicAuthorProfile,
  PublicChapter,
  PublicManga,
  PublicMangaDetail,
  SelectableAgeRating,
  SocialLink,
} from './types'

export async function createManga(token: string, input: CreateMangaInput): Promise<MyManga> {
  return authorizedFetch('/originals/mangas', token, { method: 'POST', headers: await captchaHeaders(), body: JSON.stringify(input) })
}

export function getMyMangas(token: string): Promise<MyManga[]> {
  return authorizedFetch('/originals/mine', token)
}

export function getMyManga(token: string, id: string): Promise<MyMangaDetail> {
  return authorizedFetch(`/originals/mine/${id}`, token)
}

export function updateManga(token: string, id: string, patch: Partial<CreateMangaInput>): Promise<MyManga> {
  return authorizedFetch(`/originals/mine/${id}`, token, { method: 'PATCH', body: JSON.stringify(patch) })
}

/** Жанры/рейтинг — единственные поля, которые автор может менять и после публикации (см. routes/originals.ts). */
export function updateMangaClassification(
  token: string,
  id: string,
  patch: { genres: string[]; ageRating: SelectableAgeRating },
): Promise<MyManga> {
  return authorizedFetch(`/originals/mine/${id}/classification`, token, { method: 'PATCH', body: JSON.stringify(patch) })
}

export function submitManga(token: string, id: string): Promise<MyManga> {
  return authorizedFetch(`/originals/mine/${id}/submit`, token, { method: 'POST' })
}

/** Предложить новую обложку опубликованного тайтла — уходит на повторную модерацию, не применяется сразу (см. routes/originals.ts). */
export function requestCoverChange(token: string, id: string, coverUrl: string): Promise<CoverChangeRequest> {
  return authorizedFetch(`/originals/mine/${id}/cover-request`, token, { method: 'POST', body: JSON.stringify({ coverUrl }) })
}

export function deleteManga(token: string, id: string): Promise<{ ok: true }> {
  return authorizedFetch(`/originals/mine/${id}`, token, { method: 'DELETE' })
}

export async function addChapter(token: string, mangaId: string, input: CreateChapterInput) {
  return authorizedFetch(`/originals/mine/${mangaId}/chapters`, token, { method: 'POST', headers: await captchaHeaders(), body: JSON.stringify(input) })
}

/**
 * Точечная правка страниц уже сохранённой главы — см. GenreRatingFields-
 * соседний комментарий на бэкенде. Присылаем полный новый массив pages,
 * бэкенд сам вычисляет, что убрать из R2. feedThumbnailUrl — кастомная
 * миниатюра для ленты "Последние главы" на профиле автора (см.
 * AuthorRecentChapters.tsx); null сбрасывает на дефолт (первая страница).
 */
export function updateChapterPages(token: string, mangaId: string, chapterId: string, pages: string[], feedThumbnailUrl: string | null) {
  return authorizedFetch(`/originals/mine/${mangaId}/chapters/${chapterId}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ pages, feedThumbnailUrl }),
  })
}

/** Языковые версии главы (см. ChapterTranslation на бэкенде): та же глава, страницы на другом языке. */
export async function addChapterTranslation(token: string, mangaId: string, chapterId: string, language: string, pages: string[]): Promise<ChapterTranslation> {
  return authorizedFetch(`/originals/mine/${mangaId}/chapters/${chapterId}/languages`, token, {
    method: 'POST',
    headers: await captchaHeaders(),
    body: JSON.stringify({ language, pages }),
  })
}

export function updateChapterTranslationPages(token: string, mangaId: string, chapterId: string, language: string, pages: string[]): Promise<ChapterTranslation> {
  return authorizedFetch(`/originals/mine/${mangaId}/chapters/${chapterId}/languages/${language}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ pages }),
  })
}

export function deleteChapterTranslation(token: string, mangaId: string, chapterId: string, language: string): Promise<{ ok: true }> {
  return authorizedFetch(`/originals/mine/${mangaId}/chapters/${chapterId}/languages/${language}`, token, { method: 'DELETE' })
}

/** Профиль владельца: единственный ответ, где есть приватный контакт для связи. */
export function getMyAuthorProfile(token: string): Promise<AuthorSummary & { contact: string | null }> {
  return authorizedFetch('/originals/authors/me', token)
}

export interface UpdateAuthorProfileInput {
  displayName?: string
  bio?: string
  avatarUrl?: string
  socialLinks?: SocialLink[]
  /** Приватный контакт; пустая строка стирает. */
  contact?: string
}

export function updateMyAuthorProfile(token: string, patch: UpdateAuthorProfileInput): Promise<AuthorSummary> {
  return authorizedFetch('/originals/authors/me', token, { method: 'PATCH', body: JSON.stringify(patch) })
}

/** Публичный профиль — доступен без входа, но с токеном сервер сразу вернёт isFollowing для этого зрителя. */
export async function getAuthorProfile(username: string, token: string | null): Promise<PublicAuthorProfile> {
  const res = await fetch(`${API_BASE}/originals/authors/${username}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? i18n.t('errors.server', { status: res.status }))
  return data
}

export function toggleFollowAuthor(token: string, username: string): Promise<{ following: boolean }> {
  return authorizedFetch(`/originals/authors/${username}/follow`, token, { method: 'POST' })
}

export async function getAuthorFollowers(username: string): Promise<FollowerEntry[]> {
  const res = await fetch(`${API_BASE}/originals/authors/${username}/followers`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? i18n.t('errors.server', { status: res.status }))
  return data
}

export async function searchAuthors(query: string): Promise<AuthorSummary[]> {
  if (query.trim().length < 2) return []
  const res = await fetch(`${API_BASE}/originals/authors/search?q=${encodeURIComponent(query)}`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? i18n.t('errors.server', { status: res.status }))
  return data
}

export async function getAuthorFollowing(username: string): Promise<AuthorSummary[]> {
  const res = await fetch(`${API_BASE}/originals/authors/${username}/following`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? i18n.t('errors.server', { status: res.status }))
  return data
}

// --- Публичный каталог Originals — без авторизации ---

async function publicFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? i18n.t('errors.server', { status: res.status }))
  return data
}

/*
  Тот же публичный эндпоинт, но с токеном, если он есть (не требует его —
  просто передаёт, если пользователь вошёл). Нужен для превью тайтла/главы
  любого статуса админом (см. optionalAuth на этих роутах в
  server/src/routes/originals.ts) — гостю или обычному пользователю
  лишний заголовок ничего не даёт, сервер всё равно проверит isAdmin сам.
*/
async function publicFetchWithOptionalAuth<T>(path: string): Promise<T> {
  const token = getStoredToken()
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? i18n.t('errors.server', { status: res.status }))
  return data
}

export interface PublicMangasFilter {
  sort?: OriginalsSort
  /** Один или несколько slug из CURATED_GENRES (через запятую — см. routes/originals.ts, OR-семантика). */
  genres?: string[]
  /** Один или несколько AgeRating (через запятую) — фильтр только для Originals (см. задачу 3). */
  ageRatings?: string[]
  contentType?: MangaContentType
}

export function getPublicMangas(filter: PublicMangasFilter = {}): Promise<PublicManga[]> {
  const qs = new URLSearchParams()
  qs.set('sort', filter.sort ?? 'new')
  if (filter.genres && filter.genres.length > 0) qs.set('genre', filter.genres.join(','))
  if (filter.ageRatings && filter.ageRatings.length > 0) qs.set('ageRating', filter.ageRatings.join(','))
  if (filter.contentType) qs.set('contentType', filter.contentType)
  return publicFetch(`/originals/mangas?${qs.toString()}`)
}

/** Жанры, реально встречающиеся среди опубликованных Originals — для фильтра в /originals (см. OriginalsCatalog.tsx). */
export function getOriginalsGenres(): Promise<string[]> {
  return publicFetch('/originals/genres')
}

export interface CategoryImage {
  genreId: string
  genreSlug: string
  imageUrl: string
  titleId: string
  titleName: string
  source: 'mangadex' | 'original'
}

/** Обложка самого популярного тайтла на жанр (MangaDex+Originals), для карточек категорий — см. Categories.tsx/Home.tsx. Кэшируется на сутки на бэкенде. */
export function getCategoryImages(): Promise<CategoryImage[]> {
  return publicFetch('/originals/category-images')
}

export function getPublicManga(id: string): Promise<PublicMangaDetail> {
  return publicFetchWithOptionalAuth(`/originals/mangas/${id}`)
}

/** language — код версии главы (?read=xx на бэкенде); без него — основной язык тайтла. */
export function getPublicChapter(mangaId: string, chapterId: string, language?: string): Promise<PublicChapter> {
  const qs = language ? `?read=${encodeURIComponent(language)}` : ''
  return publicFetchWithOptionalAuth(`/originals/mangas/${mangaId}/chapters/${chapterId}${qs}`)
}

export interface TrendingEntry {
  mangaId: string
  views: number
}

/** «Сейчас читают»: id работ авторов и число просмотров глав за трое суток. Публично; при ошибке пусто. */
export interface ChapterUpdate {
  mangaId: string
  title: string
  coverUrl: string | null
  author: { displayName: string; username: string }
  from: number
  to: number
  /** Сколько глав в пачке, и сколько из них платных. */
  count: number
  paid: number
  latestAt: string
}

/** Лента «Новые главы». Сбой или старый сервер без этого адреса дают пустой список: блок просто не показывается. */
export async function getChapterUpdates(limit: number): Promise<ChapterUpdate[]> {
  try {
    const res = await fetch(`${API_BASE}/originals/updates?limit=${limit}`)
    if (!res.ok) return []
    const data: unknown = await res.json()
    return Array.isArray(data) ? (data as ChapterUpdate[]) : []
  } catch {
    return []
  }
}

export async function getTrending(): Promise<TrendingEntry[]> {
  try {
    const res = await fetch(`${API_BASE}/originals/trending`)
    if (!res.ok) return []
    const data: unknown = await res.json()
    return Array.isArray(data) ? (data as TrendingEntry[]) : []
  } catch {
    return []
  }
}
