import { API_BASE } from '../../config/api'
import i18n from '../../i18n'
import { captchaHeaders } from '../turnstile'

/*
  Бесплатный план Render "усыпляет" backend после ~15 минут без запросов —
  первый реальный запрос после паузы может занять до ~50 секунд, и
  выглядит это как "форма зависла" (см. DECISIONS.md). pingServer()
  дёргает /health в фоне сразу при открытии страницы входа — не ждём
  ответа, просто даём серверу шанс проснуться заранее, пока пользователь
  ещё вводит email и пароль.
*/
export function pingServer(): void {
  const origin = API_BASE.replace(/\/api\/?$/, '')
  fetch(`${origin}/health`).catch(() => {})
}

export interface AuthUser {
  id: string
  email: string
  name: string
  isAdmin: boolean
  /** username профиля автора (/author/:username) — null, если профиля ещё нет (публикаций не было) */
  authorUsername: string | null
  /** Аватар из AuthorProfile, если он есть — null, пока профиля автора нет или аватар не загружен */
  avatarUrl: string | null
  // --- MangaGreen Premium (см. E1/E7) — своё оформление, известно сразу из /auth/me, без отдельного запроса ---
  isPremium: boolean
  /** Premium выдан ролью админа (постоянный). Старый бэкенд поля не присылает. */
  premiumPermanent?: boolean
  avatarFrame: string | null
  accentColor: string | null
  /** Фон шапки профиля (Premium). Старый бэкенд поля не присылает. */
  profileTheme?: string | null
  /** Вход через Google/Яндекс (ник выдан автоматически). Старый бэкенд поля не присылает. */
  oauthAccount?: boolean
  /** ISO-дата последней смены ника; null/нет — ещё не менял (см. NicknamePrompt). */
  usernameChangedAt?: string | null
}

interface AuthResponse {
  token: string
  user: AuthUser
}

/**
 * Отличается от обычной Error полем status — AuthContext по нему решает,
 * правда ли токен невалиден (401/404 от /auth/me), или сервер просто
 * недоступен (сетевая ошибка, 5xx, "холодный" Render) — во втором случае
 * разлогинивать пользователя нельзя, токен ещё живой (см. AuthContext.tsx).
 */
export class ApiError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // Лимит и капча — на языке интерфейса (сервер присылает код и запасной русский текст).
    if (data.code === 'rate_limited') throw new ApiError(i18n.t('errors.rateLimited'), res.status)
    if (data.code === 'captcha_required' || data.code === 'captcha_failed') throw new ApiError(i18n.t('captcha.rejected'), res.status)
    throw new ApiError(data.error ?? i18n.t('errors.server', { status: res.status }), res.status)
  }
  return data
}

export async function registerRequest(
  name: string,
  email: string,
  password: string,
  username: string,
): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await captchaHeaders()) },
    body: JSON.stringify({ name, email, password, username }),
  })
  return parseJsonOrThrow(res)
}

export async function loginRequest(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await captchaHeaders()) },
    body: JSON.stringify({ email, password }),
  })
  return parseJsonOrThrow(res)
}

/** credential — ID-токен, который отдаёт Google Identity Services после входа */
export async function googleLoginRequest(credential: string): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  })
  return parseJsonOrThrow(res)
}

export async function meRequest(token: string): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  return parseJsonOrThrow(res)
}

export async function forgotPasswordRequest(email: string): Promise<void> {
  const res = await fetch(`${API_BASE}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await captchaHeaders()) },
    body: JSON.stringify({ email }),
  })
  await parseJsonOrThrow(res)
}

export async function resetPasswordRequest(token: string, newPassword: string): Promise<void> {
  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await captchaHeaders()) },
    body: JSON.stringify({ token, newPassword }),
  })
  await parseJsonOrThrow(res)
}

/** Общий fetch с токеном — используют services/favorites и services/progress для запросов к бэкенду. */
export async function authorizedFetch(path: string, token: string, init: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    // Нужно для admin/exclude-visits (см. Admin.tsx) — ставит/снимает
    // кросс-доменную куку is_owner, без credentials браузер её не примет.
    // Остальным вызовам через authorizedFetch не мешает — куки не при чём.
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  })
  return parseJsonOrThrow(res)
}
