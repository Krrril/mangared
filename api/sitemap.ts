/*
  Динамический sitemap.xml — Vercel Edge Function, живёт в /api/sitemap и
  доступен как /sitemap.xml через rewrite в vercel.json (см. этот файл).
  Индексируем только наш собственный контент (Originals-тайтлы, профили
  авторов и статьи блога) — MangaDex-каталог сюда не входит, это чужой контент, см. задачу.
*/

import { MANGADEX_ENABLED } from '../src/config/mangadex'

export const config = { runtime: 'edge' }

const SITE_ORIGIN = 'https://www.mangagreen.com'
const API_ORIGIN = 'https://mangared-api.onrender.com'
const LANGS = ['ru', 'en', 'kk', 'es', 'fr', 'de', 'tr', 'ko', 'zh', 'ja']
const DEFAULT_LANG = 'en'

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

/** Языки, чьи адреса есть в карте отдельными строками: русский нужен Яндексу. */
const LISTED_LANGS = [DEFAULT_LANG, 'ru']

/** Из кэша, а если не вышло, напрямую: спящий сервер не должен оставлять карту без работ. */
async function fetchOwn(path: string, ms: number): Promise<Response> {
  try {
    const res = await fetch(`${SITE_ORIGIN}/api/cached?p=${encodeURIComponent(path)}`, { signal: AbortSignal.timeout(ms) })
    if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) return res
  } catch {
    // ниже прямой запрос
  }
  return fetch(`${API_ORIGIN}/api${path}`, { signal: AbortSignal.timeout(ms) })
}

function urlEntry(path: string, lastmod?: string): string {
  const urlFor = (l: string) => (l === DEFAULT_LANG ? `${SITE_ORIGIN}${path}` : `${SITE_ORIGIN}${path}?lang=${l}`)
  const alternates = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${escapeXml(urlFor(l))}"/>`).join('\n')
  const xDefault = `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(`${SITE_ORIGIN}${path}`)}"/>`
  return LISTED_LANGS.map(
    (l) => `  <url>\n    <loc>${escapeXml(urlFor(l))}</loc>\n${alternates}\n${xDefault}${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}\n  </url>`,
  ).join('\n')
}

/** Страница без языковых версий (статьи блога: один язык, без ?lang=). */
function plainEntry(path: string, lastmod?: string): string {
  return `  <url>\n    <loc>${escapeXml(`${SITE_ORIGIN}${path}`)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}\n  </url>`
}

interface BlogPost {
  slug: string
  updated: string
}

interface OriginalManga {
  id: string
  author: { username: string }
}

export default async function handler(): Promise<Response> {
  const staticPaths = ['/', '/search', '/catalog', '/catalog/manga', '/catalog/manhwa', '/catalog/manhua', '/catalog/comic', '/originals', '/authors', '/forum', '/premium', '/categories', '/publish-guide', '/become-author', '/terms', '/privacy', '/publishing-rules'].filter((p) => MANGADEX_ENABLED || p !== '/catalog/manhua')

  let mangas: OriginalManga[] = []
  try {
    const res = await fetchOwn('/originals/mangas?sort=new', 8000)
    if (res.ok) mangas = await res.json()
  } catch {
    // Бэкенд на Render "спит" после простоя — если не успел проснуться за
    // таймаут, отдаём sitemap хотя бы со статичными страницами, а не 500.
  }

  // Список статей создаёт scripts/build-blog.mjs при сборке; нет статей или файла — блога в карте нет.
  let posts: BlogPost[] = []
  try {
    const res = await fetch(`${SITE_ORIGIN}/blog/posts.json`, { signal: AbortSignal.timeout(4000) })
    if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) posts = await res.json()
  } catch {
    // нет файла или сеть — просто без блога
  }

  // Страница карт появляется вместе с кошельком: пока он выключен, в карту сайта её не кладём.
  let cardsPaths: string[] = []
  try {
    const res = await fetch(`${API_ORIGIN}/api/wallet/config`, { signal: AbortSignal.timeout(4000) })
    if (res.ok && ((await res.json()) as { enabled?: boolean }).enabled) cardsPaths = ['/cards']
  } catch {
    // сервер не ответил: без страницы карт
  }

  // Темы форума: по 20 на странице, берём до ста самых свежих.
  const topics: { id: string; lastPostAt: string }[] = []
  try {
    for (let page = 1; page <= 5; page++) {
      const res = await fetchOwn(`/forum/topics?page=${page}`, 4000)
      if (!res.ok) break
      const data = (await res.json()) as { total: number; pageSize: number; topics: { id: string; lastPostAt: string }[] }
      topics.push(...data.topics)
      if (page * data.pageSize >= data.total) break
    }
  } catch {
    // сервер не ответил: без тем
  }

  const authorUsernames = [...new Set(mangas.map((m) => m.author?.username).filter(Boolean))]

  const entries = [
    ...[...staticPaths, ...cardsPaths].map((p) => urlEntry(p)),
    ...mangas.map((m) => urlEntry(`/originals/${m.id}`)),
    ...authorUsernames.map((u) => urlEntry(`/author/${u}`)),
    ...topics.map((x) => plainEntry(`/forum/${x.id}`, x.lastPostAt.slice(0, 10))),
    ...(posts.length ? [plainEntry('/blog', posts[0].updated), ...posts.map((p) => plainEntry(`/blog/${p.slug}`, p.updated))] : []),
  ]

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`

  return new Response(xml, {
    status: 200,
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  })
}
