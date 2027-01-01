/*
  Публичные GET-адреса нашего API, ответы на которые гостю можно отдавать из
  кэша Vercel (см. api/cached.ts). Только то, что одинаково для всех гостей.
  Этим же списком пользуется сама функция: это не открытый прокси.
*/
const ID = '[0-9a-zA-Z-]{1,64}'
const QUERY = "(\\?[\\w=&%,.+:\\[\\]'!()*~-]{0,1500})?"

const PATTERNS = [
  '/originals/mangas',
  `/originals/mangas/${ID}`,
  '/originals/(updates|trending|genres|category-images)',
  '/originals/authors/[\\w.-]{1,60}',
  '/forum/(recent|topics)',
  `/forum/topics/${ID}`,
  '/comments/recent',
  '/reviews/recent',
  '/mangadex/manga',
  '/mangadex/manga/tag',
  `/mangadex/manga/${ID}(/feed|/aggregate)?`,
  '/mangadex/chapter',
  `/mangadex/statistics/manga(/${ID})?`,
].map((p) => new RegExp(`^${p}${QUERY}$`))

export function isCachedPath(path: string): boolean {
  // random каждый раз новый, _fresh просит обойти кэш.
  if (path.startsWith('/mangadex/manga/random') || path.includes('_fresh=')) return false
  return PATTERNS.some((re) => re.test(path))
}
