import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, MessageSquare } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getRecentForumTopics, type ForumTopicCard } from '../services/forum/api'
import { timeAgo } from '../utils/timeAgo'
import PremiumName from './PremiumName'
import styles from './ForumRecent.module.css'

/** «Последние темы форума» на главной (как у InkStory). Нет тем: блок не показывается. */
export default function ForumRecent() {
  const { t, i18n } = useTranslation()
  const [items, setItems] = useState<ForumTopicCard[]>([])
  useEffect(() => {
    getRecentForumTopics().then(setItems)
  }, [])
  if (items.length === 0) return null
  const lang = i18n.resolvedLanguage ?? i18n.language

  return (
    <section>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('home.forumTitle')}</h2>
        <Link to="/forum" className={styles.seeAll}>
          {t('forum.allTopics')} <ChevronRight size={16} />
        </Link>
      </div>
      <ul className={styles.list}>
        {items.map((topic) => (
          <li key={topic.id}>
            <Link to={`/forum/${topic.id}`} className={styles.row}>
              <span className={styles.rowTitle}>{topic.title}</span>
              <span className={styles.meta}>
                <PremiumName name={topic.author.name} author={topic.author} /> · {timeAgo(topic.lastPostAt, lang)}
              </span>
              <span className={styles.replies}>
                <MessageSquare size={13} /> {topic.repliesCount}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
