import { API_BASE } from '../config/api'
import { isCachedPath } from '../config/cachedPaths'
import { getStoredToken } from './auth/token'

/** Дольше ждать кэш незачем: пойдём на сервер напрямую. */
const CACHE_TIMEOUT_MS = 10_000

/**
 * Публичный GET. Гостю ответ приходит из кэша Vercel (см. api/cached.ts),
 * поэтому сайт не пустой, пока сервер просыпается. Вошедший пользователь идёт
 * на сервер напрямую, чтобы сразу видеть свои изменения.
 */
export async function cachedFetch(path: string): Promise<Response> {
  if (import.meta.env.PROD && !getStoredToken() && isCachedPath(path)) {
    try {
      const res = await fetch(`/api/cached?p=${encodeURIComponent(path)}`, { signal: AbortSignal.timeout(CACHE_TIMEOUT_MS) })
      if (res.ok && res.headers.get('content-type')?.includes('json')) return res
    } catch {
      // кэш не ответил: ниже обычный запрос
    }
  }
  return fetch(`${API_BASE}${path}`)
}
