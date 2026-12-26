import type { MDChapter, MDManga } from '../../api/mangadex/types'
import { getCoverUrl } from '../../api/mangadex/covers'
import i18n from '../../i18n'
import { genreId } from '../../constants/genres'
import { CONTENT_LANGUAGE } from '../../api/mangadex/constants'
import type { Chapter, CoverStyle, MangaType, Title } from './types'

/*
  Резервные градиенты на случай, если у тайтла нет обложки или картинка
  не загрузилась (см. CoverPlaceholder). Цвет выбирается детерминированно
  по id тайтла — один и тот же тайтл всегда получает один и тот же
  градиент, вместо случайного мигания при каждой перезагрузке.
*/
const FALLBACK_GRADIENTS: CoverStyle[] = [
  { from: '#4caf7d', to: '#10150f' },
  { from: '#3f8a5c', to: '#0e130f' },
  { from: '#5fa87a', to: '#111811' },
  { from: '#2f6e48', to: '#0c110d' },
  { from: '#6fbf94', to: '#121913' },
  { from: '#347a54', to: '#0d120e' },
  { from: '#7fcaa0', to: '#141c16' },
]

function hashString(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  }
  return hash
}

function gradientForId(id: string): CoverStyle {
  return FALLBACK_GRADIENTS[hashString(id) % FALLBACK_GRADIENTS.length]
}

function pickLocalized(map: Record<string, string> | undefined, fallbackLang: string): string {
  if (!map) return ''
  return map[fallbackLang] ?? map.en ?? Object.values(map)[0] ?? ''
}

/** Коды MangaDex, которые подходят языку интерфейса (остальные совпадают с нашими). */
const MANGADEX_CODES: Record<string, string[]> = { es: ['es', 'es-la'], zh: ['zh', 'zh-hk'] }

/** Текст на языке интерфейса из первого набора, где он есть. Для английского всё как раньше. */
function inInterfaceLanguage(maps: (Record<string, string> | undefined)[]): string {
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en'
  if (lang === 'en') return ''
  for (const code of MANGADEX_CODES[lang] ?? [lang]) {
    for (const map of maps) if (map?.[code]) return map[code]
  }
  return ''
}

function typeFromLanguage(originalLanguage: string): MangaType {
  if (originalLanguage === 'ja') return 'manga'
  if (originalLanguage === 'ko') return 'manhwa'
  if (originalLanguage === 'zh' || originalLanguage === 'zh-hk') return 'manhua'
  return 'comic'
}

function cleanDescription(text: string): string {
  // Убираем markdown-ссылки вида [текст](url) и лишние переносы строк из описаний MangaDex
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\r?\n{2,}/g, ' ')
    .replace(/\r?\n/g, ' ')
    .trim()
}

function relationshipNames(manga: MDManga, type: string): string[] {
  return manga.relationships
    .filter((r) => r.type === type)
    .map((r) => (typeof r.attributes?.name === 'string' ? r.attributes.name : null))
    .filter((n): n is string => !!n)
}

export function mapMangaToTitle(manga: MDManga, rating = 0): Title {
  const { attributes } = manga
  const authors = relationshipNames(manga, 'author')
  const artists = relationshipNames(manga, 'artist').filter((a) => !authors.includes(a))
  const genres = attributes.tags
    .filter((t) => t.attributes.group === 'genre')
    .slice(0, 4)
    .map((t) => pickLocalized(t.attributes.name, 'en'))
    .map((name) => {
      const id = genreId(name)
      return id ? i18n.t(`genres.${id}`) : name
    })

  const lastChapter = attributes.lastChapter ? Number.parseFloat(attributes.lastChapter) : 0

  return {
    id: manga.id,
    // Название на другом языке у MangaDex обычно лежит в altTitles, а не в title.
    name: inInterfaceLanguage([attributes.title, ...(attributes.altTitles ?? [])]) || pickLocalized(attributes.title, CONTENT_LANGUAGE) || pickLocalized(attributes.title, attributes.originalLanguage),
    author: authors.join(', '),
    artist: artists.length > 0 ? artists.join(', ') : undefined,
    type: typeFromLanguage(attributes.originalLanguage),
    year: attributes.year ?? undefined,
    rating,
    genres,
    description: cleanDescription(inInterfaceLanguage([attributes.description]) || pickLocalized(attributes.description, CONTENT_LANGUAGE)),
    cover: gradientForId(manga.id),
    coverUrl: getCoverUrl(manga, 256),
    coverUrlLarge: getCoverUrl(manga, 512),
    chaptersCount: Number.isFinite(lastChapter) ? lastChapter : 0,
    isNew: false,
    languages: attributes.availableTranslatedLanguages ?? [],
  }
}

function getGroupName(chapter: MDChapter): string | undefined {
  const group = chapter.relationships.find((r) => r.type === 'scanlation_group')
  return typeof group?.attributes?.name === 'string' ? group.attributes.name : undefined
}

export function mapChapterToLocal(chapter: MDChapter, titleId: string, alternates: MDChapter[] = []): Chapter {
  const { attributes } = chapter

  // Лицензированные площадки (Pocket Comics, Webnovel, Tappytoon и т.п.)
  // время от времени теряют или переносят домены — если основная ссылка
  // (externalUrl) когда-нибудь окажется мёртвой, у читателя должен быть
  // способ попробовать другое зеркало той же главы, а не упереться в тупик.
  const alternateExternalLinks = alternates
    .filter((c) => c.attributes.externalUrl && c.id !== chapter.id)
    .map((c) => ({ url: c.attributes.externalUrl!, label: getGroupName(c) ?? new URL(c.attributes.externalUrl!).hostname }))

  return {
    id: chapter.id,
    titleId,
    number: attributes.chapter ? Number.parseFloat(attributes.chapter) : 0,
    title: attributes.title ?? undefined,
    releasedAt: attributes.readableAt,
    translatedLanguage: attributes.translatedLanguage,
    isExternal: !!attributes.externalUrl,
    externalUrl: attributes.externalUrl ?? undefined,
    scanlationGroup: getGroupName(chapter),
    alternateIds: alternates.length > 0 ? alternates.map((c) => c.id) : undefined,
    alternateExternalLinks: alternateExternalLinks.length > 0 ? alternateExternalLinks : undefined,
  }
}
