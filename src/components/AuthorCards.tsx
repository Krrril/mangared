import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ArtCardForm from './ArtCardForm'
import ArtCardGrid from './ArtCardGrid'
import { getAuthorArtCards, getWalletCatalog, useWalletEnabled } from '../services/wallet/api'
import type { ArtCardData, WalletCatalog } from '../services/wallet/api'
import styles from './AuthorCards.module.css'

/** Карты автора в его профиле: читатели покупают, автор создаёт и управляет. */
export default function AuthorCards({ username }: { username: string }) {
  const { t } = useTranslation()
  const enabled = useWalletEnabled()
  const [data, setData] = useState<{ username: string; own: boolean; canCreate: boolean; cards: ArtCardData[] } | null>(null)
  const [rules, setRules] = useState<WalletCatalog['artCard'] | null>(null)
  const [creating, setCreating] = useState(false)
  const [sent, setSent] = useState(false)

  const reload = useCallback(() => {
    getAuthorArtCards(username)
      .then((d) => setData({ username, ...d }))
      .catch(() => setData(null))
  }, [username])

  useEffect(() => {
    if (!enabled) return
    setCreating(false)
    setSent(false)
    reload()
    getWalletCatalog().then((c) => setRules(c.artCard)).catch(() => setRules(null))
  }, [enabled, reload])

  if (!data || data.username !== username || (data.cards.length === 0 && !data.canCreate)) return null

  return (
    <section className={styles.section}>
      <div className={styles.head}>
        <h2>{t('artcards.heading')}</h2>
        {data.canCreate && !creating && (
          <button type="button" onClick={() => setCreating(true)}>
            <Plus size={15} /> {t('artcards.create')}
          </button>
        )}
      </div>
      {sent && (
        <p className={styles.note} role="status">
          {t('artcards.sent')}
        </p>
      )}
      {creating && rules && (
        <ArtCardForm
          rules={rules}
          onCancel={() => setCreating(false)}
          onDone={(status) => {
            setCreating(false)
            setSent(status === 'pending')
            reload()
          }}
        />
      )}
      {data.cards.length > 0 ? <ArtCardGrid cards={data.cards} own={data.own} onChanged={reload} /> : <p className={styles.note}>{t('artcards.empty')}</p>}
    </section>
  )
}
