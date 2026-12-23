import ru from './src/i18n/locales/ru.json'
import en from './src/i18n/locales/en.json'
import kk from './src/i18n/locales/kk.json'
import es from './src/i18n/locales/es.json'
import fr from './src/i18n/locales/fr.json'
import de from './src/i18n/locales/de.json'
import tr from './src/i18n/locales/tr.json'
import ko from './src/i18n/locales/ko.json'
import zh from './src/i18n/locales/zh.json'
import ja from './src/i18n/locales/ja.json'

/*
  Сайт — чисто клиентский Vite/React SPA без SSR: без этого middleware
  краулер, который не выполняет JS (Yandex, Baidu, Naver, да и не факт что
  всегда Google), увидел бы только статичный <title> из index.html,
  одинаковый для всех страниц и языков. Здесь мы на лету подставляем в
  отдаваемый HTML настоящие <title>/<meta description>/hreflang для
  конкретной страницы и языка — до того, как до неё вообще доберётся React.
  react-helmet-async (см. SeoHead.tsx) делает то же самое на клиенте при
  обычной SPA-навигации без перезагрузки — их тексты специально совпадают
  (общий источник — те же locales/*.json), это просто runtime-дублирование
  одного и того же под два разных момента показа.
*/

const SITE_ORIGIN = 'https://www.mangagreen.com'
const API_ORIGIN = 'https://mangared-api.onrender.com'
const DEFAULT_LANG = 'en'
const LANGS = ['ru', 'en', 'kk', 'es', 'fr', 'de', 'tr', 'ko', 'zh', 'ja'] as const
type Lang = (typeof LANGS)[number]

const LOCALES: Record<Lang, any> = { ru, en, kk, es, fr, de, tr, ko, zh, ja }

function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? '')
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function langFromRequest(url: URL): Lang {
  const q = url.searchParams.get('lang')
  return (LANGS as readonly string[]).includes(q ?? '') ? (q as Lang) : DEFAULT_LANG
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    const res = await fetch(url, { signal: controller.signal })
    return res.ok ? res : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Страницы с общими title/description из seo.pages.* в локалях (без данных с бэкенда). */
const SIMPLE_PAGES: Record<string, string> = {
  '/originals': 'originals',
  '/top': 'top',
  '/updates': 'updates',
  '/categories': 'categories',
  '/terms': 'terms',
  '/privacy': 'privacy',
  '/publishing-rules': 'publishingRules',
  '/premium': 'premium',
  '/authors': 'authors',
  '/forum': 'forum',
}

/** Типы каталога с отдельными адресами: /catalog/<тип> (см. src/pages/Catalog/Catalog.tsx). */
const CATALOG_TYPES = ['manga', 'manhwa', 'manhua', 'comic'] as const

interface PageBody {
  h1: string
  paragraphs: string[]
  links?: { path: string; label: string }[]
}

/** Ключ из локали вида 'authors.title'; нет перевода — берём английский. */
function text(lang: Lang, path: string): string {
  const read = (dict: any) => path.split('.').reduce((node, key) => node?.[key], dict)
  return read(LOCALES[lang]) ?? read(LOCALES[DEFAULT_LANG]) ?? ''
}

/** Заголовок и вступление статичных страниц — те же ключи, что показывает React. */
const PAGE_BODIES: Record<string, [h1: string, intro: string]> = {
  '/': ['seo.home.title', 'seo.home.description'],
  '/catalog': ['catalog.title', 'seo.catalog.description'],
  '/originals': ['originals.catalogTitle', 'seo.pages.originals.description'],
  '/authors': ['authors.title', 'authors.intro'],
  '/forum': ['forum.title', 'forum.intro'],
  '/premium': ['premium.title', 'premium.pageIntro'],
  '/categories': ['sections.categories', 'seo.pages.categories.description'],
  '/top': ['nav.top', 'seo.pages.top.description'],
  '/updates': ['nav.updates', 'seo.pages.updates.description'],
  '/terms': ['legal.terms.title', 'seo.pages.terms.description'],
  '/privacy': ['legal.privacy.title', 'seo.pages.privacy.description'],
  '/publishing-rules': ['legal.rules.title', 'seo.pages.publishingRules.description'],
  '/publish-guide': ['publishGuide.heading', 'publishGuide.intro'],
  '/become-author': ['becomeAuthor.heading', 'becomeAuthor.intro'],
}

/** Ссылки на работы и авторов для страниц-списков. API молчит — страница остаётся без них. */
async function listLinks(kind: '/originals' | '/authors'): Promise<PageBody['links']> {
  const res = await fetchWithTimeout(`${API_ORIGIN}/api/originals/mangas?sort=new&limit=100`, 2500)
  const json: any = res ? await res.json().catch(() => null) : null
  if (!Array.isArray(json)) return []
  if (kind === '/originals') return json.map((m) => ({ path: `/originals/${m.id}`, label: m.title }))
  const authors = new Map<string, string>()
  for (const m of json) if (m.author?.username) authors.set(m.author.username, m.author.displayName || m.author.username)
  return [...authors].map(([username, label]) => ({ path: `/author/${username}`, label }))
}

function renderBody(body: PageBody, lang: Lang): string {
  const query = lang === DEFAULT_LANG ? '' : `?lang=${lang}`
  const paragraphs = body.paragraphs
    .flatMap((p) => p.split(/\n+/))
    .filter((p) => p.trim())
    .map((p) => `<p>${escapeHtml(p.trim())}</p>`)
    .join('')
  const links = body.links?.length
    ? `<ul>${body.links.map((l) => `<li><a href="${escapeHtml(encodeURI(l.path) + query)}" style="color:inherit">${escapeHtml(l.label)}</a></li>`).join('')}</ul>`
    : ''
  return `<div style="max-width:720px;margin:0 auto;padding:88px 16px;line-height:1.6"><h1>${escapeHtml(body.h1)}</h1>${paragraphs}${links}</div>`
}

interface PageMeta {
  title: string
  description: string
  /** Видимое содержимое страницы: вставляется прямо в HTML, чтобы поисковик видел его без JavaScript. */
  body?: PageBody
  /** Если задан — вместо страницы отдаём 301 на этот путь (например, смена ника автора). */
  redirectTo?: string
}

/** Жанр из MangaDex-тега — переведённое имя на нужном языке, иначе английское, иначе любое. */
function localizedTagName(tag: any, lang: Lang): string {
  const names = tag?.attributes?.name ?? {}
  return names[lang] ?? names[DEFAULT_LANG] ?? Object.values(names)[0] ?? ''
}

async function resolvePageMeta(pathname: string, lang: Lang): Promise<PageMeta> {
  const meta = await resolveHeadMeta(pathname, lang)
  const keys = PAGE_BODIES[pathname || '/']
  if (!keys) return meta
  const links = pathname === '/originals' || pathname === '/authors' ? await listLinks(pathname) : undefined
  return { ...meta, body: { h1: text(lang, keys[0]), paragraphs: [text(lang, keys[1])], links } }
}

async function resolveHeadMeta(pathname: string, lang: Lang): Promise<PageMeta> {
  const t = LOCALES[lang]
  const tEn = LOCALES[DEFAULT_LANG]

  const titleTitleTemplate = t?.seo?.titlePage?.titleTemplate ?? tEn.seo.titlePage.titleTemplate
  const titleDescTemplate = t?.seo?.titlePage?.descriptionTemplate ?? tEn.seo.titlePage.descriptionTemplate
  const authorTitleTemplate = t?.seo?.authorPage?.titleTemplate ?? tEn.seo.authorPage.titleTemplate
  const authorDescTemplate = t?.seo?.authorPage?.descriptionTemplate ?? tEn.seo.authorPage.descriptionTemplate

  let match: RegExpMatchArray | null

  if (pathname === '/' || pathname === '') {
    return { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
  }

  if (pathname === '/search') {
    return { title: t?.seo?.search?.title ?? tEn.seo.search.title, description: t?.seo?.search?.description ?? tEn.seo.search.description }
  }

  if (pathname === '/catalog') {
    return {
      title: t?.seo?.catalog?.title ?? tEn.seo.catalog.title,
      description: t?.seo?.catalog?.description ?? tEn.seo.catalog.description,
    }
  }

  if ((match = pathname.match(/^\/catalog\/(manga|manhwa|manhua|comic)$/))) {
    const k = match[1]
    const pick = (field: string): string => t?.seo?.catalogType?.[k]?.[field] ?? tEn.seo.catalogType[k][field]
    return { title: pick('title'), description: pick('description'), body: { h1: pick('h1'), paragraphs: [pick('intro')] } }
  }

  if (SIMPLE_PAGES[pathname]) {
    const key = SIMPLE_PAGES[pathname]
    return {
      title: t?.seo?.pages?.[key]?.title ?? tEn.seo.pages[key].title,
      description: t?.seo?.pages?.[key]?.description ?? tEn.seo.pages[key].description,
    }
  }

  if (pathname === '/publish-guide') {
    return {
      title: t?.publishGuide?.seo?.title ?? tEn.publishGuide.seo.title,
      description: t?.publishGuide?.seo?.description ?? tEn.publishGuide.seo.description,
    }
  }

  if (pathname === '/become-author') {
    return {
      title: t?.becomeAuthor?.seo?.title ?? tEn.becomeAuthor.seo.title,
      description: t?.becomeAuthor?.seo?.description ?? tEn.becomeAuthor.seo.description,
    }
  }

  if ((match = pathname.match(/^\/title\/([^/]+)$/))) {
    const id = match[1]
    const res = await fetchWithTimeout(
      `https://api.mangadex.org/manga/${id}?includes[]=cover_art`,
      2500,
    )
    if (res) {
      const json: any = await res.json().catch(() => null)
      const titleMap = json?.data?.attributes?.title ?? {}
      const name = titleMap[lang] ?? titleMap[DEFAULT_LANG] ?? Object.values(titleMap)[0] ?? ''
      const tags = (json?.data?.attributes?.tags ?? []).filter((tag: any) => tag?.attributes?.group === 'genre')
      const genre = tags[0] ? localizedTagName(tags[0], lang) : ''
      if (name) {
        return { title: interpolate(titleTitleTemplate, { name }), description: interpolate(titleDescTemplate, { name, genre }) }
      }
    }
    return { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
  }

  if ((match = pathname.match(/^\/originals\/([^/]+)$/))) {
    const id = match[1]
    const res = await fetchWithTimeout(`${API_ORIGIN}/api/originals/mangas/${id}`, 3000)
    if (res) {
      const json: any = await res.json().catch(() => null)
      if (json?.title) {
        const author = json.author?.username
        return {
          title: interpolate(titleTitleTemplate, { name: json.title }),
          description: interpolate(titleDescTemplate, { name: json.title, genre: json.genres?.[0] ?? '' }),
          body: {
            h1: json.title,
            paragraphs: [json.description ?? ''],
            links: author ? [{ path: `/author/${author}`, label: json.author.displayName || author }] : [],
          },
        }
      }
    }
    return { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
  }

  if ((match = pathname.match(/^\/author\/([^/]+)$/))) {
    const username = match[1]
    // redirect: 'manual' — бэкенд отвечает 301 на старый ник или другой
    // регистр (см. lookupAuthorUsername на бэкенде). Для поисковиков и
    // старых ссылок отдаём настоящий 301 на актуальный /author/<ник>, а не
    // страницу со старым адресом и новым canonical.
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    let res: Response | null = null
    try {
      res = await fetch(`${API_ORIGIN}/api/originals/authors/${username}`, { signal: controller.signal, redirect: 'manual' })
    } catch {
      res = null
    } finally {
      clearTimeout(timer)
    }
    if (res && res.status === 301) {
      const target = res.headers.get('location')?.match(/\/authors\/([^/?#]+)/)?.[1]
      if (target && target !== username) {
        return { title: '', description: '', redirectTo: `/author/${target}` }
      }
    }
    if (res && res.ok) {
      const json: any = await res.json().catch(() => null)
      if (json?.displayName) {
        return {
          title: interpolate(authorTitleTemplate, { name: json.displayName, username: json.username ?? username }),
          description: interpolate(authorDescTemplate, { name: json.displayName }),
          body: {
            h1: json.displayName,
            paragraphs: [json.bio ?? ''],
            links: (json.mangas ?? []).map((m: any) => ({ path: `/originals/${m.id}`, label: m.title })),
          },
        }
      }
    }
    return { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
  }

  // Остальные маршруты (reader, admin, creator studio и т.д.) — SEO не
  // критичен (не целевые для поиска страницы), отдаём дефолтный тег
  // из index.html как есть, middleware их вообще не трогает (см. config.matcher ниже).
  return { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
}

function buildHeadExtra(pathname: string, lang: Lang, meta: PageMeta): string {
  const canonicalPath = pathname === '' ? '/' : pathname
  const urlFor = (l: string) => (l === DEFAULT_LANG ? `${SITE_ORIGIN}${canonicalPath}` : `${SITE_ORIGIN}${canonicalPath}?lang=${l}`)

  const hreflangLinks = LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${urlFor(l)}" />`).join('\n    ')
  const xDefault = `<link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${canonicalPath}" />`
  const canonical = `<link rel="canonical" href="${urlFor(lang)}" />`

  return `<title>${escapeHtml(meta.title)}</title>\n    <meta name="description" content="${escapeHtml(meta.description)}" />\n    ${canonical}\n    ${hreflangLinks}\n    ${xDefault}`
}

// "matcher" — best-effort подсказка платформе, каких путей это вообще
// касается (поддержка синтаxsиса с параметрами вне Next.js не
// гарантирована). Реальная защита — isKnownSeoPath() в самом теле
// middleware ниже: она отсекает всё остальное (/assets/*, /api/*,
// /sitemap.xml, /favicon.svg, /reader, /admin и т.д.) без единого
// сетевого запроса, даже если платформа матчер не учла и дергает
// middleware вообще на каждый запрос.
export const config = {
  matcher: [
    '/',
    '/search',
    '/catalog',
    '/catalog/:type',
    '/originals',
    '/top',
    '/updates',
    '/categories',
    '/terms',
    '/privacy',
    '/publishing-rules',
    '/premium',
    '/authors',
    '/forum',
    '/publish-guide',
    '/become-author',
    '/title/:id',
    '/originals/:id',
    '/author/:username',
  ],
}

function isKnownSeoPath(pathname: string): boolean {
  if (pathname === '/' || pathname === '' || pathname === '/search' || pathname === '/catalog' || pathname === '/publish-guide' || pathname === '/become-author') {
    return true
  }
  if (/^\/catalog\/(manga|manhwa|manhua|comic)$/.test(pathname) || SIMPLE_PAGES[pathname]) return true
  return /^\/title\/[^/]+$/.test(pathname) || /^\/originals\/[^/]+$/.test(pathname) || /^\/author\/[^/]+$/.test(pathname)
}

export default async function middleware(request: Request): Promise<Response | undefined> {
  if (request.method !== 'GET') return undefined
  const url = new URL(request.url)
  if (!isKnownSeoPath(url.pathname)) return undefined
  const accept = request.headers.get('accept') ?? ''
  if (accept && !accept.includes('text/html') && !accept.includes('*/*')) return undefined

  // Старые адреса вкладок: /catalog?type=manga → /catalog/manga (остальные параметры остаются).
  const legacyType = url.pathname === '/catalog' ? url.searchParams.get('type') : null
  if (legacyType && (CATALOG_TYPES as readonly string[]).includes(legacyType)) {
    const rest = new URLSearchParams(url.searchParams)
    rest.delete('type')
    const query = rest.toString()
    return new Response(null, {
      status: 301,
      headers: { location: `${SITE_ORIGIN}/catalog/${legacyType}${query ? `?${query}` : ''}`, 'cache-control': 'public, max-age=3600, s-maxage=86400' },
    })
  }

  const lang = langFromRequest(url)

  // Cookie нужна на превью с защитой Vercel: без неё этот запрос получает страницу входа.
  const cookie = request.headers.get('cookie')
  const originResponse = await fetch(new URL('/index.html', url), { headers: { accept: 'text/html', ...(cookie ? { cookie } : {}) } })
  if (!originResponse.ok) return undefined
  let html = await originResponse.text()
  // Пришло не наше приложение (страница входа, ошибка хостинга): не трогаем, Vercel отдаст страницу сам.
  if (!html.includes('<div id="root">')) return undefined

  const meta = await resolvePageMeta(url.pathname, lang)
  if (meta.redirectTo) {
    return new Response(null, {
      status: 301,
      headers: {
        location: `${SITE_ORIGIN}${meta.redirectTo}${url.search}`,
        // Короткий кэш: после возврата ника (или освобождения старого)
        // редирект не должен жить на CDN долго.
        'cache-control': 'public, max-age=60, s-maxage=300',
      },
    })
  }
  const headExtra = buildHeadExtra(url.pathname, lang, meta)

  html = html.replace(/<html lang="[^"]*">/, `<html lang="${lang}">`)
  html = html.replace(/<title>[\s\S]*?<\/title>/, '')
  html = html.replace(/<meta\s+name="description"[\s\S]*?\/>/, '')
  html = html.replace(/<meta\s+name="keywords"[\s\S]*?\/>/, '')
  html = html.replace('</head>', () => `    ${headExtra}\n  </head>`)
  // Содержимое в самом HTML: React при запуске заменяет содержимое #root своим.
  if (meta.body) {
    const shell = renderBody(meta.body, lang)
    html = html.replace('<div id="root"></div>', () => `<div id="root">${shell}</div>`)
  }

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // Без Cache-Control этот Response не кэшировался на CDN Vercel вообще —
      // КАЖДЫЙ визит (включая ботов) заново дожидался внутреннего fetch
      // index.html выше и (для /title, /originals, /author) похода в
      // MangaDex/бэкенд, что добавляло заметную задержку до первого байта
      // (см. сессию: TTFB ~1.5s на проде против <0.3s у статики). s-maxage —
      // кэш на edge CDN (быстро для всех следующих посетителей этого же
      // пути+языка), stale-while-revalidate — отдаём кэш мгновенно, обновляя
      // в фоне, max-age=300 — короткое кэширование и в браузере тоже
      // (title/description не обязаны быть свежими посекундно).
      'cache-control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
