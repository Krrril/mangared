import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOriginals } from '../services/originals/useOriginals'
import AvatarWithFrame from './AvatarWithFrame'
import styles from './AuthorsFeed.module.css'

const ROWS = 6

function timeAgo(iso: string | undefined, lang: string): string {
  if (!iso) return ''
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86400], ['hour', 3600], ['minute', 60]]
  for (const [unit, secs] of units) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit)
  }
  return rtf.format(0, 'minute')
}

/** Лента авторов: свежие публикации (кто, какая работа, сколько глав, когда). Данные те же, что у «Нового от авторов». */
export default function AuthorsFeed() {
  const { t, i18n } = useTranslation()
  const mangas = useOriginals()
  if (!mangas || mangas.length === 0) return null
  const lang = i18n.resolvedLanguage ?? i18n.language
  const rows = [...mangas].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, ROWS)

  return (
    <section>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('home.feedTitle')}</h2>
        <Link to="/originals" className={styles.seeAll}>
          {t('sections.seeAll')} <ChevronRight size={16} />
        </Link>
      </div>
      <ul className={styles.list}>
        {rows.map((m) => (
          <li key={m.id}>
            <Link to={`/originals/${m.id}`} className={styles.row}>
              <AvatarWithFrame avatarUrl={m.author.avatarUrl} name={m.author.displayName} size={40} frame={null} />
              <span className={styles.text}>
                <span className={styles.work}>{m.title}</span>
                <span className={styles.by}>{m.author.displayName}</span>
              </span>
              <span className={styles.meta}>
                <span className={styles.chapters}>{t('common.chapter', { number: m.chaptersCount })}</span>
                <span className={styles.ago}>{timeAgo(m.createdAt, lang)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
