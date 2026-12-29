import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { Bug, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../services/auth/AuthContext'
import { sendBugReport } from '../services/bugReports/api'
import { isNewYearSeason } from '../utils/season'
import styles from './BugReportBar.module.css'

const MIN = 10
const MAX = 2000

type Status = 'idle' | 'sending' | 'sent' | 'short' | 'limit' | 'failed'

/** Постоянная плашка под шапкой и форма сообщения о неисправности. */
export default function BugReportBar() {
  const { t } = useTranslation()
  const { token } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  // Черновик живёт здесь, чтобы не пропасть, если форму закрыли.
  const [text, setText] = useState('')
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<Status>('idle')

  const dialogRef = useRef<HTMLDialogElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // showModal сам держит фокус внутри окна и закрывает его по Escape.
  useEffect(() => {
    if (!open) return
    dialogRef.current?.showModal()
    textRef.current?.focus()
  }, [open])

  function show() {
    if (status !== 'sending') setStatus('idle')
    setOpen(true)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (text.trim().length < MIN) return setStatus('short')
    setStatus('sending')
    const code = await sendBugReport({ text: text.trim(), contact: contact.trim(), page: pathname.slice(0, 300), website }, token)
    if (code === 201) {
      setText('')
      setStatus('sent')
    } else setStatus(code === 429 ? 'limit' : 'failed')
  }

  const problem = status === 'short' ? t('bugReport.tooShort', { min: MIN }) : status === 'limit' ? t('bugReport.rateLimited') : status === 'failed' ? t('bugReport.failed') : null

  return (
    <>
      <div className={isNewYearSeason() ? `${styles.bar} ${styles.underGarland}` : styles.bar}>
        <Bug size={16} aria-hidden="true" />
        <span>{t('bugReport.bar')}</span>
        <button type="button" className={styles.barButton} onClick={show}>
          {t('bugReport.write')}
        </button>
      </div>

      {open && (
        <dialog ref={dialogRef} className={styles.panel} aria-labelledby="bug-report-title" onClose={() => setOpen(false)}>
          <div className={styles.header}>
            <h2 id="bug-report-title" className={styles.title}>
              {t('bugReport.title')}
            </h2>
            <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label={t('a11y.close') ?? ''}>
              <X size={18} />
            </button>
          </div>

          {status === 'sent' ? (
            <p className={styles.done} role="status">
              {t('bugReport.sent')}
            </p>
          ) : (
            <form className={styles.form} onSubmit={submit}>
              <label className={styles.label} htmlFor="bug-report-text">
                {t('bugReport.textLabel')}
              </label>
              <textarea
                ref={textRef}
                id="bug-report-text"
                className={styles.input}
                rows={5}
                maxLength={MAX}
                value={text}
                placeholder={t('bugReport.textPlaceholder') ?? ''}
                onChange={(e) => {
                  setText(e.target.value)
                  if (status !== 'sending') setStatus('idle')
                }}
              />
              <label className={styles.label} htmlFor="bug-report-contact">
                {t('bugReport.contactLabel')}
              </label>
              <input
                id="bug-report-contact"
                className={styles.input}
                maxLength={100}
                value={contact}
                placeholder={t('bugReport.contactPlaceholder') ?? ''}
                onChange={(e) => setContact(e.target.value)}
              />
              <input className={styles.trap} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} />
              {problem && (
                <p className={styles.problem} role="alert">
                  {problem}
                </p>
              )}
              <button type="submit" className={styles.submit} disabled={status === 'sending'}>
                {status === 'sending' ? t('bugReport.sending') : t('bugReport.send')}
              </button>
            </form>
          )}
        </dialog>
      )}
    </>
  )
}
