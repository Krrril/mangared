/*
  Запасной путь для страниц глав MangaDex — Vercel Edge Function. Доступна как
  /pages/<data|data-saver>/<hash>/<файл> (rewrite в vercel.json).

  Зачем: если узла раздачи нет нужной страницы в кэше, он отвечает браузеру
  404, а uploads.mangadex.org отвечает браузерам чужих сайтов 403 "Bot
  challenge not passed" (их правила требуют проксировать такие запросы, см.
  https://api.mangadex.org/docs/2-limitations/). Сервер ходит с честным
  User-Agent и получает обычный ответ.

  Правила:
    - сюда читалка идёт только за страницей, которая не открылась напрямую
      (см. src/api/mangadex/chapters.ts), весь трафик глав через нас не идёт;
    - белый список адресов: это не открытый прокси;
    - чужим сайтам не отдаём (Sec-Fetch-Site: cross-site), а ответы из кэша CDN,
      до которых функция не доходит, защищает Cross-Origin-Resource-Policy;
    - копий не храним, только кэш CDN Vercel;
    - к MangaDex одна попытка на запрос, мягкий лимит на IP.
*/

export const config = { runtime: 'edge' }

const UPSTREAM = 'https://uploads.mangadex.org'
const USER_AGENT = 'MangaGreen/1.0 (+https://www.mangagreen.com)'
const UPSTREAM_TIMEOUT_MS = 20_000
const QUALITY_RE = /^(?:data|data-saver)$/
const HASH_RE = /^[0-9a-f]{32}$/
const FILE_RE = /^[A-Za-z0-9]{1,8}-[0-9a-f]{64}\.(?:jpg|jpeg|png|gif|webp)$/i

// Имя файла содержит хеш содержимого, поэтому по одному адресу всегда одна картинка.
const SUCCESS_CACHE = 'public, max-age=86400, s-maxage=2592000, immutable'
const FAILURE_CACHE = 'public, max-age=0, s-maxage=60'

const MISS_LIMIT_PER_MIN = 200
const missWindow = new Map<string, { count: number; resetAt: number }>()

function allowMiss(ip: string, now = Date.now()): boolean {
  if (missWindow.size > 2000) {
    for (const [k, v] of missWindow) if (v.resetAt <= now) missWindow.delete(k)
  }
  const cur = missWindow.get(ip)
  if (!cur || cur.resetAt <= now) {
    missWindow.set(ip, { count: 1, resetAt: now + 60_000 })
    return true
  }
  if (cur.count >= MISS_LIMIT_PER_MIN) return false
  cur.count += 1
  return true
}

function empty(status: number, extra: Record<string, string> = {}): Response {
  return new Response(null, {
    status,
    headers: { 'cache-control': FAILURE_CACHE, 'x-content-type-options': 'nosniff', ...extra },
  })
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return empty(405, { allow: 'GET, HEAD' })
  if (request.headers.get('sec-fetch-site') === 'cross-site') return empty(403, { 'cache-control': 'no-store' })

  const url = new URL(request.url)
  const quality = url.searchParams.get('q') ?? ''
  const hash = url.searchParams.get('hash') ?? ''
  const file = url.searchParams.get('file') ?? ''
  if (!QUALITY_RE.test(quality) || !HASH_RE.test(hash) || !FILE_RE.test(file)) return empty(404)

  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (!allowMiss(ip)) return empty(429, { 'retry-after': '60', 'cache-control': 'no-store' })

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  let upstream: Response
  try {
    upstream = await fetch(`${UPSTREAM}/${quality}/${hash}/${file}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'image/*' },
      signal: controller.signal,
    })
  } catch {
    return empty(502)
  } finally {
    // Таймаут только на ответ: дальше картинка идёт потоком.
    clearTimeout(timer)
  }

  const type = upstream.headers.get('content-type') ?? ''
  if (!upstream.ok || !type.startsWith('image/')) {
    await upstream.body?.cancel().catch(() => {})
    return empty(upstream.status === 404 ? 404 : 502)
  }

  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': type, 'cache-control': SUCCESS_CACHE, 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-site' },
  })
}
