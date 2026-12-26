import { useState } from 'react'
import { Coins } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { setChapterPrice } from '../services/wallet/api'
import styles from './ChapterPriceField.module.css'

/** Цена главы в кабинете автора. 0 = бесплатно. */
export default function ChapterPriceField({ chapterId, initial, max }: { chapterId: string; initial: number; max: number }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(String(initial))
  const [saved, setSaved] = useState(initial)
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'error'>('idle')

  const price = Number(value)
  const valid = value !== '' && Number.isInteger(price) && price >= 0 && price <= max

  async function save() {
    setState('busy')
    try {
      const res = await setChapterPrice(chapterId, price)
      setSaved(res.priceCoins)
      setState('ok')
    } catch {
      setState('error')
    }
  }

  return (
    <label className={styles.field} title={t('wallet.priceHint', { max }) ?? ''}>
      <Coins size={14} />
      <span>{t('wallet.priceLabel')}</span>
      <input type="number" min={0} max={max} value={value} onChange={(e) => { setValue(e.target.value); setState('idle') }} />
      {valid && price !== saved && (
        <button type="button" onClick={save} disabled={state === 'busy'}>
          {t('wallet.save')}
        </button>
      )}
      {state === 'idle' && price === 0 && saved === 0 && value !== '' && <em>{t('wallet.freeNow')}</em>}
      {!valid && <em>{t('wallet.priceHint', { max })}</em>}
      {state === 'ok' && <em>{t('wallet.saved')}</em>}
      {state === 'error' && <em>{t('wallet.errors.generic')}</em>}
    </label>
  )
}
