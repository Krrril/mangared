import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Star, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import AvatarWithFrame from './AvatarWithFrame'
import PremiumBadge from './PremiumBadge'
import { premiumNameClass, accentVars } from '../constants/premium'
import { useAuth } from '../services/auth/AuthContext'
import { deleteReview, getReviews, postReview, type ReviewList } from '../services/reviews/api'
import styles from './CommentSection.module.css'
import own from './ReviewSection.module.css'

const MIN_LENGTH = 20
const MAX_LENGTH = 3000

/** Отзывы читателей на работу автора: оценка 1..10 и текст, один отзыв на читателя (повторная отправка обновляет). Текст выводится как обычный текст. */
export default function ReviewSection({ mangaId, isOwnWork }: { mangaId: string; isOwnWork: boolean }) {
  const { t } = useTranslation()
  const { token, user } = useAuth()
  const [data, setData] = useState<ReviewList | null>(null)
  const [score, setScore] = useState(8)
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function reload() {
    getReviews(mangaId, token).then((d) => {
      setData(d)
      const mine = d.reviews.find((r) => r.mine)
      if (mine) {
        setScore(mine.score)
        setText(mine.text)
      }
    })
  }
  useEffect(reload, [mangaId, token])

  const mineReview = data?.reviews.find((r) => r.mine)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!token || text.trim().length < MIN_LENGTH) return
    setSubmitting(true)
    setError(null)
    try {
      await postReview(token, mangaId, score, text.trim())
      reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('reviews.genericError'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id: string, mine: boolean) {
    if (!token || !window.confirm(t('reviews.deleteConfirm') ?? '')) return
    await deleteReview(token, id).catch(() => {})
    if (mine) {
      setText('')
      setScore(8)
    }
    reload()
  }

  return (
    <section className={styles.wrap}>
      <h2 className={styles.heading}>
        <Star size={16} />
        {t('reviews.heading', { count: data?.count ?? 0 })}
        {data?.average != null && <span className={own.average}>{t('reviews.average', { score: data.average.toFixed(1) })}</span>}
      </h2>

      {isOwnWork ? (
        <p className={styles.hint}>{t('reviews.ownWork')}</p>
      ) : token ? (
        <form className={styles.form} onSubmit={handleSubmit}>
          <label className={own.scoreRow}>
            <span>{t('reviews.yourScore')}</span>
            <select className={own.select} value={score} onChange={(e) => setScore(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => 10 - i).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <textarea
            className={styles.textarea}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('reviews.placeholder', { min: MIN_LENGTH }) ?? ''}
            maxLength={MAX_LENGTH}
            rows={5}
          />
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.submitButton} disabled={submitting || text.trim().length < MIN_LENGTH}>
            {submitting ? t('common.loading') : mineReview ? t('reviews.update') : t('reviews.submit')}
          </button>
        </form>
      ) : (
        <p className={styles.loginHint}>
          <Link to="/auth">{t('reviews.loginToReview')}</Link>
        </p>
      )}

      {!data ? (
        <p className={styles.hint}>{t('common.loading')}</p>
      ) : data.reviews.length === 0 ? (
        <p className={styles.hint}>{t('reviews.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {data.reviews.map((r) => (
            <li key={r.id} className={styles.item}>
              <div className={styles.itemHeader}>
                <AvatarWithFrame avatarUrl={r.author.avatarUrl} name={r.author.name} size={32} frame={r.author.avatarFrame} className={styles.avatar} />
                <span className={`${styles.authorName} ${premiumNameClass(r.author.avatarFrame, r.author.accentColor)}`} style={accentVars(r.author.accentColor)}>
                  {r.author.name}
                </span>
                {r.author.isPremium && <PremiumBadge size={13} />}
                <span className={own.score}>
                  <Star size={12} fill="currentColor" /> {t('reviews.scoreOf', { score: r.score })}
                </span>
                <span className={styles.time}>{new Date(r.createdAt).toLocaleDateString()}</span>
              </div>
              <p className={styles.text}>{r.text}</p>
              {(r.mine || user?.isAdmin) && (
                <div className={styles.actions}>
                  <button type="button" className={styles.actionButton} onClick={() => handleDelete(r.id, r.mine)}>
                    <Trash2 size={13} /> {t('reviews.delete')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
