import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Coins } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getWallet, useWalletEnabled, WALLET_CHANGED } from '../services/wallet/api'
import styles from './WalletChip.module.css'

/** Баланс в шапке (на компьютере; на телефоне кошелёк открывается из меню профиля). */
export default function WalletChip() {
  const { t } = useTranslation()
  const enabled = useWalletEnabled()
  const { pathname } = useLocation()
  const [wallet, setWallet] = useState<{ balance: number; gift: boolean } | null>(null)

  const load = useCallback(() => {
    getWallet()
      .then((w) => setWallet({ balance: w.balance, gift: w.daily.available }))
      .catch(() => setWallet(null))
  }, [])

  useEffect(() => {
    if (!enabled) return
    load()
    window.addEventListener(WALLET_CHANGED, load)
    return () => window.removeEventListener(WALLET_CHANGED, load)
  }, [enabled, load, pathname])

  if (!enabled || !wallet) return null

  return (
    <Link to="/wallet" className={styles.chip} title={t('wallet.title') ?? ''}>
      <Coins size={15} className={styles.coin} /> {wallet.balance}
      {wallet.gift && <span className={styles.dot} aria-label={t('wallet.dailyHeading') ?? ''} />}
    </Link>
  )
}
