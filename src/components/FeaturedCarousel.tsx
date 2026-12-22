import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOriginals } from '../services/originals/useOriginals'
import { CURATED_GENRES } from '../constants/genres'
import styles from './FeaturedCarousel.module.css'

function genreLabel(slug: string, t: (key: string) => string): string {
  const genre = CURATED_GENRES.find((g) => g.slug === slug)
  return genre ? t(`genres.${genre.id}`) : slug
}

const SLIDES = 5
const INTERVAL_MS = 6000

/**
 * Крупная вращающаяся витрина работ наших авторов (на главной сверху):
 * самые читаемые, а если просмотров ещё нет — самые новые. Листается сама
 * раз в 6 секунд, останавливается при наведении и если у системы включено
 * «уменьшение движения»; есть кнопки и точки.
 */
export default function FeaturedCarousel() {
  const { t } = useTranslation()
  const mangas = useOriginals()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const slides = mangas
    ? [...mangas]
        .sort((a, b) => b.viewsCount - a.viewsCount || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
        .slice(0, SLIDES)
    : []

  useEffect(() => {
    if (paused || slides.length < 2) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => setIndex((i) => (i + 1) % slides.length), INTERVAL_MS)
    return () => clearInterval(id)
  }, [paused, slides.length])

  if (slides.length === 0) return null
  const current = slides[index % slides.length]
  const go = (delta: number) => setIndex((i) => (i + delta + slides.length) % slides.length)

  return (
    <section
      className={styles.hero}
      aria-roledescription="carousel"
      aria-label={t('home.featuredLabel') ?? ''}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {current.coverUrl && <div key={`bg-${current.id}`} className={styles.backdrop} style={{ backgroundImage: `url(${current.coverUrl})` }} />}
      <div key={current.id} className={styles.slide}>
        {current.coverUrl && (
          <Link to={`/originals/${current.id}`} className={styles.coverLink} tabIndex={-1} aria-hidden="true">
            <img src={current.coverUrl} alt="" className={styles.cover} referrerPolicy="no-referrer" />
          </Link>
        )}
        <div className={styles.info}>
          <span className={styles.label}>{t('home.featuredLabel')}</span>
          <h2 className={styles.title}>{current.title}</h2>
          <Link to={`/author/${current.author.username}`} className={styles.author}>
            {current.author.displayName}
          </Link>
          <div className={styles.tags}>
            {current.genres.slice(0, 3).map((g) => (
              <span key={g} className={styles.tag}>
                {genreLabel(g, t)}
              </span>
            ))}
          </div>
          <p className={styles.description}>{current.description}</p>
          <Link to={`/originals/${current.id}`} className={styles.readButton}>
            {t('common.read')}
          </Link>
        </div>
      </div>

      {slides.length > 1 && (
        <>
          <button type="button" className={`${styles.arrow} ${styles.prev}`} onClick={() => go(-1)} aria-label={t('home.prev') ?? ''}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" className={`${styles.arrow} ${styles.next}`} onClick={() => go(1)} aria-label={t('home.next') ?? ''}>
            <ChevronRight size={20} />
          </button>
          <div className={styles.dots}>
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.dot} ${i === index % slides.length ? styles.dotActive : ''}`}
                onClick={() => setIndex(i)}
                aria-label={`${i + 1} / ${slides.length}`}
                aria-current={i === index % slides.length}
              />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
