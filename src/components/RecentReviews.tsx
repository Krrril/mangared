import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getRecentReviews, type RecentReview } from '../services/reviews/api'
import AvatarWithFrame from './AvatarWithFrame'
import PremiumName from './PremiumName'
import styles from './RecentComments.module.css'

/** «Последние отзывы»: свежие отзывы с оценкой к работам авторов (как у InkStory). Нет отзывов: блок не показывается. */
export default function RecentReviews() {
  const { t } = useTranslation()
  const [items, setItems] = useState<RecentReview[]>([])
  useEffect(() => {
    getRecentReviews().then(setItems)
  }, [])
  if (items.length === 0) return null

  return (
    <section>
      <h2 className={styles.title}>{t('home.recentReviews')}</h2>
      <div className={styles.grid}>
        {items.slice(0, 3).map((r) => (
          <Link key={r.id} to={`/originals/${r.manga.id}`} className={styles.card}>
            <div className={styles.head}>
              <AvatarWithFrame avatarUrl={r.author.avatarUrl} name={r.author.name} size={32} frame={r.author.avatarFrame} />
              <div className={styles.who}>
                <span className={styles.nameRow}>
                  <PremiumName name={r.author.name} author={r.author} className={styles.name} />
                </span>
                <span className={styles.ago}>
                  <Star size={11} fill="currentColor" /> {t('reviews.scoreOf', { score: r.score })}
                </span>
              </div>
            </div>
            <p className={styles.text}>{r.text}</p>
            <span className={styles.work}>{r.manga.title}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
