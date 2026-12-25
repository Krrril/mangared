import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import CoverDropzone from './CoverDropzone'
import { useAuth } from '../services/auth/AuthContext'
import { WalletError, createArtCard } from '../services/wallet/api'
import type { WalletCatalog } from '../services/wallet/api'
import styles from './ArtCardForm.module.css'

interface Props {
  rules: WalletCatalog['artCard']
  onDone: (status: string) => void
  onCancel: () => void
}

export default function ArtCardForm({ rules, onDone, onCancel }: Props) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('20')
  const [supply, setSupply] = useState('')
  const [rights, setRights] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const admin = !!user?.isAdmin

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!imageUrl) return setError(t('artcards.needImage'))
    if (!admin && !window.confirm(t('wallet.confirm', { price: t('wallet.coins', { count: rules.fee }) }))) return
    setBusy(true)
    setError(null)
    try {
      const card = await createArtCard({ title: title.trim(), description: description.trim(), imageUrl, price: Number(price), supply: supply ? Number(supply) : null, rights })
      onDone(card.status)
    } catch (err) {
      setError(err instanceof WalletError ? t(`wallet.errors.${err.code}`, { defaultValue: err.message }) : t('wallet.errors.generic'))
      setBusy(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.image}>
        <CoverDropzone value={imageUrl} onChange={setImageUrl} folder="cards" prompt={t('artcards.needImage')} />
      </div>
      <div className={styles.fields}>
        <label>
          {t('artcards.name')}
          <input value={title} onChange={(e) => setTitle(e.target.value)} minLength={2} maxLength={60} required />
        </label>
        <label>
          {t('artcards.about')}
          <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} />
        </label>
        <div className={styles.pair}>
          <label>
            {t('artcards.price')}
            <input type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} min={rules.minPrice} max={rules.maxPrice} required />
          </label>
          <label>
            {t('artcards.supply')}
            <input type="number" inputMode="numeric" value={supply} onChange={(e) => setSupply(e.target.value)} min={1} max={10000} />
          </label>
        </div>
        <label className={styles.check}>
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} required />
          {t('artcards.rights')}
        </label>
        <p className={styles.note}>{t('artcards.rules')}</p>
        {!admin && <p className={styles.note}>{t('artcards.feeNote', { fee: rules.fee, percent: rules.sharePercent })}</p>}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type="submit" disabled={busy}>
            {admin ? t('artcards.publish') : t('artcards.send')}
          </button>
          <button type="button" onClick={onCancel} disabled={busy}>
            {t('creator.profile.cancel')}
          </button>
        </div>
      </div>
    </form>
  )
}
