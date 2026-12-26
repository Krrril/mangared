import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { setWorkPrice } from '../services/wallet/api'
import styles from './ChapterPriceField.module.css'

/**
 * Платные главы по желанию автора: по умолчанию всё бесплатно, поэтому блок
 * свёрнут и сам ничего не предлагает заполнить.
 */
export default function BulkPrice({ mangaId, max, onApplied }: { mangaId: string; max: number; onApplied: () => void }) {
  const { t } = useTranslation()
  const [price, setPrice] = useState('10')
  const [freeFirst, setFreeFirst] = useState('3')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  const p = Number(price)
  const f = Number(freeFirst)
  const valid = price !== '' && freeFirst !== '' && Number.isInteger(p) && p >= 0 && p <= max && Number.isInteger(f) && f >= 0

  async function apply(nextPrice: number, nextFree: number) {
    setBusy(true)
    setMessage(null)
    try {
      const res = await setWorkPrice(mangaId, nextPrice, nextFree)
      setMessage(t('wallet.bulkDone', { number: res.paid }))
      onApplied()
    } catch {
      setMessage(t('wallet.errors.generic'))
    }
    setBusy(false)
  }

  if (!open) {
    return (
      <div className={styles.optional}>
        <p>{t('wallet.optionalNote')}</p>
        <button type="button" onClick={() => setOpen(true)}>
          {t('wallet.optionalButton')}
        </button>
      </div>
    )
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
        <button type="button" onClick={() => apply(p, f)} disabled={!valid || busy}>
          {t('wallet.bulkApply')}
        </button>
        <button type="button" onClick={() => apply(0, 0)} disabled={busy}>
          {t('wallet.allFree')}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  )
}
