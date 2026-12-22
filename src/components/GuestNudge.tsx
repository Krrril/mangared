import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { trackEvent } from '../services/analytics'
import { useAuth } from '../services/auth/AuthContext'
import styles from './GuestNudge.module.css'

const SESSION_KEY = 'mangared:guest-nudge-start'
const DISMISS_KEY = 'mangared:guest-nudge-dismissed-until'
const COOKIE_KEY = 'mangared:cookie-consent'
const DISMISS_DAYS = 7
const SHOW_AFTER_MS = 60_000

/** Страницы, где предложение не показываем: вход, служебные, чтение главы, кабинет автора. */
const HIDDEN_PREFIXES = ['/auth', '/forgot-password', '/reset-password', '/privacy', '/terms', '/admin', '/creator', '/settings', '/premium']

function isBot(): boolean {
  if (typeof navigator === 'undefined') return true
  return navigator.webdriver === true || /bot|crawl|spider|lighthouse|slurp|facebookexternalhit|telegram|whatsapp|preview/i.test(navigator.userAgent)
}

function isDismissed(): boolean {
  try {
    const until = localStorage.getItem(DISMISS_KEY)
    return until !== null && Date.now() < Number(until)
  } catch {
    return false
  }
}

function sessionStart(): number {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY)
    if (saved) return Number(saved)
    const now = Date.now()
    sessionStorage.setItem(SESSION_KEY, String(now))
    return now
  } catch {
    return Date.now()
  }
}

/**
 * Мягкое предложение гостю создать аккаунт: небольшая карточка в углу, которая
 * не закрывает контент и не блокирует чтение. Появляется после минуты на сайте
 * (время считается за всю сессию, а не за страницу), один раз: закрытие
 * запоминается на неделю. Не показывается ботам, на служебных страницах, в
 * читалке и пока не принято уведомление о cookie, чтобы карточки не наезжали.
 * Это не окно во весь экран: поисковики такое наказывают.
 */
export default function GuestNudge() {
  const { t } = useTranslation()
  const { user, loading } = useAuth()
  const location = useLocation()
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState(() => isDismissed())

  const path = location.pathname
  const blockedHere = HIDDEN_PREFIXES.some((p) => path === p || path.startsWith(p + '/')) || path.includes('/read/')

  useEffect(() => {
    if (loading || user || hidden || isBot()) return
    const left = Math.max(0, SHOW_AFTER_MS - (Date.now() - sessionStart()))
    const timer = window.setTimeout(() => setReady(true), left)
    return () => window.clearTimeout(timer)
  }, [loading, user, hidden])

  let cookieAnswered = true
  try {
    cookieAnswered = localStorage.getItem(COOKIE_KEY) !== null
  } catch {
    cookieAnswered = true
  }

  const visible = ready && !user && !hidden && !blockedHere && cookieAnswered

  useEffect(() => {
    if (visible) trackEvent('guest_nudge_shown', { path })
    // Достаточно одного события на показ, путь в зависимости не нужен.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  if (!visible) return null

  function close() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000))
    } catch {
      // без localStorage карточка просто покажется снова в следующий визит
    }
    setHidden(true)
  }

  return (
    <aside className={styles.card} role="complementary" aria-label={t('guestNudge.heading') ?? ''}>
      <button type="button" className={styles.close} aria-label={t('guestNudge.close') ?? ''} onClick={close}>
        <X size={16} />
      </button>
      <p className={styles.heading}>{t('guestNudge.heading')}</p>
      <p className={styles.text}>{t('guestNudge.text')}</p>
      <Link
        to="/auth"
        state={{ from: path }}
        className={styles.button}
        onClick={() => trackEvent('guest_nudge_click', { path })}
      >
        {t('guestNudge.button')}
      </Link>
    </aside>
  )
}
