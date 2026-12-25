import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Coins, Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../services/auth/AuthContext'
import { getWallet, unlockChapter, useWalletEnabled, WalletError } from '../services/wallet/api'
import styles from './ChapterLock.module.css'

interface Props {
  chapterId: string
  price: number
  backTo: string
  heading: string
  onUnlocked: () => void
}

/** Экран вместо страниц платной главы: цена, баланс, покупка или путь в кошелёк. */
export default function ChapterLock({ chapterId, price, backTo, heading, onUnlocked }: Props) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const enabled = useWalletEnabled()
  const [balance, setBalance] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const userId = user?.id
  useEffect(() => {
    if (!enabled || !userId) return
    getWallet().then((w) => setBalance(w.balance)).catch(() => setBalance(null))
  }, [enabled, userId])

  async function handleUnlock() {
    setBusy(true)
    setError(null)
    try {
      await unlockChapter(chapterId, price)
      onUnlocked()
    } catch (err) {
      setError(err instanceof WalletError ? t(`wallet.errors.${err.code}`, { defaultValue: err.message }) : t('wallet.errors.generic'))
    }
    setBusy(false)
  }

  const priceText = t('wallet.coins', { count: price })

  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <Lock size={34} />
        <h1>{t('wallet.lockTitle')}</h1>
        <p className={styles.chapter}>{heading}</p>
        <p>{t('wallet.lockText')}</p>
        {enabled === false && <p>{t('wallet.lockOff')}</p>}
        {enabled && !user && (
          <Link to="/auth" className={styles.button}>
            {t('wallet.login')}
          </Link>
        )}
        {enabled && user && balance !== null && (
          <>
            <p className={styles.balance}>
              {t('wallet.balance')}: <Coins size={14} /> {balance}
            </p>
            {balance >= price ? (
              <button type="button" className={styles.button} onClick={handleUnlock} disabled={busy}>
                {t('wallet.unlock', { price: priceText })}
              </button>
            ) : (
              <>
                <p>{t('wallet.errors.insufficient')}</p>
                <Link to="/wallet" className={styles.button}>
                  {t('wallet.goWallet')}
                </Link>
              </>
            )}
          </>
        )}
        {error && <p className={styles.error}>{error}</p>}
        <Link to={backTo} className={styles.back}>
          {t('a11y.back')}
        </Link>
      </div>
    </div>
  )
}
