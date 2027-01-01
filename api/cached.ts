/*
  Кэш публичных ответов API для гостей — Vercel Edge Function, /api/cached?p=<путь>.

  Зачем: бесплатный сервер на Render засыпает после ~15 минут без запросов, и
  первый гость до минуты видел пустой сайт. CDN Vercel отдаёт сохранённый
  ответ сразу, а свежий забирает у сервера в фоне.

  Только GET, только пути из белого списка, без куки и токенов посетителя.
  Если здесь не вышло, фронтенд идёт на сервер напрямую (см.
  src/services/cachedFetch.ts).
*/
import { isCachedPath } from '../src/config/cachedPaths'

export const config = { runtime: 'edge' }

const API_ORIGIN = 'https://mangared-api.onrender.com/api'
const UPSTREAM_TIMEOUT_MS = 20_000

// Две минуты ответ свежий, до недели отдаётся сразу и обновляется в фоне.
const SUCCESS_CACHE = 'public, max-age=0, s-maxage=120, stale-while-revalidate=604800'

function fail(status: number): Response {
  return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return fail(405)
  const path = new URL(request.url).searchParams.get('p') ?? ''
  if (!isCachedPath(path)) return fail(404)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)
  try {
    const upstream = await fetch(`${API_ORIGIN}${path}`, { headers: { accept: 'application/json' }, signal: controller.signal })
    const type = upstream.headers.get('content-type') ?? ''
    if (!upstream.ok || !type.includes('json')) return fail(upstream.status === 404 ? 404 : 502)
    const body = await upstream.text()
    return new Response(body, {
      status: 200,
      headers: { 'content-type': type, 'cache-control': SUCCESS_CACHE, 'x-content-type-options': 'nosniff' },
    })
  } catch {
    return fail(504)
  } finally {
    clearTimeout(timer)
  }
}
