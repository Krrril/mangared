import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BLOG_ENABLED } from '../config/blog'
import { MANGADEX_ENABLED, visibleTypes } from '../config/mangadex'
import styles from './MobileMenu.module.css'

const TYPES = visibleTypes(['manga', 'manhwa', 'manhua', 'comic'] as const)

/**
 * Меню для узких экранов (до 900px), где верхняя навигация скрыта.
 * Показывает те же разделы, что «Каталог» и верхние ссылки на десктопе,
 * в том числе «Категории», которые иначе пришлось бы искать вслепую.
 */
export default function MobileMenu() {
  const { t } = useTranslation()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => setOpen(false), [location.pathname, location.search])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open])

  return (
    <>
      <button type="button" className={styles.burger} aria-label={t('a11y.menu') ?? ''} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>
      {open && (
        <>
          <div className={styles.backdrop} onClick={() => setOpen(false)} />
          <nav className={styles.panel} aria-label={t('a11y.mainNav') ?? ''}>
            <p className={styles.title}>{t('nav.titlesGroup')}</p>
            <Link to="/catalog">{t('catalog.title')}</Link>
            {TYPES.map((type) => (
              <Link key={type} to={`/catalog/${type}`}>
                {t(`creator.contentType.${type}`)}
              </Link>
            ))}
            <p className={styles.title}>{t('nav.discoverGroup')}</p>
            <Link to="/categories">{t('nav.categories')}</Link>
            {MANGADEX_ENABLED && <Link to="/top">{t('nav.top')}</Link>}
            <Link to="/updates">{t('nav.updates')}</Link>
            <Link to="/originals">{t('originals.catalogTitle')}</Link>
            <Link to="/authors">{t('nav.authors')}</Link>
            <Link to="/forum">{t('nav.forum')}</Link>
            {BLOG_ENABLED && <a href="/blog">{t('common.blog')}</a>}
          </nav>
        </>
      )}
    </>
  )
}
