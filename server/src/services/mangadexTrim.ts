/*
  Списки и карточки тайтлов MangaDex больше чем наполовину состоят из того,
  что сайт не показывает: описания на десятках языков, биографии авторов,
  ссылки на площадки. Убираем это на сервере, чтобы каталог грузился быстрее.

  Оставляем тексты на десяти языках интерфейса (с вариантами MangaDex) и
  латинскую запись оригинала. Новый язык интерфейса нужно добавить сюда.
*/
const KEEP_LANGUAGES = new Set([
  'ru', 'en', 'kk', 'es', 'es-la', 'fr', 'de', 'tr', 'ko', 'zh', 'zh-hk', 'ja',
  'ja-ro', 'ko-ro', 'zh-ro',
])

/** Только список тайтлов и карточка одного тайтла: у остальных ответов другая форма. */
const TITLE_PATH = /^\/manga(\/[0-9a-f-]{36})?$/i

type Localized = Record<string, string>
interface Manga {
  type?: string
  attributes?: {
    altTitles?: Localized[]
    description?: Localized
    links?: unknown
    tags?: { attributes?: { description?: unknown } }[]
  }
  relationships?: { type: string; attributes?: Record<string, unknown> }[]
}

const pickKeys = (source: Record<string, unknown>, keys: string[]) =>
  Object.fromEntries(keys.filter((k) => k in source).map((k) => [k, source[k]]))

function trimManga(manga: Manga): void {
  const a = manga.attributes
  if (a) {
    if (a.altTitles) a.altTitles = a.altTitles.filter((t) => Object.keys(t).some((k) => KEEP_LANGUAGES.has(k)))
    if (a.description) {
      const kept = Object.entries(a.description).filter(([k]) => KEEP_LANGUAGES.has(k))
      // Описание только на «чужом» языке лучше, чем никакого.
      if (kept.length > 0) a.description = Object.fromEntries(kept)
    }
    delete a.links
    for (const tag of a.tags ?? []) delete tag.attributes?.description
  }
  for (const rel of manga.relationships ?? []) {
    if (!rel.attributes) continue
    if (rel.type === 'author' || rel.type === 'artist') rel.attributes = pickKeys(rel.attributes, ['name'])
    else if (rel.type === 'cover_art') rel.attributes = pickKeys(rel.attributes, ['fileName', 'locale', 'volume'])
  }
}

/** Возвращает облегчённое тело ответа; всё незнакомое отдаёт без изменений. */
export function trimBody(path: string, body: string): string {
  if (!TITLE_PATH.test(path)) return body
  try {
    const json = JSON.parse(body) as { data?: Manga | Manga[] }
    if (!json.data) return body
    for (const manga of Array.isArray(json.data) ? json.data : [json.data]) trimManga(manga)
    return JSON.stringify(json)
  } catch {
    return body
  }
}
