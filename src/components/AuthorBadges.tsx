import { Award } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AUTHOR_BADGES } from '../constants/authorBadges'
import type { PublicAuthorProfile } from '../services/originals/types'
import styles from './AuthorBadges.module.css'

/** Ряд полученных бейджей автора; пустой — не рисуется. */
export default function AuthorBadges({ profile }: { profile: PublicAuthorProfile }) {
  const { t } = useTranslation()
  const earned = AUTHOR_BADGES.filter((b) => b.earned(profile))
  if (earned.length === 0) return null

  return (
    <ul className={styles.list} aria-label={t('authorBadges.title') ?? ''}>
      {earned.map((b) => (
        <li key={b.id} className={styles.badge} title={t(`authorBadges.${b.id}Hint`) ?? ''}>
          <Award size={14} />
          {t(`authorBadges.${b.id}`)}
        </li>
      ))}
    </ul>
  )
}
