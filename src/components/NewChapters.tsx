import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getChapterUpdates, type ChapterUpdate } from '../services/originals/api'
import { timeAgo } from '../utils/timeAgo'
import CoverPlaceholder from './CoverPlaceholder'
import styles from './NewChapters.module.css'

interface Props {
  limit: number
  /** Ссылка «Все» ведёт на страницу обновлений; на ней самой не нужна. */
  seeAll?: boolean
}

/** Новые главы авторов: одна строка на тайтл, даже если глав загрузили сразу много. */
export default function NewChapters({ limit, seeAll = false }: Props) {
  const { t, i18n } = useTranslation()
  const [items, setItems] = useState<ChapterUpdate[]>([])
  const lang = i18n.resolvedLanguage ?? i18n.language

  useEffect(() => {
    let alive = true
    getChapterUpdates(limit).then((list) => alive && setItems(list))
    return () => {
      alive = false
    }
  }, [limit])

  if (items.length === 0) return null

  const chapters = (u: ChapterUpdate) => {
    if (u.count === 1) return t('common.chapter', { number: u.to })
    // Диапазон только для глав подряд, иначе «1-9» обещало бы девять глав.
    return u.to - u.from === u.count - 1 ? t('newChapters.range', { from: u.from, to: u.to }) : t('newChapters.several', { count: u.count })
  }

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('newChapters.title')}</h2>
        {seeAll && (
          <Link to="/updates" className={styles.seeAll}>
            {t('sections.seeAll')} <ChevronRight size={16} />
          </Link>
        )}
      </div>
      <ul className={styles.list}>
        {items.map((u) => (
          <li key={u.mangaId}>
            <Link to={`/originals/${u.mangaId}`} className={styles.row}>
              <span className={styles.cover}>
                <CoverPlaceholder cover={{ from: '#2a2a3a', to: '#1a1a24' }} name={u.title} imageUrl={u.coverUrl ?? undefined} />
              </span>
              <span className={styles.text}>
                <span className={styles.work}>{u.title}</span>
                <span className={styles.by}>{u.author.displayName}</span>
                <span className={styles.bottom}>
                  <span className={styles.chapters}>
                    {chapters(u)}
                    {u.paid > 0 && <Lock size={12} aria-label={t('newChapters.paid')} />}
                  </span>
                  <span className={styles.ago}>{timeAgo(u.latestAt, lang)}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
