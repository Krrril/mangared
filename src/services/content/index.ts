import {
  getNewManga,
  getMangaById as mdGetMangaById,
  getMangaByIds,
  getMangaStatistics,
  searchManga as mdSearchManga,
  getTopManga as mdGetTopManga,
  getChapterFeed,
  getChapterById as mdGetChapterById,
  getChapterPageUrls,
  getRecentChapters,
  getCatalogPage as mdGetCatalogPage,
  collectReadable,
} from '../../api/mangadex'
import type { CatalogPageParams, MDManga } from '../../api/mangadex'
import { MANGADEX_ENABLED } from '../../config/mangadex'
import { mapChapterToLocal, mapMangaToTitle } from './mappers'
import { getAllProgress, getProgressForTitle } from '../progress'
import type { Chapter, ReadingProgress, Title } from './types'

/*
  Адаптер контента — единственная точка, через которую компоненты
  получают данные о манге (см. docs/ARCHITECTURE.md). Раньше внутри были
  моки, теперь — реальный MangaDex API (см. src/api/mangadex). Компоненты
  не знали про моки и не знают про MangaDex — сигнатуры функций почти
  не поменялись (см. docs/DECISIONS.md).
*/

async function mapMangaListWithRatings(mangaList: MDManga[]): Promise<Title[]> {
  const ratings = await getMangaStatistics(mangaList.map((m) => m.id))
  return mangaList.map((m) => mapMangaToTitle(m, ratings[m.id] ?? 0))
}

/**
 * Тайтлы для карусели в hero-баннере на главной — тот же источник и
 * сортировка (по дате добавления на MangaDex), что и у "Recently Added"
 * ниже на странице (см. getNewReleases), НЕ по популярности/подпискам:
 * topовые тайтлы часто либо тормозят из-за внешних источников обложек,
 * либо вообще без доступных глав (лицензионные ограничения MangaDex,
 * см. QA sweep) — то же обоснование, что и для замены "Топ" на
 * "Recently Added" в задаче про фидбек от Siva. Плашка "Популярное" на
 * самом баннере (см. HeroBanner.tsx) сознательно НЕ переименована —
 * относится к тому, что баннер вообще есть на видном месте, а не к
 * критерию отбора тайтлов в нём.
 */
/*
  Все списки MangaDex (карусель и секции главной, топ/Random Pick, поиск,
  каталог) проходят фильтр "только читаемые тайтлы" — см. api/mangadex/
  readable.ts: тайтл без читаемой главы (не внешняя, pages > 0) на доступном
  языке не показывается, а если после фильтра в списке мало тайтлов,
  подгружается следующая порция (collectReadable).
*/
export async function getFeaturedTitles(limit = 4): Promise<Title[]> {
  if (!MANGADEX_ENABLED) return []
  const { data } = await collectReadable(async (offset, size) => ({ data: await getNewManga(size, offset) }), { target: limit, pageSize: limit })
  return mapMangaListWithRatings(data.slice(0, limit))
}

export async function getNewReleases(limit = 8): Promise<Title[]> {
  if (!MANGADEX_ENABLED) return []
  const { data } = await collectReadable(async (offset, size) => ({ data: await getNewManga(size, offset) }), { target: limit, pageSize: limit })
  const titles = await mapMangaListWithRatings(data.slice(0, limit))
  return titles.map((t) => ({ ...t, isNew: true }))
}

export async function getTopManga(limit = 24): Promise<Title[]> {
  if (!MANGADEX_ENABLED) return []
  const { data } = await collectReadable(async (offset, size) => ({ data: await mdGetTopManga(size, offset) }), { target: limit, pageSize: limit })
  return mapMangaListWithRatings(data.slice(0, limit))
}

export async function getTitleById(id: string): Promise<Title | undefined> {
  if (!MANGADEX_ENABLED) return undefined
  const manga = await mdGetMangaById(id)
  if (!manga) return undefined
  const ratings = await getMangaStatistics([id])
  return mapMangaToTitle(manga, ratings[id] ?? 0)
}

/** Пакетная загрузка тайтлов по id с рейтингами — используется избранным, историей и лентой обновлений. */
export async function getTitlesByIds(ids: string[]): Promise<Title[]> {
  if (!MANGADEX_ENABLED || ids.length === 0) return []
  const mangaList = await getMangaByIds(ids)
  return mapMangaListWithRatings(mangaList)
}

/** language — язык чтения (translatedLanguage MangaDex); по умолчанию английский, как раньше. */
export async function getChapters(titleId: string, language?: string): Promise<Chapter[]> {
  if (!MANGADEX_ENABLED) return []
  const { chapters } = await getChapterFeed(titleId, language)
  return chapters.map(({ chapter, alternates }) => mapChapterToLocal(chapter, titleId, alternates))
}

export async function getChapterById(titleId: string, chapterId: string): Promise<Chapter | undefined> {
  if (!MANGADEX_ENABLED) return undefined
  const chapter = await mdGetChapterById(chapterId)
  return chapter ? mapChapterToLocal(chapter, titleId) : undefined
}

/**
 * Реальные ссылки на страницы главы — запрашиваются только при открытии
 * читалки, картинки нигде не скачиваются и не хранятся (см. ARCHITECTURE.md).
 */
export async function getChapterPages(chapterId: string, fresh = false): Promise<string[]> {
  if (!MANGADEX_ENABLED) return []
  return getChapterPageUrls(chapterId, fresh)
}

export interface ContinueReadingEntry {
  title: Title
  progress: ReadingProgress
}

/** limit: сколько последних тайтлов нужно; лишние даже не запрашиваются у каталога. */
export async function getContinueReading(limit?: number): Promise<ContinueReadingEntry[]> {
  if (!MANGADEX_ENABLED) return []
  const progressList = (await getAllProgress()).slice(0, limit)
  if (progressList.length === 0) return []

  const titles = await getTitlesByIds(progressList.map((p) => p.titleId))
  const titlesById = new Map(titles.map((t) => [t.id, t]))

  return progressList
    .map((progress) => {
      const title = titlesById.get(progress.titleId)
      return title ? { title, progress } : null
    })
    .filter((e): e is ContinueReadingEntry => e !== null)
}

export async function getProgressFor(titleId: string): Promise<ReadingProgress | undefined> {
  return getProgressForTitle(titleId)
}

export interface UpdateFeedEntry {
  title: Title
  chapterId: string
  chapterNumber: number
  minutesAgo: number
}

// Сколько страниц ленты MangaDex успеваем пролистать в поисках достаточного
// числа читаемых на сайте глав, прежде чем сдаться — см. фильтр по
// externalUrl ниже, страховка от бесконечного цикла.
const MAX_FEED_PAGES = 6

/**
 * "Последние обновления" — промо-лента на главной и на /updates, её смысл
 * в том, чтобы затянуть читателя в нашу читалку. Главы без страниц на
 * MangaDex (chapter.attributes.externalUrl — они существуют в ленте, но
 * реально читаются только на стороннем сайте) сюда осознанно не попадают:
 * раньше попадали, и лента могла тихо уводить посетителя на сторонний
 * ресурс прямо с главной — для полного списка глав тайтла внешняя ссылка
 * уместна (см. TitlePage.tsx/Reader.tsx), а для этой ленты нет.
 */
export async function getUpdatesFeed(limit = 5): Promise<UpdateFeedEntry[]> {
  if (!MANGADEX_ENABLED) return []
  const pageSize = limit * 3
  const uniqueMangaIds: string[] = []
  const chapterByMangaId = new Map<string, Awaited<ReturnType<typeof getRecentChapters>>[number]>()

  for (let page = 0; page < MAX_FEED_PAGES && uniqueMangaIds.length < limit; page++) {
    const chapters = await getRecentChapters(pageSize, page * pageSize)
    if (chapters.length === 0) break

    for (const chapter of chapters) {
      if (chapter.attributes.externalUrl) continue
      const mangaId = chapter.relationships.find((r) => r.type === 'manga')?.id
      if (!mangaId || chapterByMangaId.has(mangaId)) continue
      chapterByMangaId.set(mangaId, chapter)
      uniqueMangaIds.push(mangaId)
      if (uniqueMangaIds.length >= limit) break
    }
  }

  const mangaList = await getMangaByIds(uniqueMangaIds)
  const titlesById = new Map(mangaList.map((m) => [m.id, mapMangaToTitle(m)]))
  const now = Date.now()

  return uniqueMangaIds
    .map((mangaId) => {
      const title = titlesById.get(mangaId)
      const chapter = chapterByMangaId.get(mangaId)
      if (!title || !chapter) return null
      const minutesAgo = Math.max(0, Math.round((now - new Date(chapter.attributes.readableAt).getTime()) / 60000))
      const chapterNumber = chapter.attributes.chapter ? Number.parseFloat(chapter.attributes.chapter) : 0
      return { title, chapterId: chapter.id, chapterNumber, minutesAgo }
    })
    .filter((e): e is UpdateFeedEntry => e !== null)
}

export interface SearchTitlesParams {
  query?: string
  /** id жанрового тега (см. getCategories/getAllCategories) — фильтр по жанру, без текста */
  genreId?: string
}

export async function searchTitles({ query, genreId }: SearchTitlesParams): Promise<Title[]> {
  if (!MANGADEX_ENABLED || (!query?.trim() && !genreId)) return []
  const SEARCH_LIMIT = 20
  const { data } = await collectReadable(
    async (offset, size) => ({
      data: await mdSearchManga({ title: query?.trim() || undefined, includedTags: genreId ? [genreId] : undefined, limit: size, offset }),
    }),
    { target: SEARCH_LIMIT, pageSize: SEARCH_LIMIT, maxRounds: 3 },
  )
  return mapMangaListWithRatings(data.slice(0, SEARCH_LIMIT))
}

/** Страница общего каталога MangaDex (/catalog) — уже с рейтингами (statistics API) для бейджей на карточках. */
export async function getCatalogPage(params: CatalogPageParams): Promise<{ titles: Title[]; total: number; nextOffset: number }> {
  if (!MANGADEX_ENABLED) return { titles: [], total: 0, nextOffset: params.offset }
  let total = 0
  // Достаточно половины страницы читаемых тайтлов — остальное подтянет следующая порция по скроллу.
  const { data, nextOffset } = await collectReadable(
    async (offset, size) => {
      const page = await mdGetCatalogPage({ ...params, offset, limit: size })
      total = page.total
      return page
    },
    { target: Math.ceil(params.limit / 2), pageSize: params.limit, startOffset: params.offset, maxRounds: 4 },
  )
  return { titles: await mapMangaListWithRatings(data), total, nextOffset }
}

export type { Title, Chapter, ReadingProgress } from './types'
