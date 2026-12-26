// Собирает блог в готовые HTML-страницы: content/blog/*.md → dist/blog/<slug>/index.html,
// список dist/blog/index.html и dist/blog/posts.json (его читает api/sitemap.ts).
// Запускается после vite build (см. "build" в package.json). Текст статьи лежит в HTML,
// а не подгружается скриптом: поисковик видит его без JavaScript.
//
//   BLOG_SRC=путь  — другая папка со статьями (для проверки на тестовых данных)
//   BLOG_OUT=путь  — другая папка для результата (по умолчанию dist)
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { marked } from 'marked'

const SITE = 'https://www.mangagreen.com'
const SRC = process.env.BLOG_SRC ?? 'content/blog'
const OUT = join(process.env.BLOG_OUT ?? 'dist', 'blog')
const REQUIRED = ['title', 'description', 'slug', 'lang', 'h1', 'date']

const LABELS = {
  en: { catalog: 'Catalog', top: 'Top', authors: 'Authors', blog: 'Blog', publish: 'Publish your work', forAuthors: 'For authors', become: 'Become an author', howTo: 'How to publish', rules: 'Publishing rules', about: 'About', terms: 'Terms', privacy: 'Privacy', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', comic: 'Comic', published: 'Published', updated: 'updated', blogTitle: 'MangaGreen blog', blogLead: 'Guides to reading manga, manhwa and comics, and to publishing your own.', ruTitle: 'Articles in Russian' },
  ru: { catalog: 'Каталог', top: 'Топ', authors: 'Авторы', blog: 'Блог', publish: 'Опубликовать работу', forAuthors: 'Авторам', become: 'Стать автором', howTo: 'Как опубликовать', rules: 'Правила публикации', about: 'О проекте', terms: 'Условия', privacy: 'Конфиденциальность', manga: 'Манга', manhwa: 'Манхва', manhua: 'Маньхуа', comic: 'Комиксы', published: 'Опубликовано', updated: 'обновлено', blogTitle: 'Блог MangaGreen', blogLead: 'Руководства по чтению манги, манхвы и комиксов и по публикации собственных работ.', ruTitle: 'Статьи на русском' },
}
const L = (lang) => LABELS[lang] ?? LABELS.en

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function parse(file, text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) throw new Error(`${file}: нет блока полей между ---`)
  const meta = {}
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/)
    if (kv) meta[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '')
  }
  for (const key of REQUIRED) if (!meta[key]) throw new Error(`${file}: нет поля ${key}`)
  if (!/^[a-z0-9-]+$/.test(meta.slug)) throw new Error(`${file}: slug только из a-z, 0-9 и дефиса`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${file}: date в формате ГГГГ-ММ-ДД`)
  return { meta, body: text.slice(m[0].length) }
}

// Комментарии CSS в статьи не нужны: они только раздувают страницу.
const tokens = readFileSync('src/styles/tokens.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const css = `${tokens}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg-base);color:var(--text-primary);font-family:var(--font-sans);font-size:17px;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:var(--accent-hover)}
img{max-width:100%;height:auto;display:block}
.top{display:flex;align-items:center;gap:var(--space-6);flex-wrap:wrap;padding:var(--space-3) var(--space-6);border-bottom:1px solid var(--border-subtle);background:var(--bg-sidebar);position:sticky;top:0;z-index:5}
.top .logo{display:inline-flex;align-items:center;gap:var(--space-2);font-weight:800;font-size:18px;color:var(--text-primary);text-decoration:none}
.top .mark{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;background:var(--accent);color:#fff;font-weight:800;font-size:16px}
.top .publish{margin-left:auto;display:inline-flex;align-items:center;min-height:40px;padding:0 var(--space-4);border-radius:var(--radius-full);background:var(--accent);color:#fff;font-weight:600;font-size:14px;text-decoration:none}
.top .publish:hover{filter:brightness(1.08)}
.top nav{display:flex;gap:var(--space-5);flex-wrap:wrap;font-size:15px}
.top nav a{color:var(--text-secondary);text-decoration:none;min-height:44px;display:inline-flex;align-items:center}
.top nav a:hover{color:var(--text-primary)}
main{max-width:720px;margin:0 auto;padding:var(--space-8) var(--space-4) var(--space-12)}
h1{font-size:2rem;line-height:1.2;margin:0 0 var(--space-4)}
h2{font-size:1.4rem;line-height:1.3;margin:var(--space-12) 0 var(--space-3)}
h3{font-size:1.15rem;margin:var(--space-8) 0 var(--space-2)}
.lead{font-size:1.15rem;color:var(--text-secondary);margin:0 0 var(--space-4)}
.meta{font-size:14px;color:var(--text-tertiary);margin:0 0 var(--space-6)}
.cover{border-radius:var(--radius-md);margin:0 0 var(--space-6)}
ul,ol{padding-left:1.4em}
li{margin:var(--space-1) 0}
blockquote{margin:var(--space-4) 0;padding:var(--space-2) var(--space-4);border-left:3px solid var(--accent);color:var(--text-secondary)}
table{border-collapse:collapse;width:100%;display:block;overflow-x:auto}
th,td{border:1px solid var(--border-subtle);padding:var(--space-2) var(--space-3);text-align:left}
code{background:var(--bg-input);padding:1px 6px;border-radius:var(--radius-sm);font-size:.9em}
.list{list-style:none;padding:0;display:grid;gap:var(--space-4)}
.card{display:block;padding:var(--space-5);background:var(--bg-surface);border:1px solid var(--border-subtle);border-radius:var(--radius-md);text-decoration:none;color:inherit}
.card:hover{background:var(--bg-surface-hover)}
.card h2{margin:0 0 var(--space-2);font-size:1.2rem}
.card p{margin:0;color:var(--text-secondary);font-size:15px}
.card time{display:block;margin-top:var(--space-2);font-size:13px;color:var(--text-tertiary)}
footer{border-top:1px solid var(--border-subtle);padding:var(--space-8) var(--space-6);font-size:14px;color:var(--text-tertiary)}
footer .cols{max-width:1100px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:var(--space-6)}
footer h3{margin:0 0 var(--space-2);font-size:13px;color:var(--text-primary)}
footer a{display:flex;align-items:center;min-height:40px;color:var(--text-secondary);text-decoration:none}
footer a:hover{color:var(--text-primary)}
footer .legal{max-width:1100px;margin:var(--space-6) auto 0;padding-top:var(--space-4);border-top:1px solid var(--border-subtle);text-align:center}
@media (max-width:480px){body{font-size:16px}h1{font-size:1.6rem}}`

const themeScript = `try{var t=localStorage.getItem('mangared:theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){}`

function page({ lang, title, description, canonical, body, ogType = 'website', ogImage, jsonLd, alternates = [] }) {
  const l = L(lang)
  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${esc(canonical)}" />
${alternates.map((a) => `<link rel="alternate" hreflang="${esc(a.lang)}" href="${esc(a.url)}" />`).join('\n')}
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<meta property="og:site_name" content="MangaGreen" />
<meta property="og:type" content="${ogType}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:url" content="${esc(canonical)}" />
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}" />\n<meta name="twitter:card" content="summary_large_image" />` : '<meta name="twitter:card" content="summary" />'}
<script>${themeScript}</script>
<style>${css}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<header class="top">
<a class="logo" href="/"><span class="mark">M</span>MangaGreen</a>
<nav aria-label="Main"><a href="/catalog">${l.catalog}</a><a href="/top">${l.top}</a><a href="/authors">${l.authors}</a><a href="/blog">${l.blog}</a></nav>
<a class="publish" href="/become-author">${l.publish}</a>
</header>
${body}
<footer>
<div class="cols">
<div><h3>${l.catalog}</h3><a href="/catalog/manga">${l.manga}</a><a href="/catalog/manhwa">${l.manhwa}</a><a href="/catalog/manhua">${l.manhua}</a><a href="/catalog/comic">${l.comic}</a></div>
<div><h3>${l.forAuthors}</h3><a href="/become-author">${l.become}</a><a href="/publish-guide">${l.howTo}</a><a href="/publishing-rules">${l.rules}</a><a href="/authors">${l.authors}</a></div>
<div><h3>${l.about}</h3><a href="/blog">${l.blog}</a><a href="/terms">${l.terms}</a><a href="/privacy">${l.privacy}</a></div>
</div>
<p class="legal">&copy; MangaGreen</p>
</footer>
</body>
</html>
`
}

const absolute = (src) => (/^https?:\/\//.test(src) ? src : `${SITE}${src.startsWith('/') ? '' : '/'}${src}`)

if (!existsSync(SRC)) {
  console.log(`Блог: папки ${SRC} нет, страницы не создаются.`)
  process.exit(0)
}

const posts = readdirSync(SRC)
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const { meta, body } = parse(`${SRC}/${f}`, readFileSync(`${SRC}/${f}`, 'utf8'))
    if (meta.slug !== f.replace(/\.md$/, '')) throw new Error(`${SRC}/${f}: slug «${meta.slug}» не совпадает с именем файла`)
    return { meta, html: marked.parse(body, { gfm: true }) }
  })
  .filter((p) => p.meta.draft !== 'true')
  .sort((a, b) => b.meta.date.localeCompare(a.meta.date))

if (!posts.length) {
  console.log('Блог: опубликованных статей нет, страницы не создаются.')
  process.exit(0)
}

for (const { meta, html } of posts) {
  const url = `${SITE}/blog/${meta.slug}`
  const updated = meta.updated || meta.date
  const cover = meta.cover ? absolute(meta.cover) : undefined
  const body = `<main>
<article>
<h1>${esc(meta.h1)}</h1>
${meta.lead ? `<p class="lead">${esc(meta.lead)}</p>` : ''}
<p class="meta">${L(meta.lang).published} <time datetime="${meta.date}">${meta.date}</time>${updated !== meta.date ? `, ${L(meta.lang).updated} <time datetime="${updated}">${updated}</time>` : ''}</p>
${cover ? `<img class="cover" src="${esc(meta.cover)}" alt="${esc(meta.coverAlt)}" width="720" />` : ''}
${html}
</article>
</main>`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: meta.h1,
    description: meta.description,
    inLanguage: meta.lang,
    datePublished: meta.date,
    dateModified: updated,
    mainEntityOfPage: url,
    ...(cover ? { image: cover } : {}),
    author: { '@type': 'Organization', name: 'MangaGreen', url: SITE },
    publisher: { '@type': 'Organization', name: 'MangaGreen', url: SITE },
  }
  // Версия на другом языке (поле alternate: slug второй статьи) — для hreflang в обе стороны.
  const other = posts.find((p) => p.meta.slug === meta.alternate || p.meta.alternate === meta.slug)
  const alternates = other
    ? [{ lang: meta.lang, url }, { lang: other.meta.lang, url: `${SITE}/blog/${other.meta.slug}` }]
    : []
  mkdirSync(join(OUT, meta.slug), { recursive: true })
  writeFileSync(join(OUT, meta.slug, 'index.html'), page({ lang: meta.lang, title: meta.title, description: meta.description, canonical: url, body, ogType: 'article', ogImage: cover, jsonLd, alternates }))
}

const card = ({ meta }) => `<li><a class="card" href="/blog/${meta.slug}"><h2>${esc(meta.h1)}</h2><p>${esc(meta.lead || meta.description)}</p><time datetime="${meta.date}">${meta.date}</time></a></li>`

const listBody = `<main>
<h1>MangaGreen blog</h1>
<p class="lead">Guides to reading manga, manhwa and comics, and to publishing your own.</p>
<ul class="list">
${posts.filter((p) => p.meta.lang === 'en').map(card).join('\n')}
</ul>
${posts.some((p) => p.meta.lang === 'ru') ? `<h2 lang="ru">${L('ru').ruTitle}</h2>
<ul class="list" lang="ru">
${posts.filter((p) => p.meta.lang === 'ru').map(card).join('\n')}
</ul>` : ''}
</main>`
mkdirSync(OUT, { recursive: true })
writeFileSync(
  join(OUT, 'index.html'),
  page({
    lang: 'en',
    title: 'MangaGreen blog: guides to manga, manhwa and comics',
    description: 'Guides to reading manga, manhwa and comics online, and to publishing your own work on MangaGreen.',
    canonical: `${SITE}/blog`,
    body: listBody,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'MangaGreen blog', url: `${SITE}/blog` },
  }),
)
writeFileSync(join(OUT, 'posts.json'), JSON.stringify(posts.map(({ meta }) => ({ slug: meta.slug, lang: meta.lang, date: meta.date, updated: meta.updated || meta.date, title: meta.h1, lead: meta.lead || meta.description }))))
console.log(`Блог: статей ${posts.length} → ${OUT}`)
