import { Link, useNavigate } from 'react-router-dom'
import { Eye, Heart, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { PublicManga } from '../services/originals/types'
import { formatCount } from '../utils/formatCount'
import CoverPlaceholder from './CoverPlaceholder'
import AgeRatingBadge from './AgeRatingBadge'
import LanguageBadge from './LanguageBadge'
import { readingPath } from '../services/readingLanguage'
import styles from './OriginalCard.module.css'
import { isFresh, showLikes, showViews } from '../utils/publicStats'

/** Карточка авторского тайтла — используется в витрине на главной, в /originals и на профиле автора. */
export default function OriginalCard({ manga }: { manga: PublicManga }) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <div className={styles.card}>
      <Link to={`/originals/${manga.id}`} className={styles.coverWrap}>
        <CoverPlaceholder
          cover={{ from: '#2a2a3a', to: '#1a1a24' }}
          name={manga.title}
          imageUrl={manga.coverUrl ?? undefined}
        />
        <div className={styles.topRow}>
          <span className={styles.originalBadge}>{t('originals.badge')}</span>
          <AgeRatingBadge rating={manga.ageRating} className={styles.ageBadge} />
        </div>
        {typeof manga.rating === 'number' && (
          <span className={styles.rating} title={t('originals.votes', { count: manga.votes ?? 0 }) ?? ''}>
            <Star size={11} fill="currentColor" /> {manga.rating.toFixed(1)}
          </span>
        )}
        <LanguageBadge
          languages={manga.languages}
          primary={manga.primaryLanguage}
          onSelect={(lang) => navigate(readingPath(`/originals/${manga.id}`, lang))}
        />
      </Link>
      <Link to={`/originals/${manga.id}`} className={styles.name}>
        {manga.title}
      </Link>
      <Link to={`/author/${manga.author.username}`} className={styles.author}>
        {manga.author.displayName}
      </Link>
      <p className={styles.subtitle}>{t('common.chapter', { number: manga.chaptersCount })}</p>
      {showViews(manga.viewsCount) || showLikes(manga.favoritesCount) ? (
        <p className={styles.statsRow}>
          {showViews(manga.viewsCount) && (
            <span className={styles.statsItem} title={t('stats.views') ?? ''}>
              <Eye size={12} /> {formatCount(manga.viewsCount)}
            </span>
          )}
          {showLikes(manga.favoritesCount) && (
            <span className={styles.statsItem} title={t('stats.favorites') ?? ''}>
              <Heart size={12} /> {formatCount(manga.favoritesCount)}
            </span>
          )}
        </p>
      ) : (
        isFresh(manga.createdAt) && <p className={styles.statsRow}>{t('stats.fresh')}</p>
      )}
    </div>
  )
}
