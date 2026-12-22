import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ThumbsUp, ThumbsDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../services/auth/AuthContext'
import { getReactions, setReaction } from '../services/reactions/api'
import type { ReactionSummary } from '../services/reactions/api'
import { useOriginals } from '../services/originals/useOriginals'
import type { PublicManga } from '../services/originals/types'
import styles from './TitleAside.module.css'

/** Правая колонка страницы работы: оценка (доля лайков по 10-балльной шкале) и «Похожее». */
export default function TitleAside({ manga }: { manga: Pick<PublicManga, 'id' | 'genres' | 'author'> }) {
  const { t } = useTranslation()
  const { token } = useAuth()
  const all = useOriginals()
  const [summary, setSummary] = useState<ReactionSummary>({ likes: 0, dislikes: 0, myReaction: null })
  const [pending, setPending] = useState(false)

  useEffect(() => {
    getReactions(manga.id, undefined, token).then(setSummary)
  }, [manga.id, token])

  async function vote(type: 'like' | 'dislike') {
    if (!token || pending) return
    setPending(true)
    try {
      setSummary(await setReaction(token, manga.id, type))
    } finally {
      setPending(false)
    }
  }

  const votes = summary.likes + summary.dislikes
  const score = votes > 0 ? ((summary.likes / votes) * 10).toFixed(1) : null
  const scoreClass = score === null ? '' : Number(score) >= 7 ? styles.good : Number(score) >= 5 ? styles.mid : styles.low

  // Похожее: та же автор или общий жанр; сначала те, где совпадений больше.
  const similar = (all ?? [])
    .filter((m) => m.id !== manga.id)
    .map((m) => ({ m, match: (m.author.id === manga.author.id ? 2 : 0) + m.genres.filter((g) => manga.genres.includes(g)).length }))
    .filter((x) => x.match > 0)
    .sort((a, b) => b.match - a.match || b.m.viewsCount - a.m.viewsCount)
    .slice(0, 5)
    .map((x) => x.m)

  return (
    <aside className={styles.aside}>
      <div className={styles.rating}>
        <span className={`${styles.score} ${scoreClass}`}>{score ?? '-'}</span>
        <span className={styles.votes}>{votes > 0 ? t('originals.votes', { count: votes }) : t('originals.noVotes')}</span>
        <div className={styles.vote}>
          <span className={styles.rate}>{t('originals.rate')}</span>
          <button
            type="button"
            className={`${styles.voteButton} ${summary.myReaction === 'like' ? styles.activeLike : ''}`}
            onClick={() => vote('like')}
            disabled={!token || pending}
            aria-pressed={summary.myReaction === 'like'}
            aria-label={t('a11y.like') ?? 'like'}
            title={token ? undefined : (t('reactions.loginRequired') ?? '')}
          >
            <ThumbsUp size={16} fill={summary.myReaction === 'like' ? 'currentColor' : 'none'} /> {summary.likes}
          </button>
          <button
            type="button"
            className={`${styles.voteButton} ${summary.myReaction === 'dislike' ? styles.activeDislike : ''}`}
            onClick={() => vote('dislike')}
            disabled={!token || pending}
            aria-pressed={summary.myReaction === 'dislike'}
            aria-label={t('a11y.dislike') ?? 'dislike'}
            title={token ? undefined : (t('reactions.loginRequired') ?? '')}
          >
            <ThumbsDown size={16} fill={summary.myReaction === 'dislike' ? 'currentColor' : 'none'} /> {summary.dislikes}
          </button>
        </div>
      </div>

      {similar.length > 0 && (
        <div className={styles.similar}>
          <h2 className={styles.similarTitle}>{t('originals.similar')}</h2>
          <ul className={styles.list}>
            {similar.map((m) => (
              <li key={m.id}>
                <Link to={`/originals/${m.id}`} className={styles.item}>
                  {m.coverUrl ? <img src={m.coverUrl} alt="" className={styles.thumb} referrerPolicy="no-referrer" loading="lazy" /> : <span className={styles.thumb} />}
                  <span className={styles.itemText}>
                    <span className={styles.itemTitle}>{m.title}</span>
                    <span className={styles.itemBy}>{m.author.displayName}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  )
}
