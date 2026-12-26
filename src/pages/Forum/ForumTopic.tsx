import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Flag, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import SeoHead from '../../components/SeoHead'
import { SeoNoIndex } from '../../components/SeoNoIndex'
import AvatarWithFrame from '../../components/AvatarWithFrame'
import PremiumBadge from '../../components/PremiumBadge'
import { premiumNameClass, accentVars } from '../../constants/premium'
import { useAuth } from '../../services/auth/AuthContext'
import { createForumPost, deleteForumPost, deleteForumTopic, getForumTopic, reportForumPost, reportForumTopic, type ForumTopicFull } from '../../services/forum/api'
import type { CommentAuthor } from '../../services/comments/api'
import { timeAgo } from '../../utils/timeAgo'
import styles from './Forum.module.css'

function Who({ author, when, lang }: { author: CommentAuthor; when: string; lang: string }) {
  return (
    <div className={styles.who}>
      <AvatarWithFrame avatarUrl={author.avatarUrl} name={author.name} size={36} frame={author.avatarFrame} />
      <span className={`${styles.whoName} ${premiumNameClass(author.avatarFrame, author.accentColor)}`} style={accentVars(author.accentColor)}>
        {author.name}
      </span>
      {author.isPremium && <PremiumBadge size={13} />}
      <span className={styles.rowMeta}>{timeAgo(when, lang)}</span>
    </div>
  )
}

/** Одна тема форума: текст, ответы по порядку, форма ответа для вошедших. */
export default function ForumTopic() {
  const { topicId = '' } = useParams()
  const { t, i18n } = useTranslation()
  const { token, user } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState<ForumTopicFull | null | undefined>(undefined)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [reported, setReported] = useState<Set<string>>(new Set())
  const lang = i18n.resolvedLanguage ?? i18n.language

  const load = () => getForumTopic(topicId, token).then(setData)
  useEffect(() => {
    setData(undefined)
    load()
  }, [topicId, token])

  async function onReply(e: FormEvent) {
    e.preventDefault()
    if (!token || !text.trim()) return
    setBusy(true)
    setError(null)
    try {
      await createForumPost(token, topicId, text.trim())
      setText('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('forum.genericError'))
    } finally {
      setBusy(false)
    }
  }

  async function removePost(id: string) {
    if (!token || !window.confirm(t('forum.deleteConfirm') ?? '')) return
    await deleteForumPost(token, id).catch(() => {})
    load()
  }

  async function removeTopic() {
    if (!token || !window.confirm(t('forum.deleteTopicConfirm') ?? '')) return
    await deleteForumTopic(token, topicId).catch(() => {})
    navigate('/forum')
  }

  async function report(key: string, send: () => Promise<unknown>) {
    if (!token) return
    await send().catch(() => {})
    setReported((prev) => new Set(prev).add(key))
  }

  const reportButton = (key: string, send: () => Promise<unknown>) => (
    <button type="button" className={styles.linkButton} disabled={reported.has(key)} onClick={() => report(key, send)}>
      <Flag size={13} /> {reported.has(key) ? t('forum.reported') : t('forum.report')}
    </button>
  )

  const title = data ? data.topic.title : t('forum.title')
  return (
    <MainLayout>
      {/* Темы пишут посторонние люди: пока нет модерации, в поиск их не отдаём (список /forum индексируется). */}
      <SeoNoIndex />
      <SeoHead singleLanguage title={`${title} | ${t('forum.title')} MangaGreen`} description={data ? data.topic.body.slice(0, 150) : t('seo.pages.forum.description')} />
      <Link to="/forum" className={styles.back}>
        <ArrowLeft size={16} /> {t('forum.backToList')}
      </Link>
      {data === undefined ? (
        <p className={styles.state}>{t('common.loading')}</p>
      ) : data === null ? (
        <p className={styles.state}>{t('forum.topicNotFound')}</p>
      ) : (
        <>
          <article className={styles.card}>
            <h1 className={styles.title}>{data.topic.title}</h1>
            <Who author={data.topic.author} when={data.topic.createdAt} lang={lang} />
            <p className={styles.body}>{data.topic.body}</p>
            {token && !data.topic.mine && reportButton('t', () => reportForumTopic(token, topicId))}
            {(data.topic.mine || user?.isAdmin) && (
              <button type="button" className={styles.linkButton} onClick={removeTopic}>
                <Trash2 size={13} /> {t('forum.deleteTopic')}
              </button>
            )}
          </article>

          <h2 className={styles.sub}>{t('forum.repliesHeading', { count: data.posts.length })}</h2>
          <ul className={styles.posts}>
            {data.posts.map((p) => (
              <li key={p.id} className={styles.card}>
                <Who author={p.author} when={p.createdAt} lang={lang} />
                <p className={styles.body}>{p.text}</p>
                {token && !p.mine && reportButton(p.id, () => reportForumPost(token, p.id))}
                {(p.mine || user?.isAdmin) && (
                  <button type="button" className={styles.linkButton} onClick={() => removePost(p.id)}>
                    <Trash2 size={13} /> {t('forum.delete')}
                  </button>
                )}
              </li>
            ))}
          </ul>

          {token ? (
            <form className={styles.form} onSubmit={onReply}>
              <textarea className={styles.textarea} value={text} onChange={(e) => setText(e.target.value)} maxLength={3000} rows={4} placeholder={t('forum.replyPlaceholder') ?? ''} />
              {error && <p className={styles.error}>{error}</p>}
              <button type="submit" className={styles.primary} disabled={busy || !text.trim()}>
                {busy ? t('common.loading') : t('forum.reply')}
              </button>
            </form>
          ) : (
            <p className={styles.state}>
              <Link to="/auth">{t('forum.loginToPost')}</Link>
            </p>
          )}
        </>
      )}
    </MainLayout>
  )
}
