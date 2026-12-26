import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SquarePen, ChevronDown, FilePlus2, BookPlus, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../services/auth/AuthContext'
import { usePublishCta } from '../hooks/usePublishCta'
import styles from './PublishMenu.module.css'

/**
 * Кнопка «Опубликовать» в шапке. Гость: как раньше, ведёт на вход. Вошедший:
 * меню «Добавить контент» (новая работа, новая глава, профиль автора).
 */
export default function PublishMenu() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const goToPublish = usePublishCta()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => setOpen(false), [location.pathname])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) {
    return (
      <button type="button" className={styles.button} aria-label={t('publish.topbarCta') ?? ''} onClick={goToPublish}>
        <SquarePen size={16} />
        <span className={styles.label}>{t('publish.topbarCta')}</span>
      </button>
    )
  }

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button type="button" className={styles.button} aria-label={t('publish.topbarCta') ?? ''} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)}>
        <SquarePen size={16} />
        <span className={styles.label}>{t('publish.topbarCta')}</span>
        <ChevronDown size={14} className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} />
      </button>
      {open && (
        <div className={styles.menu}>
          <p className={styles.title}>{t('publishMenu.title')}</p>
          <Link to="/creator/new" className={styles.item}>
            <FilePlus2 size={18} />
            <span>
              <strong>{t('publishMenu.newWork')}</strong>
              <small>{t('publishMenu.newWorkHint')}</small>
            </span>
          </Link>
          <Link to="/creator" className={styles.item}>
            <BookPlus size={18} />
            <span>
              <strong>{t('publishMenu.newChapter')}</strong>
              <small>{t('publishMenu.newChapterHint')}</small>
            </span>
          </Link>
          {user.authorUsername && (
            <Link to={`/author/${user.authorUsername}`} className={styles.item}>
              <User size={18} />
              <span>
                <strong>{t('publishMenu.profile')}</strong>
                <small>{t('publishMenu.profileHint')}</small>
              </span>
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
