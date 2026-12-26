import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import HorizontalScroller from './HorizontalScroller'
import styles from './ContentRail.module.css'

interface Props {
  title: string
  /** Куда ведёт «Смотреть все»; без него ссылки нет. */
  seeAllTo?: string
  /** Ширина карточки в ленте, px (по умолчанию 170). */
  itemWidth?: number
  children: React.ReactNode
}

/**
 * Лента-блок «заголовок + все карточки в один ряд, листается зажатой мышкой,
 * стрелками или свайпом». Общий каркас для главной: работы авторов сейчас,
 * манхва и другие подборки потом — достаточно передать свои карточки.
 */
export default function ContentRail({ title, seeAllTo, itemWidth = 170, children }: Props) {
  const { t } = useTranslation()
  return (
    <section className={styles.rail}>
      <div className={styles.header}>
        <h2 className={styles.title}>{title}</h2>
        {seeAllTo && (
          <Link to={seeAllTo} className={styles.seeAll}>
            {t('sections.seeAll')} <ChevronRight size={16} />
          </Link>
        )}
      </div>
      <HorizontalScroller itemWidth={itemWidth}>{children}</HorizontalScroller>
    </section>
  )
}
