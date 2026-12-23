import { Link } from 'react-router-dom'
import { Crown, Mail, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BLOG_ENABLED } from '../config/blog'
import { CONTACTS } from '../config/contacts'
import styles from './SiteFooter.module.css'

const TYPES = ['manga', 'manhwa', 'manhua', 'comic'] as const

/** Подвал сайта: колонки со ссылками, Premium, источник каталога и контакты. */
export default function SiteFooter() {
  const { t } = useTranslation()

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brandCol}>
          <Link to="/" className={styles.brand}>
            <span className={styles.logoMark}>M</span>
            <span className={styles.logoText}>{t('app.name')}</span>
          </Link>
          <p className={styles.tagline}>{t('footer.tagline')}</p>
          <Link to="/premium" className={styles.premium}>
            <Crown size={16} />
            {t('premium.title')}
          </Link>
        </div>

        <nav className={styles.col} aria-label={t('footer.catalog') ?? ''}>
          <p className={styles.heading}>{t('footer.catalog')}</p>
          <Link to="/catalog">{t('catalog.title')}</Link>
          {TYPES.map((type) => (
            <Link key={type} to={`/catalog/${type}`}>
              {t(`creator.contentType.${type}`)}
            </Link>
          ))}
          <Link to="/categories">{t('nav.categories')}</Link>
          <Link to="/top">{t('nav.top')}</Link>
          <Link to="/updates">{t('nav.updates')}</Link>
        </nav>

        <nav className={styles.col} aria-label={t('footer.forAuthors') ?? ''}>
          <p className={styles.heading}>{t('footer.forAuthors')}</p>
          <Link to="/become-author">{t('common.becomeAuthorLink')}</Link>
          <Link to="/publish-guide">{t('common.publishGuideLink')}</Link>
          <Link to="/publishing-rules">{t('common.publishingRules')}</Link>
          <Link to="/authors">{t('nav.authors')}</Link>
          <Link to="/originals">{t('originals.catalogTitle')}</Link>
        </nav>

        <nav className={styles.col} aria-label={t('footer.about') ?? ''}>
          <p className={styles.heading}>{t('footer.about')}</p>
          {/* Блог — отдельные готовые HTML-страницы, не часть SPA: обычная ссылка, не Link. */}
          {BLOG_ENABLED && <a href="/blog">{t('common.blog')}</a>}
          <Link to="/terms">{t('common.terms')}</Link>
          <Link to="/privacy">{t('common.privacy')}</Link>
          {CONTACTS.telegram && (
            <a href={CONTACTS.telegram} target="_blank" rel="noopener noreferrer" className={styles.iconLink}>
              <Send size={15} />
              Telegram
            </a>
          )}
          <a href={`mailto:${CONTACTS.email}`} className={styles.iconLink}>
            <Mail size={15} />
            {CONTACTS.email}
          </a>
        </nav>
      </div>
      <div className={styles.bottom}>
        <p>{t('common.poweredByMangadex')}</p>
        <p>{t('footer.rights', { year: new Date().getFullYear() })}</p>
      </div>
    </footer>
  )
}
