import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, MessageSquare, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../services/auth/AuthContext'
import { deleteForumReportTarget, fetchForumReports, resolveForumReport, type ForumReportItem } from '../../services/admin/api'
import styles from './Admin.module.css'

/** Очередь жалоб на темы и ответы форума (вкладка Модерация). Логика та же, что у жалоб на комментарии. */
export default function ForumReportsAdmin() {
  const { t } = useTranslation()
  const { token } = useAuth()
  const [items, setItems] = useState<ForumReportItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [acting, setActing] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    fetchForumReports(token)
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : t('common.loadFailed')))
  }, [token, t])

  const keyOf = (r: ForumReportItem) => `${r.kind}:${r.targetId}`

  async function act(r: ForumReportItem, kind: 'resolve' | 'delete') {
    if (!token) return
    if (kind === 'delete' && !window.confirm(t('admin.deleteForumConfirm') ?? '')) return
    setActing(keyOf(r))
    try {
      if (kind === 'resolve') await resolveForumReport(token, r.kind, r.targetId)
      else await deleteForumReportTarget(token, r.kind, r.targetId)
      setItems((prev) => prev?.filter((x) => keyOf(x) !== keyOf(r)) ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('admin.errResolve'))
    } finally {
      setActing(null)
    }
  }

  if (error) return <div className={styles.state}>{error}</div>
  if (!items) return <div className={styles.state}>{t('common.loading')}</div>
  if (items.length === 0)
    return (
      <div className={styles.state}>
        <MessageSquare size={18} />
        <p>{t('admin.noForumReports')}</p>
      </div>
    )

  return (
    <div className={styles.moderationGrid}>
      {items.map((r) => (
        <div key={keyOf(r)} className={styles.moderationCard}>
          <div className={styles.moderationInfo}>
            <Link to={`/forum/${r.topicId}`} className={styles.moderationTitle}>
              {r.kind === 'topic' ? t('admin.forumKindTopic') : t('admin.forumKindPost')}
            </Link>
            <p className={styles.moderationMeta}>
              {t('admin.reportMeta', { author: r.author, count: r.reportCount, date: new Date(r.firstReportedAt).toLocaleDateString() })}
            </p>
            <p className={styles.moderationDescription} style={{ whiteSpace: 'pre-wrap' }}>
              {r.text}
            </p>
            <div className={styles.moderationActions}>
              <button type="button" className={styles.approveButton} disabled={acting === keyOf(r)} onClick={() => act(r, 'resolve')}>
                <Check size={14} />
                {t('admin.dismiss')}
              </button>
              <button type="button" className={styles.rejectButton} disabled={acting === keyOf(r)} onClick={() => act(r, 'delete')}>
                <Trash2 size={14} />
                {t('admin.deleteForumItem')}
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
