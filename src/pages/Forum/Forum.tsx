import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MessageSquare, Plus, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import SeoHead from '../../components/SeoHead'
import AvatarWithFrame from '../../components/AvatarWithFrame'
import PremiumName from '../../components/PremiumName'
import { useAuth } from '../../services/auth/AuthContext'
import { createForumTopic, getForumTopics, type ForumTopicList } from '../../services/forum/api'
import { timeAgo } from '../../utils/timeAgo'
import styles from './Forum.module.css'

/** Форум: список тем с поиском, новая тема для вошедших. Тексты выводятся как обычный текст. */
export default function Forum() {
  const { t, i18n } = useTranslation()
  const { token } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const q = params.get('q') ?? ''
  const [search, setSearch] = useState(q)
  const [data, setData] = useState<ForumTopicList | null | undefined>(undefined)
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lang = i18n.resolvedLanguage ?? i18n.language

  useEffect(() => {
    setData(undefined)
    getForumTopics(page, q).then(setData)
  }, [page, q])

  function onSearch(e: FormEvent) {
    e.preventDefault()
    const next = new URLSearchParams()
    if (search.trim()) next.set('q', search.trim())
    setParams(next)
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      const created = await createForumTopic(token, title.trim(), body.trim())
      navigate(`/forum/${created.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('forum.genericError'))
    } finally {
      setBusy(false)
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const go = (p: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(p))
    setParams(next)
  }

  return (
    <MainLayout>
      <SeoHead title={t('seo.pages.forum.title')} description={t('seo.pages.forum.description')} />
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>{t('forum.title')}</h1>
          <p className={styles.intro}>{t('forum.intro')}</p>
        </div>
        {token ? (
          <button type="button" className={styles.primary} onClick={() => setCreating((v) => !v)}>
            <Plus size={16} /> {t('forum.newTopic')}
          </button>
        ) : (
          <Link to="/auth" className={styles.primary}>
            {t('forum.loginToPost')}
          </Link>
        )}
      </div>

      {creating && token && (
        <form className={styles.form} onSubmit={onCreate}>
          <input className={styles.input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={t('forum.titlePlaceholder') ?? ''} />
          <textarea className={styles.textarea} value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} rows={6} placeholder={t('forum.bodyPlaceholder') ?? ''} />
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.primary} disabled={busy || title.trim().length < 5 || body.trim().length < 10}>
            {busy ? t('common.loading') : t('forum.publish')}
          </button>
        </form>
      )}

      <form className={styles.search} onSubmit={onSearch} role="search">
        <Search size={16} />
        <input className={styles.searchInput} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('forum.search') ?? ''} maxLength={80} />
      </form>

      {data === undefined ? (
        <p className={styles.state}>{t('common.loading')}</p>
      ) : data === null ? (
        <p className={styles.state}>{t('forum.loadError')}</p>
      ) : data.topics.length === 0 ? (
        <p className={styles.state}>{q ? t('forum.nothingFound') : t('forum.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {data.topics.map((topic) => (
            <li key={topic.id}>
              <Link to={`/forum/${topic.id}`} className={styles.row}>
                <AvatarWithFrame avatarUrl={topic.author.avatarUrl} name={topic.author.name} size={36} frame={topic.author.avatarFrame} />
                <div className={styles.rowBody}>
                  <span className={styles.rowTitle}>{topic.title}</span>
                  <span className={styles.rowPreview}>{topic.preview}</span>
                  <span className={styles.rowMeta}>
                    <PremiumName name={topic.author.name} author={topic.author} /> · {timeAgo(topic.lastPostAt, lang)}
                  </span>
                </div>
                <span className={styles.replies} title={t('forum.replies') ?? ''}>
                  <MessageSquare size={14} /> {topic.repliesCount}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <div className={styles.pager}>
          <button type="button" className={styles.pageButton} disabled={page <= 1} onClick={() => go(page - 1)}>
            {t('forum.prev')}
          </button>
          <span>
            {page} / {pages}
          </span>
          <button type="button" className={styles.pageButton} disabled={page >= pages} onClick={() => go(page + 1)}>
            {t('forum.next')}
          </button>
        </div>
      )}
    </MainLayout>
  )
}
