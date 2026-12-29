import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bug, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { resolveBugReport, type BugReportItem } from '../../services/admin/api'
import styles from './Admin.module.css'

interface Props {
  token: string
  items: BugReportItem[] | null
  error: string | null
  onResolved: (id: string) => void
}

export default function BugReportsAdmin({ token, items, error, onResolved }: Props) {
  const { t } = useTranslation()
  const [acting, setActing] = useState<string | null>(null)
  const [actError, setActError] = useState<string | null>(null)

  async function resolve(id: string) {
    setActing(id)
    setActError(null)
    try {
      await resolveBugReport(token, id)
      onResolved(id)
    } catch (err) {
      setActError(err instanceof Error ? err.message : t('admin.errResolve'))
    } finally {
      setActing(null)
    }
  }

  if (error) return <div className={styles.state}>{error}</div>
  if (!items) return <div className={styles.state}>{t('common.loading')}</div>
  if (items.length === 0)
    return (
      <div className={styles.state}>
        <Bug size={18} />
        <p>{t('admin.noBugReports')}</p>
      </div>
    )

  return (
    <>
      {actError && <p className={styles.moderationMeta}>{actError}</p>}
      <div className={styles.moderationGrid}>
        {items.map((r) => (
          <div key={r.id} className={styles.moderationCard}>
            <div className={styles.moderationInfo}>
              <p className={styles.moderationMeta}>
                {new Date(r.createdAt).toLocaleString()} · {r.user ? `${r.user.name} (${r.user.email})` : t('admin.bugGuest')}
              </p>
              <p className={styles.moderationDescription} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {r.text}
              </p>
              {r.contact && (
                <p className={styles.moderationMeta} style={{ overflowWrap: 'anywhere' }}>
                  {t('admin.colContact')}: {r.contact}
                </p>
              )}
              {r.page && (
                <p className={styles.moderationMeta} style={{ overflowWrap: 'anywhere' }}>
                  <Link to={r.page.startsWith('//') ? '/' : r.page}>{r.page}</Link>
                </p>
              )}
              {r.userAgent && (
                <p className={styles.moderationMeta} style={{ overflowWrap: 'anywhere' }}>
                  {r.userAgent}
                </p>
              )}
              <div className={styles.moderationActions}>
                <button type="button" className={styles.approveButton} disabled={acting === r.id} onClick={() => resolve(r.id)}>
                  <Check size={14} />
                  {t('admin.bugDone')}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
