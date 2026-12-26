import { mdFetch } from './client'
import { CONTENT_RATINGS, listLanguages } from './constants'
import type { MDListResponse, MDEntityResponse, MDManga, MDStatisticsResponse } from './types'

const MANGA_INCLUDES = ['cover_art', 'author', 'artist']

export async function getNewManga(limit = 8, offset = 0): Promise<MDManga[]> {
  const res = await mdFetch<MDListResponse<MDManga>>('/manga', {
    limit,
    offset,
    includes: MANGA_INCLUDES,
    contentRating: [...CONTENT_RATINGS],
    availableTranslatedLanguage: listLanguages(),
    order: { createdAt: 'desc' },
  })
  return res.data
}

export async function getMangaById(id: string): Promise<MDManga | undefined> {
  try {
    const res = await mdFetch<MDEntityResponse<MDManga>>(`/manga/${id}`, {
      includes: MANGA_INCLUDES,
    })
    return res.data
  } catch {
    return undefined
  }
}

/**
 * Пакетная загрузка нескольких тайтлов по id за один запрос — используется
 * для избранного, истории и ленты обновлений. Если запрос целиком упадёт
 * (например, id из localStorage устарел и больше не проходит валидацию
 * MangaDex — такое бывает после смены источника данных), возвращаем
 * пустой список вместо падения: пусть страница покажет "пусто", а не
 * зависнет на загрузке навсегда.
 */
export async function getMangaByIds(ids: string[]): Promise<MDManga[]> {
  if (ids.length === 0) return []
  try {
    const res = await mdFetch<MDListResponse<MDManga>>('/manga', {
      ids,
      limit: ids.length,
      includes: MANGA_INCLUDES,
      contentRating: [...CONTENT_RATINGS],
    })
    return res.data
  } catch {
    return []
  }
}

export interface SearchMangaParams {
  title?: string
  /** id жанрового тега MangaDex (см. constants/genres.ts, CURATED_GENRES) — фильтр "показать мангу этого жанра" */
  includedTags?: string[]
  limit?: number
  offset?: number
}

export async function searchManga({ title, includedTags, limit = 20, offset = 0 }: SearchMangaParams): Promise<MDManga[]> {
  const res = await mdFetch<MDListResponse<MDManga>>('/manga', {
    title,
    includedTags,
    limit,
    offset,
    includes: MANGA_INCLUDES,
    contentRating: [...CONTENT_RATINGS],
  })
  return res.data
}

export async function getTopManga(limit = 24, offset = 0): Promise<MDManga[]> {
  const res = await mdFetch<MDListResponse<MDManga>>('/manga', {
    limit,
    offset,
    includes: MANGA_INCLUDES,
    contentRating: [...CONTENT_RATINGS],
    availableTranslatedLanguage: listLanguages(),
    order: { rating: 'desc' },
  })
  return res.data
}

export async function getMangaStatistics(ids: string[]): Promise<Record<string, number>> {
  if (ids.length === 0) return {}
  try {
    const res = await mdFetch<MDStatisticsResponse>('/statistics/manga', { manga: ids })
    const ratings: Record<string, number> = {}
    for (const [id, entry] of Object.entries(res.statistics)) {
      ratings[id] = entry.rating.bayesian ?? entry.rating.average ?? 0
    }
    return ratings
  } catch {
    return {}
  }
}

export type CatalogOrder = 'followedCount' | 'rating' | 'createdAt'

export interface CatalogPageParams {
  offset: number
  limit: number
  order: CatalogOrder
  direction: 'asc' | 'desc'
  /** Коды originalLanguage MangaDex ('ja' — манга, 'ko' — манхва, 'zh'/'zh-hk' — маньхуа, 'en' — комикс) */
  originalLanguages?: string[]
  includedTags?: string[]
}

/**
 * Одна страница общего каталога (/catalog) — постраничная подгрузка по
 * offset. Только тайтлы с главами на английском или языке интерфейса (как в
 * getTopManga/getNewManga), иначе в выдачу попадает много пустых карточек.
 */
export async function getCatalogPage(params: CatalogPageParams): Promise<{ data: MDManga[]; total: number }> {
  const res = await mdFetch<MDListResponse<MDManga>>('/manga', {
    limit: params.limit,
    offset: params.offset,
    includes: MANGA_INCLUDES,
    contentRating: [...CONTENT_RATINGS],
    availableTranslatedLanguage: listLanguages(),
    originalLanguage: params.originalLanguages,
    includedTags: params.includedTags,
    order: { [params.order]: params.direction },
  })
  return { data: res.data, total: res.total }
}
