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
import { genreId } from './src/constants/genres'
import { MANGADEX_ENABLED, visibleTypes } from './src/config/mangadex'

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

/** Ответ внешнего API: данные, «такого нет» или «сервер не ответил» (это разные вещи). */
type Fetched = { json: any } | 'missing' | 'down'

async function fetchData(url: string, ms: number): Promise<Fetched> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (res.status === 404 || res.status === 400) return 'missing'
    if (!res.ok) return 'down'
    return { json: await res.json() }
  } catch {
    return 'down'
  } finally {
    clearTimeout(timer)
  }
}

/** Публичные данные нашего сервера: сначала из кэша (отвечает, даже когда сервер спит), потом напрямую. */
async function fetchOwn(path: string, ms: number): Promise<Fetched> {
  const cached = await fetchData(`${SITE_ORIGIN}/api/cached?p=${encodeURIComponent(path)}`, ms)
  return typeof cached === 'string' ? fetchData(`${API_ORIGIN}/api${path}`, ms) : cached
}

/** Ссылка на страницу на выбранном языке: у английского (основного) без ?lang=. */
function pageUrl(path: string, lang: string): string {
  return lang === DEFAULT_LANG ? `${SITE_ORIGIN}${path}` : `${SITE_ORIGIN}${path}?lang=${lang}`
}

/** Хлебные крошки для поисковика: главная, раздел, сама страница. */
function breadcrumbs(lang: Lang, items: [name: string, path: string][]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [['MangaGreen', '/'] as [string, string], ...items].map(([name, path], index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: pageUrl(path, lang),
    })),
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
async function listLinks(kind: '/originals' | '/authors' | '/forum'): Promise<PageBody['links'] | null> {
  if (kind === '/forum') {
    const topics = await fetchOwn('/forum/topics', 2500)
    if (typeof topics === 'string' || !Array.isArray(topics.json?.topics)) return null
    return topics.json.topics.map((x: any) => ({ path: `/forum/${x.id}`, label: x.title }))
  }
  const res = await fetchOwn('/originals/mangas?sort=new', 2500)
  if (typeof res === 'string' || !Array.isArray(res.json)) return null
  const json: any[] = res.json
  if (kind === '/originals') return json.map((m) => ({ path: `/originals/${m.id}`, label: m.title }))
  const authors = new Map<string, string>()
  for (const m of json) if (m.author?.username) authors.set(m.author.username, m.author.displayName || m.author.username)
  return [...authors].map(([username, label]) => ({ path: `/author/${username}`, label }))
}

/** Разделы сайта ссылками: по ним поисковик находит каталог, авторов и форум с главной. */
function sectionLinks(lang: Lang): NonNullable<PageBody['links']> {
  return [
    { path: '/catalog', label: text(lang, 'catalog.title') },
    ...visibleTypes(CATALOG_TYPES).map((k) => ({ path: `/catalog/${k}`, label: text(lang, `seo.catalogType.${k}.h1`) })),
    { path: '/originals', label: text(lang, 'originals.catalogTitle') },
    { path: '/authors', label: text(lang, 'authors.title') },
    { path: '/forum', label: text(lang, 'forum.title') },
  ]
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
  /** 'missing' — такой страницы нет (отдаём 404), 'down' — сервер не ответил (почти не кэшируем). */
  state?: 'missing' | 'down'
  /** Картинка для превью ссылки в мессенджерах и соцсетях. */
  image?: string
  /** Разметка schema.org. */
  jsonLd?: unknown[]
  /** Текст пишут посетители: один адрес без языковых версий и короткий кэш (запись могут удалить). */
  userContent?: boolean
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
  const isHub = pathname === '/' || pathname === '' || pathname === '/catalog'
  const kind = isHub ? '/originals' : pathname === '/originals' || pathname === '/authors' || pathname === '/forum' ? pathname : null
  const list = kind ? await listLinks(kind) : undefined
  const links = isHub ? [...sectionLinks(lang), ...(list ?? [])] : (list ?? undefined)
  return {
    ...meta,
    state: list === null ? 'down' : meta.state,
    body: { h1: text(lang, keys[0]), paragraphs: [text(lang, !MANGADEX_ENABLED && pathname === '/catalog' ? 'seo.pages.originals.description' : keys[1])], links },
  }
}

async function resolveHeadMeta(pathname: string, lang: Lang): Promise<PageMeta> {
  const t = LOCALES[lang]
  const tEn = LOCALES[DEFAULT_LANG]

  const titleTitleTemplate = t?.seo?.titlePage?.titleTemplate ?? tEn.seo.titlePage.titleTemplate
  const titleDescTemplate = t?.seo?.titlePage?.descriptionTemplate ?? tEn.seo.titlePage.descriptionTemplate
  const authorTitleTemplate = t?.seo?.authorPage?.titleTemplate ?? tEn.seo.authorPage.titleTemplate
  const authorDescTemplate = t?.seo?.authorPage?.descriptionTemplate ?? tEn.seo.authorPage.descriptionTemplate

  let match: RegExpMatchArray | null

  const homeMeta: PageMeta = { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
  const missing: PageMeta = {
    title: `${text(lang, 'comingSoon.notFound')} | MangaGreen`,
    description: homeMeta.description,
    body: { h1: text(lang, 'comingSoon.notFound'), paragraphs: [] },
    state: 'missing',
  }
  const down: PageMeta = { ...homeMeta, state: 'down' }

  if (pathname === '/' || pathname === '') {
    return {
      ...homeMeta,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'MangaGreen',
          url: pageUrl('/', lang),
          potentialAction: { '@type': 'SearchAction', target: `${SITE_ORIGIN}/search?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
        },
        { '@context': 'https://schema.org', '@type': 'Organization', name: 'MangaGreen', url: SITE_ORIGIN, logo: `${SITE_ORIGIN}/favicon.svg` },
      ],
    }
  }

  if (pathname === '/search') {
    return { title: t?.seo?.search?.title ?? tEn.seo.search.title, description: t?.seo?.search?.description ?? tEn.seo.search.description }
  }

  if (pathname === '/catalog') {
    return {
      title: t?.seo?.catalog?.title ?? tEn.seo.catalog.title,
      description: MANGADEX_ENABLED ? (t?.seo?.catalog?.description ?? tEn.seo.catalog.description) : text(lang, 'seo.pages.originals.description'),
    }
  }

  if ((match = pathname.match(/^\/catalog\/(manga|manhwa|manhua|comic)$/))) {
    const k = match[1]
    const pick = (field: string): string => t?.seo?.catalogType?.[k]?.[field] ?? tEn.seo.catalogType[k][field]
    return {
      title: pick('title'),
      description: MANGADEX_ENABLED ? pick('description') : text(lang, 'seo.pages.originals.description'),
      body: { h1: pick('h1'), paragraphs: [MANGADEX_ENABLED ? pick('intro') : text(lang, 'seo.pages.originals.description')] },
      jsonLd: [breadcrumbs(lang, [[text(lang, 'catalog.title'), '/catalog'], [pick('h1'), `/catalog/${k}`]])],
    }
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
    if (!MANGADEX_ENABLED) return missing
    const id = match[1]
    const res = await fetchData(`https://api.mangadex.org/manga/${id}?includes[]=cover_art`, 2500)
    if (res === 'missing') return missing
    if (res === 'down') return down
    const titleMap = res.json?.data?.attributes?.title ?? {}
    // Название на другом языке у MangaDex обычно лежит в altTitles.
    const altTitles: Record<string, string>[] = res.json?.data?.attributes?.altTitles ?? []
    const localName = titleMap[lang] ?? altTitles.find((alt) => alt[lang])?.[lang]
    const name = localName ?? titleMap[DEFAULT_LANG] ?? Object.values(titleMap)[0] ?? ''
    if (!name) return down
    const tags = (res.json?.data?.attributes?.tags ?? []).filter((tag: any) => tag?.attributes?.group === 'genre')
    const genreName = tags[0] ? localizedTagName(tags[0], DEFAULT_LANG) : ''
    const key = genreId(genreName)
    const genre = (key && t?.genres?.[key]) || genreName
    const cover = res.json?.data?.relationships?.find((r: any) => r.type === 'cover_art')?.attributes?.fileName
    return {
      title: interpolate(titleTitleTemplate, { name }),
      description: interpolate(titleDescTemplate, { name, genre }),
      image: cover ? `${SITE_ORIGIN}/covers/${id}/${cover}.512.jpg` : undefined,
    }
  }

  if ((match = pathname.match(/^\/originals\/([^/]+)$/))) {
    const id = match[1]
    const res = await fetchData(`${API_ORIGIN}/api/originals/mangas/${id}`, 3000)
    if (res === 'missing') return missing
    if (res === 'down' || !res.json?.title) return down
    const json = res.json
    const author = json.author?.username
    const authorName = json.author?.displayName || author
    return {
      title: interpolate(titleTitleTemplate, { name: json.title }),
      description: interpolate(titleDescTemplate, { name: json.title, genre: json.genres?.[0] ?? '' }),
      image: json.coverUrl ?? undefined,
      body: {
        h1: json.title,
        paragraphs: [json.description ?? ''],
        links: author ? [{ path: `/author/${author}`, label: authorName }] : [],
      },
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ComicSeries',
          name: json.title,
          url: pageUrl(pathname, lang),
          description: json.description || undefined,
          image: json.coverUrl ?? undefined,
          genre: json.genres?.length ? json.genres : undefined,
          inLanguage: json.primaryLanguage,
          author: author ? { '@type': 'Person', name: authorName, url: pageUrl(`/author/${author}`, lang) } : undefined,
        },
        breadcrumbs(lang, [[text(lang, 'originals.catalogTitle'), '/originals'], [json.title, pathname]]),
      ],
    }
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
    if (res?.status === 404) return missing
    const json: any = res && res.ok ? await res.json().catch(() => null) : null
    if (!json?.displayName) return down
    const description = interpolate(authorDescTemplate, { name: json.displayName })
    return {
      title: interpolate(authorTitleTemplate, { name: json.displayName, username: json.username ?? username }),
      description,
      image: json.avatarUrl ?? undefined,
      body: {
        h1: json.displayName,
        paragraphs: [json.bio ?? ''],
        links: (json.mangas ?? []).map((m: any) => ({ path: `/originals/${m.id}`, label: m.title })),
      },
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          url: pageUrl(pathname, lang),
          mainEntity: { '@type': 'Person', name: json.displayName, description: json.bio || undefined, image: json.avatarUrl ?? undefined, url: pageUrl(pathname, lang) },
        },
        breadcrumbs(lang, [[text(lang, 'authors.title'), '/authors'], [json.displayName, pathname]]),
      ],
    }
  }

  if ((match = pathname.match(/^\/forum\/([^/]+)$/))) {
    const res = await fetchData(`${API_ORIGIN}/api/forum/topics/${encodeURIComponent(match[1])}`, 3000)
    if (res === 'missing') return missing
    if (res === 'down') return down
    const topic = res.json?.topic
    if (!topic?.title) return down
    const posts: any[] = (res.json.posts ?? []).slice(0, 50)
    const person = (author: any) => ({ '@type': 'Person', name: author?.name ?? 'MangaGreen', url: author?.username ? pageUrl(`/author/${author.username}`, DEFAULT_LANG) : undefined })
    const short = String(topic.body ?? '').replace(/\s+/g, ' ').trim()
    return {
      title: `${topic.title} | ${text(lang, 'forum.title')} MangaGreen`,
      description: short.length > 160 ? `${short.slice(0, 157)}...` : short,
      userContent: true,
      body: { h1: topic.title, paragraphs: [topic.body, ...posts.map((p) => `${p.author?.name ?? ''}: ${p.text}`)] },
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'DiscussionForumPosting',
          headline: topic.title,
          text: topic.body,
          url: pageUrl(pathname, DEFAULT_LANG),
          datePublished: topic.createdAt,
          author: person(topic.author),
          interactionStatistic: { '@type': 'InteractionCounter', interactionType: 'https://schema.org/CommentAction', userInteractionCount: topic.repliesCount ?? posts.length },
          comment: posts.map((p) => ({ '@type': 'Comment', text: p.text, datePublished: p.createdAt, author: person(p.author) })),
        },
        breadcrumbs(lang, [[text(lang, 'forum.title'), '/forum'], [topic.title, pathname]]),
      ],
    }
  }

  // Остальные маршруты (reader, admin, creator studio и т.д.) — SEO не
  // критичен (не целевые для поиска страницы), отдаём дефолтный тег
  // из index.html как есть, middleware их вообще не трогает (см. config.matcher ниже).
  return { title: t?.seo?.home?.title ?? tEn.seo.home.title, description: t?.seo?.home?.description ?? tEn.seo.home.description }
}

function buildHeadExtra(pathname: string, lang: Lang, meta: PageMeta): string {
  const canonicalPath = pathname === '' ? '/' : pathname
  const tags = [`<title>${escapeHtml(meta.title)}</title>`, `<meta name="description" content="${escapeHtml(meta.description)}" />`]
  // Страницы нет: просим не индексировать и не объявляем ей адрес и языковые версии.
  if (meta.state === 'missing') return [...tags, '<meta name="robots" content="noindex" />'].join('\n    ')

  const url = pageUrl(canonicalPath, meta.userContent ? DEFAULT_LANG : lang)
  tags.push(`<link rel="canonical" href="${url}" />`)
  if (!meta.userContent) {
    for (const l of LANGS) tags.push(`<link rel="alternate" hreflang="${l}" href="${pageUrl(canonicalPath, l)}" />`)
    tags.push(`<link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${canonicalPath}" />`)
  }

  // Превью ссылки в Telegram, VK и соцсетях. Обложка вертикальная — маленькая карточка, общая картинка — большая.
  const og: [string, string][] = [
    ['og:site_name', 'MangaGreen'],
    ['og:type', 'website'],
    ['og:title', meta.title],
    ['og:description', meta.description],
    ['og:url', url],
    ['og:image', meta.image ?? `${SITE_ORIGIN}/og-default.png`],
  ]
  for (const [property, content] of og) tags.push(`<meta property="${property}" content="${escapeHtml(content)}" />`)
  tags.push(`<meta name="twitter:card" content="${meta.image ? 'summary' : 'summary_large_image'}" />`)

  // «<» внутри JSON экранируем: иначе текст пользователя мог бы закрыть тег <script>.
  for (const block of meta.jsonLd ?? []) tags.push(`<script type="application/ld+json">${JSON.stringify(block).replace(/</g, '\\u003c')}</script>`)
  return tags.join('\n    ')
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
    '/forum/:topicId',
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
  return /^\/title\/[^/]+$/.test(pathname) || /^\/originals\/[^/]+$/.test(pathname) || /^\/author\/[^/]+$/.test(pathname) || /^\/forum\/[^/]+$/.test(pathname)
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

  // Без MangaDex этих разделов нет: старые адреса из поиска ведут в общий каталог.
  if (!MANGADEX_ENABLED && (url.pathname === '/top' || url.pathname === '/catalog/manhua')) {
    return new Response(null, { status: 302, headers: { location: `${SITE_ORIGIN}/catalog${url.search}`, 'cache-control': 'public, max-age=300' } })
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
  // Общие теги превью из index.html заменяем тегами этой страницы.
  html = html.replace(/\s*<meta\s+(?:property="og:|name="twitter:)[^>]*>/g, '')
  html = html.replace('</head>', () => `    ${headExtra}\n  </head>`)
  // Содержимое в самом HTML: React при запуске заменяет содержимое #root своим.
  if (meta.body) {
    const shell = renderBody(meta.body, lang)
    html = html.replace('<div id="root"></div>', () => `<div id="root">${shell}</div>`)
  }

  return new Response(html, {
    status: meta.state === 'missing' ? 404 : 200,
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
      // Отсутствующую страницу и молчащий сервер кэшируем совсем ненадолго: иначе общий
      // заголовок вместо названия работы остался бы на час.
      'cache-control': meta.state
        ? `public, max-age=0, s-maxage=${meta.state === 'down' ? 30 : 60}`
        : meta.userContent
          ? 'public, max-age=0, s-maxage=300'
          : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
