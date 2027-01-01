import { prisma } from '../db.js'

/**
 * Обложки для показа читателям: у работы без своей обложки берём первую страницу
 * первой бесплатной главы. В базу ничего не пишется: как только автор загрузит
 * обложку, показываться будет она. В студии и админке остаётся настоящее значение.
 */
export async function displayCovers(mangas: { id: string; coverUrl: string | null }[]): Promise<Map<string, string | null>> {
  const covers = new Map(mangas.map((m) => [m.id, m.coverUrl]))
  const missing = mangas.filter((m) => !m.coverUrl).map((m) => m.id)
  if (missing.length === 0) return covers
  const first = await prisma.chapter.findMany({
    where: { mangaId: { in: missing }, priceCoins: 0 },
    orderBy: { number: 'asc' },
    distinct: ['mangaId'],
    select: { mangaId: true, pages: true },
  })
  for (const chapter of first) covers.set(chapter.mangaId, chapter.pages[0] ?? null)
  return covers
}
