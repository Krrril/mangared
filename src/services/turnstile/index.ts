import i18n from '../../i18n'
import { API_BASE } from '../../config/api'
import { TURNSTILE_SITE_KEY } from '../../config/turnstile'
import { isSearchBot } from './bots'
import styles from './captcha.module.css'

/*
  Cloudflare Turnstile на фронтенде: окно при заходе на сайт (runEntryGate) и
  получение токена прямо перед пишущим действием (вход,
  регистрация, восстановление пароля, комментарий, жалоба, создание работы и
  глав). Формы ничего о капче не знают: API-функции вызывают captchaHeaders().

  - При заходе на сайт — один раз в GATE_TTL_MS (см. runEntryGate ниже).
    Роботы поисковиков (./bots.ts) проходят без окна.
  - Если сервер говорит, что проверка выключена (TURNSTILE_ENFORCE=false), или
    на фронтенде нет site key — токен не запрашивается.
  - Обычно проверка проходит незаметно (appearance: interaction-only). Окно
    появляется, только если нужно действие пользователя, проверка идёт дольше
    секунды или виджет не загрузился (блокировщик рекламы, сбой) — тогда
    понятное сообщение и кнопка «Повторить».
*/

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
/** Сколько ждать токен без участия пользователя, прежде чем считать проверку не загрузившейся. */
const TIMEOUT_MS = 15_000
const SHOW_CARD_AFTER_MS = 1000
const STATUS_TTL_MS = 30_000

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

export class CaptchaCancelledError extends Error {}

let statusCache: { at: number; enforced: boolean } | null = null

/** fallback — что считать ответом, если сервер недоступен или не знает этот адрес. */
async function isEnforced(fallback = true, timeoutMs = 8000): Promise<boolean> {
  if (statusCache && Date.now() - statusCache.at < STATUS_TTL_MS) return statusCache.enforced
  try {
    const res = await fetch(`${API_BASE}/turnstile-status`, { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return fallback
    const data = (await res.json()) as { enforced?: boolean }
    statusCache = { at: Date.now(), enforced: data.enforced !== false }
    return statusCache.enforced
  } catch {
    return fallback
  }
}

let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_SRC
      script.async = true
      script.onload = () => (window.turnstile ? resolve() : reject(new Error('turnstile missing')))
      script.onerror = () => reject(new Error('turnstile script failed'))
      document.head.appendChild(script)
    }).catch((err) => {
      // Чтобы «Повторить» действительно загрузило скрипт заново.
      scriptPromise = null
      document.querySelector(`script[src="${SCRIPT_SRC}"]`)?.remove()
      throw err
    })
  }
  return scriptPromise
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** gate — окно при заходе на сайт: виджет виден сразу, отменить нельзя. */
function requestToken(gate = false): Promise<string> {
  const prompt = () => i18n.t(gate ? 'captcha.gate' : 'captcha.checking')
  return new Promise<string>((resolve, reject) => {
    const overlay = el('div', styles.overlay)
    const card = el('div', styles.card)
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-modal', 'true')
    const message = el('p', styles.message, prompt())
    message.setAttribute('aria-live', 'polite')
    const widgetBox = el('div', styles.widget)
    const actions = el('div', styles.actions)
    const retry = el('button', styles.primary, i18n.t('captcha.retry'))
    retry.type = 'button'
    const cancel = el('button', styles.secondary, i18n.t('common.cancel'))
    cancel.type = 'button'
    retry.hidden = true
    actions.append(retry)
    if (!gate) actions.append(cancel)
    card.append(message, widgetBox, actions)
    overlay.append(card)
    document.body.append(overlay)

    let widgetId: string | null = null
    let timer = 0
    let showTimer = 0
    let attempt = 0
    let done = false

    const show = () => overlay.classList.add(styles.visible)
    const removeWidget = () => {
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
      widgetId = null
      widgetBox.replaceChildren()
    }
    const finish = () => {
      done = true
      window.clearTimeout(timer)
      window.clearTimeout(showTimer)
      document.removeEventListener('keydown', onKey)
      removeWidget()
      overlay.remove()
    }
    const fail = (forAttempt: number) => {
      if (done || forAttempt !== attempt) return
      window.clearTimeout(timer)
      removeWidget()
      message.textContent = i18n.t(gate ? 'captcha.gateFailed' : 'captcha.failed')
      retry.hidden = false
      show()
      retry.focus()
    }
    const abort = () => {
      finish()
      reject(new CaptchaCancelledError(i18n.t('captcha.cancelled')))
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !gate) abort()
    }

    const start = () => {
      const current = ++attempt
      retry.hidden = true
      message.textContent = prompt()
      window.clearTimeout(timer)
      timer = window.setTimeout(() => fail(current), TIMEOUT_MS)
      loadScript()
        .then(() => {
          if (done || current !== attempt || !window.turnstile) return
          const lang = i18n.resolvedLanguage ?? i18n.language
          widgetId = window.turnstile.render(widgetBox, {
            sitekey: TURNSTILE_SITE_KEY,
            appearance: gate ? 'always' : 'interaction-only',
            // Обычный виджет шириной 300px в окно на узком экране не помещается (см. captcha.module.css).
            size: window.innerWidth < 380 ? 'compact' : 'normal',
            theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
            // Казахского у Cloudflare нет — auto.
            language: lang === 'zh' ? 'zh-cn' : lang === 'kk' ? 'auto' : lang,
            callback: (token: string) => {
              if (done || current !== attempt) return
              finish()
              resolve(token)
            },
            'before-interactive-callback': () => {
              // Нужен клик пользователя: показываем окно и не торопим таймаутом.
              window.clearTimeout(timer)
              show()
            },
            'error-callback': () => {
              fail(current)
              return true
            },
            'unsupported-callback': () => fail(current),
          })
        })
        .catch(() => fail(current))
    }

    retry.addEventListener('click', start)
    cancel.addEventListener('click', abort)
    document.addEventListener('keydown', onKey)
    if (gate) show()
    else showTimer = window.setTimeout(show, SHOW_CARD_AFTER_MS)
    start()
  })
}

// Виджет один на экране: параллельные действия получают токены по очереди (токен одноразовый).
let queue: Promise<unknown> = Promise.resolve()

/** Заголовки с токеном капчи для пишущего запроса; пусто, если проверка не нужна. Бросает CaptchaCancelledError при отмене. */
export async function captchaHeaders(): Promise<Record<string, string>> {
  if (!TURNSTILE_SITE_KEY || !(await isEnforced())) return {}
  const next = queue.then(() => requestToken())
  queue = next.catch(() => undefined)
  return { 'x-turnstile-token': await next }
}

// --- окно при заходе на сайт ---------------------------------------------------

const GATE_KEY = 'mangared:human-until'
/** Сколько после пройденной проверки не спрашивать снова (в этом браузере). */
const GATE_TTL_MS = 24 * 60 * 60 * 1000
/** После стольких отказов сервера пускаем: это уже похоже на неверные ключи, а не на бота. */
const GATE_MAX_REJECTS = 3

function passedRecently(): boolean {
  try {
    return Number(localStorage.getItem(GATE_KEY)) > Date.now()
  } catch {
    return false
  }
}

/**
 * Капча при заходе на сайт. Закрывает приложение, пока проверка не пройдена.
 * Это заслон на уровне интерфейса: API чтения она не защищает. Если backend
 * недоступен или молчит (холодный Render), посетителя пускаем — из-за капчи
 * сайт не должен переставать открываться. Выключается TURNSTILE_ENFORCE=false.
 */
export async function runEntryGate(root: HTMLElement): Promise<void> {
  if (!TURNSTILE_SITE_KEY || isSearchBot(navigator.userAgent) || passedRecently()) return
  const cover = el('div', styles.cover)
  root.setAttribute('inert', '')
  document.body.append(cover)
  try {
    if (!(await isEnforced(false, 5000))) return
    for (let rejects = 0; rejects < GATE_MAX_REJECTS; rejects++) {
      const token = await requestToken(true)
      const res = await fetch(`${API_BASE}/turnstile-gate`, {
        method: 'POST',
        headers: { 'x-turnstile-token': token },
        signal: AbortSignal.timeout(8000),
      })
      if (res.status === 403) continue
      if (res.ok) {
        try {
          localStorage.setItem(GATE_KEY, String(Date.now() + GATE_TTL_MS))
        } catch {
          // приватный режим: спросим ещё раз при следующем заходе
        }
      }
      return
    }
  } catch {
    // сеть/сервер — пускаем
  } finally {
    cover.remove()
    root.removeAttribute('inert')
  }
}
