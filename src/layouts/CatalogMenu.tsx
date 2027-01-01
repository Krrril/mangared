import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { MANGADEX_ENABLED, visibleTypes } from '../config/mangadex'
import styles from './CatalogMenu.module.css'

const TYPES = visibleTypes(['manga', 'manhwa', 'manhua', 'comic'] as const)

/** Выпадающее меню «Каталог»: типы, популярное, обновления, жанры, авторы. Закрывается по клику вне меню, Escape и при смене страницы. */
export default function CatalogMenu() {
  const { t } = useTranslation()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => setOpen(false), [location.pathname, location.search])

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

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button type="button" className={styles.trigger} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((v) => !v)}>
        {t('nav.catalog')}
        <ChevronDown size={16} className={open ? styles.chevronOpen : undefined} />
      </button>
      {open && (
        <div className={styles.menu}>
          <div className={styles.group}>
            <p className={styles.groupTitle}>{t('nav.titlesGroup')}</p>
            <Link to="/catalog">{t('catalog.title')}</Link>
            {TYPES.map((type) => (
              <Link key={type} to={`/catalog/${type}`}>
                {t(`creator.contentType.${type}`)}
              </Link>
            ))}
          </div>
          <div className={styles.group}>
            <p className={styles.groupTitle}>{t('nav.discoverGroup')}</p>
            {MANGADEX_ENABLED && <Link to="/top">{t('nav.top')}</Link>}
            <Link to="/updates">{t('nav.updates')}</Link>
            <Link to="/categories">{t('nav.categories')}</Link>
            <Link to="/originals">{t('originals.catalogTitle')}</Link>
            <Link to="/authors">{t('nav.authors')}</Link>
          </div>
        </div>
      )}
    </div>
  )
}
