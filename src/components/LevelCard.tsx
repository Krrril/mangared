import { useEffect, useState } from 'react'
import { Award, BookOpen, MessageCircle, Heart, ThumbsUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../services/auth/AuthContext'
import { getLevel } from '../services/profile/api'
import type { LevelPayload } from '../services/profile/api'
import styles from './LevelCard.module.css'

/** Уровень читателя, шкала до следующего и ачивки. Данные считает сервер из существующих таблиц. */
export default function LevelCard() {
  const { t } = useTranslation()
  const { token } = useAuth()
  const [data, setData] = useState<LevelPayload | null>(null)

  useEffect(() => {
    if (!token) return
    let cancelled = false
    getLevel(token)
      .then((d) => !cancelled && setData(d))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [token])

  if (!data) return null
  const span = Math.max(1, data.nextLevelXp - data.levelStartXp)
  const pct = Math.min(100, Math.round(((data.xp - data.levelStartXp) / span) * 100))

  return (
    <section className={styles.card} aria-label={t('level.title') ?? ''}>
      <div className={styles.top}>
        <div className={styles.badge}>{data.level}</div>
        <div className={styles.topText}>
          <h2 className={styles.title}>{t('level.levelN', { level: data.level })}</h2>
          <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className={styles.fill} style={{ width: `${pct}%` }} />
          </div>
          <span className={styles.xp}>{t('level.xp', { current: data.xp, next: data.nextLevelXp })}</span>
        </div>
      </div>

      <ul className={styles.stats}>
        <li><BookOpen size={15} /> {data.stats.titlesRead} <span>{t('level.read')}</span></li>
        <li><MessageCircle size={15} /> {data.stats.comments} <span>{t('level.comments')}</span></li>
        <li><Heart size={15} /> {data.stats.favorites} <span>{t('level.favorites')}</span></li>
        <li><ThumbsUp size={15} /> {data.stats.reactions} <span>{t('level.reactions')}</span></li>
      </ul>

      <h3 className={styles.achTitle}>{t('level.achievements')}</h3>
      <ul className={styles.achList}>
        {data.achievements.map((a) => (
          <li key={a.id} className={`${styles.ach} ${a.unlocked ? styles.unlocked : ''}`}>
            <Award size={20} />
            <span className={styles.achName}>{t(`level.ach.${a.id}`)}</span>
            <span className={styles.achProgress}>
              {a.progress}/{a.target}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
