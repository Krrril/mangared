import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { groupAuthors, useOriginals } from '../services/originals/useOriginals'
import AuthorTile from './AuthorTile'
import HorizontalScroller from './HorizontalScroller'
import styles from './HomeSection.module.css'

const MAX_ON_HOME = 24

/** Ряд авторов, опубликовавших работы на сайте. Не показывается, пока нет ни одного. */
export default function AuthorsStrip() {
  const { t } = useTranslation()
  const mangas = useOriginals()
  if (!mangas) return null
  const authors = groupAuthors(mangas)
  if (authors.length === 0) return null

  return (
    <section>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('home.authorsTitle')}</h2>
        <Link to="/authors" className={styles.seeAll}>
          {t('home.authorsAll')} <ChevronRight size={16} />
        </Link>
      </div>
      <HorizontalScroller>
        {authors.slice(0, MAX_ON_HOME).map((item) => (
          <AuthorTile key={item.author.id} item={item} />
        ))}
      </HorizontalScroller>
    </section>
  )
}
