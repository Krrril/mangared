import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOriginals } from '../services/originals/useOriginals'
import OriginalCard from './OriginalCard'
import styles from './HomeSection.module.css'

/** Самые читаемые авторские работы. Показывается, когда есть что сравнивать (хотя бы две работы с просмотрами). */
export default function PopularOriginals() {
  const { t } = useTranslation()
  const mangas = useOriginals()
  if (!mangas) return null
  const ranked = [...mangas].filter((m) => m.viewsCount > 0).sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 6)
  if (ranked.length < 2) return null

  return (
    <section>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('home.popularOriginals')}</h2>
        <Link to="/originals" className={styles.seeAll}>
          {t('sections.seeAll')} <ChevronRight size={16} />
        </Link>
      </div>
      <div className={styles.grid}>
        {ranked.map((m) => (
          <OriginalCard key={m.id} manga={m} />
        ))}
      </div>
    </section>
  )
}
