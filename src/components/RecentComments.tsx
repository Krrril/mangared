import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getRecentComments, type RecentComment } from '../services/comments/api'
import AvatarWithFrame from './AvatarWithFrame'
import PremiumName from './PremiumName'
import styles from './RecentComments.module.css'

function timeAgo(iso: string, lang: string): string {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['day', 86400], ['hour', 3600], ['minute', 60]]
  for (const [unit, secs] of units) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit)
  }
  return rtf.format(0, 'minute')
}

/** «Что говорят читатели»: свежие комментарии к работам наших авторов (как «Последние отзывы» у InkStory). Нет комментариев: блок не показывается. */
export default function RecentComments() {
  const { t, i18n } = useTranslation()
  const [items, setItems] = useState<RecentComment[]>([])
  useEffect(() => {
    getRecentComments().then(setItems)
  }, [])
  if (items.length === 0) return null
  const lang = i18n.resolvedLanguage ?? i18n.language

  return (
    <section>
      <h2 className={styles.title}>{t('home.recentComments')}</h2>
      <div className={styles.grid}>
        {items.slice(0, 6).map((c) => (
          <Link key={c.id} to={`/originals/${c.manga.id}`} className={styles.card}>
            <div className={styles.head}>
              <AvatarWithFrame avatarUrl={c.author.avatarUrl} name={c.author.name} size={32} frame={c.author.avatarFrame} />
              <div className={styles.who}>
                <span className={styles.nameRow}>
                  <PremiumName name={c.author.name} author={c.author} className={styles.name} />
                </span>
                <span className={styles.ago}>{timeAgo(c.createdAt, lang)}</span>
              </div>
            </div>
            <p className={styles.text}>{c.text}</p>
            <span className={styles.work}>{c.manga.title}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
