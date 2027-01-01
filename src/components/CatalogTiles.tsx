import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { visibleTypes } from '../config/mangadex'
import styles from './CatalogTiles.module.css'

const TYPES = visibleTypes(['manga', 'manhwa', 'manhua', 'comic'] as const)

/** Входы в каталог по типам: ссылки на /catalog/<тип> (страницы с отдельными title и описанием для поиска). */
export default function CatalogTiles() {
  const { t } = useTranslation()
  return (
    <section>
      <h2 className={styles.title}>{t('home.browseTitle')}</h2>
      <div className={styles.row}>
        {TYPES.map((type) => (
          <Link key={type} to={`/catalog/${type}`} className={styles.tile}>
            <span className={styles.name}>{t(`creator.contentType.${type}`)}</span>
            <span className={styles.hint}>{t(`home.browse.${type}`)}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
