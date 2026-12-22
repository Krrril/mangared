import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import AvatarWithFrame from './AvatarWithFrame'
import type { AuthorWithWorks } from '../services/originals/useOriginals'
import styles from './AuthorTile.module.css'

/** Аватар автора с ником и числом работ: ссылка на его профиль. */
export default function AuthorTile({ item }: { item: AuthorWithWorks }) {
  const { t } = useTranslation()
  const { author, worksCount } = item
  return (
    <Link to={`/author/${author.username}`} className={styles.tile}>
      <AvatarWithFrame avatarUrl={author.avatarUrl} name={author.displayName} size={64} frame={author.isPremium ? author.avatarFrame : null} />
      <span className={styles.name}>{author.displayName}</span>
      <span className={styles.meta}>{t('home.worksCount', { count: worksCount })}</span>
    </Link>
  )
}
