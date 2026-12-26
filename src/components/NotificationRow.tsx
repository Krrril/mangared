import { Link } from 'react-router-dom'
import { UserPlus, Heart, MessageCircle, MessagesSquare, Images, BookOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { NotificationEntry } from '../services/notifications/api'
import styles from './NotificationRow.module.css'

function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 60) return `${minutes}m`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}

const CARD_TEXT = {
  card_approved: 'notifications.cardApproved',
  card_rejected: 'notifications.cardRejected',
  card_sold: 'notifications.cardSold',
  card_refunded: 'notifications.cardRefunded',
  card_pending: 'notifications.cardPending',
} as const

interface Props {
  entry: NotificationEntry
  /** Клик по конкретной строке — помечает именно её прочитанной (см. задачу про счётчик непрочитанных), не весь список. */
  onRead: (id: string) => void
}

export default function NotificationRow({ entry, onRead }: Props) {
  const { t } = useTranslation()
  const actorName = entry.actor?.name ?? t('notifications.someone')

  const cardKey = entry.type.startsWith('card_') ? CARD_TEXT[entry.type as keyof typeof CARD_TEXT] : null
  const icon = cardKey ? (
      <Images size={16} />
    ) : entry.type === 'new_chapter' ? (
      <BookOpen size={16} />
    ) : entry.type === 'follow' ? (
      <UserPlus size={16} />
    ) : entry.type === 'forum_reply' ? (
      <MessagesSquare size={16} />
    ) : entry.type === 'comment' ? (
      <MessageCircle size={16} />
    ) : (
      <Heart size={16} fill="currentColor" />
    )
  const text = cardKey
    ? t(cardKey, { name: actorName, title: entry.card?.title ?? '' })
    : entry.type === 'new_chapter'
      ? t('notifications.newChapter', { name: actorName, title: entry.manga?.title ?? '' })
    : entry.type === 'follow'
      ? t('notifications.newFollower', { name: actorName })
      : entry.type === 'forum_reply'
        ? t('notifications.newForumReply', { name: actorName, title: entry.topic?.title ?? t('notifications.yourTopic') })
        : entry.type === 'comment'
        ? t('notifications.newComment', { name: actorName, title: entry.manga?.title ?? t('notifications.yourWork') })
        : t('notifications.newLike', { name: actorName, title: entry.manga?.title ?? t('notifications.yourWork') })

  const href = cardKey
    ? entry.type === 'card_refunded' || entry.type === 'card_pending'
      ? '/wallet'
      : entry.card
        ? `/author/${entry.card.username}`
        : null
    : entry.type === 'forum_reply'
      ? entry.topic
        ? `/forum/${entry.topic.id}`
        : null
      : entry.type === 'follow' && entry.actor?.username
      ? `/author/${entry.actor.username}`
      : entry.manga && entry.type === 'comment' && entry.chapterId
        ? `/originals/${entry.manga.id}/read/${entry.chapterId}`
        : entry.manga
          ? `/originals/${entry.manga.id}`
          : null

  function handleClick() {
    if (!entry.read) onRead(entry.id)
  }

  const content = (
    <>
      <span
        className={`${styles.icon} ${cardKey || entry.type === 'follow' || entry.type === 'new_chapter' ? styles.iconFollow : entry.type === 'comment' || entry.type === 'forum_reply' ? styles.iconComment : styles.iconLike}`}
      >
        {icon}
      </span>
      <span className={styles.text}>{text}</span>
      <span className={styles.time}>{timeAgo(entry.createdAt)}</span>
      {!entry.read && <span className={styles.unreadDot} />}
    </>
  )

  return href ? (
    <Link to={href} className={styles.row} onClick={handleClick}>
      {content}
    </Link>
  ) : (
    <button type="button" className={styles.row} onClick={handleClick}>
      {content}
    </button>
  )
}
