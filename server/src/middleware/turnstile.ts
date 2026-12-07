import type { NextFunction, Request, Response } from 'express'
import { isTurnstileConfigured, verifyTurnstileToken } from '../utils/turnstile.js'
import { clientKey } from '../utils/clientKey.js'

/*
  Серверная проверка Cloudflare Turnstile для пишущих действий (вход,
  регистрация, восстановление пароля, комментарии и жалобы, создание работ и
  глав). Чтение сайта не проверяется.

  Выключатели:
    - TURNSTILE_SECRET_KEY не задан — проверки нет (как и раньше на регистрации);
    - TURNSTILE_ENFORCE=false (Render → Environment) — аварийный выключатель на
      случай сбоя Cloudflare, без релиза. По умолчанию проверка включена.
  Фронтенд узнаёт состояние через GET /api/turnstile-status и при выключенной
  проверке даже не загружает скрипт Cloudflare.

  Токен — в заголовке x-turnstile-token (или в поле тела turnstileToken:
  так присылала форма регистрации до этой правки). Токен одноразовый.
*/

export function isTurnstileEnforced(): boolean {
  return isTurnstileConfigured() && process.env.TURNSTILE_ENFORCE?.trim().toLowerCase() !== 'false'
}

const REJECT_TEXT = 'Не удалось подтвердить, что вы не робот. Обновите страницу и попробуйте снова.'

export async function requireTurnstile(req: Request, res: Response, next: NextFunction) {
  if (!isTurnstileEnforced()) {
    next()
    return
  }
  const header = req.headers['x-turnstile-token']
  const fromBody = (req.body as { turnstileToken?: unknown } | undefined)?.turnstileToken
  const token = typeof header === 'string' && header ? header : typeof fromBody === 'string' ? fromBody : ''
  if (!token) {
    res.status(403).json({ error: REJECT_TEXT, code: 'captcha_required' })
    return
  }
  if (!(await verifyTurnstileToken(token, clientKey(req)))) {
    res.status(403).json({ error: REJECT_TEXT, code: 'captcha_failed' })
    return
  }
  next()
}
