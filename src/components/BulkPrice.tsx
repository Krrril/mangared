import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setWorkPrice } from '../services/wallet/api'
import styles from './ChapterPriceField.module.css'

/** Сделать работу эксклюзивной: одна цена на все главы после первых бесплатных. */
export default function BulkPrice({ mangaId, max, onApplied }: { mangaId: string; max: number; onApplied: () => void }) {
  const { t } = useTranslation()
  const [price, setPrice] = useState('10')
  const [freeFirst, setFreeFirst] = useState('3')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const p = Number(price)
  const f = Number(freeFirst)
  const valid = price !== '' && freeFirst !== '' && Number.isInteger(p) && p >= 0 && p <= max && Number.isInteger(f) && f >= 0

  async function apply() {
    setBusy(true)
    setMessage(null)
    try {
      const res = await setWorkPrice(mangaId, p, f)
      setMessage(t('wallet.bulkDone', { number: res.paid }))
      onApplied()
    } catch {
      setMessage(t('wallet.errors.generic'))
    }
    setBusy(false)
  }

  return (
    <div className={styles.bulk}>
      <strong>{t('wallet.bulkHeading')}</strong>
      <div className={styles.field}>
        <label>
          {t('wallet.priceLabel')} <input type="number" min={0} max={max} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label>
          {t('wallet.bulkFree')} <input type="number" min={0} value={freeFirst} onChange={(e) => setFreeFirst(e.target.value)} />
        </label>
        <button type="button" onClick={apply} disabled={!valid || busy}>
          {t('wallet.bulkApply')}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  )
}
