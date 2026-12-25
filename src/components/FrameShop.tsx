import { Coins } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import AvatarWithFrame from './AvatarWithFrame'
import { PREMIUM_FRAME_IDS, premiumNameClass } from '../constants/premium'
import { equipFrame, buyFrame } from '../services/wallet/api'
import type { WalletMe } from '../services/wallet/api'
import styles from './FrameShop.module.css'

interface Props {
  me: WalletMe | null
  name: string
  avatarUrl: string | null
  price: number
  busy: boolean
  /** Трата монет: спросить подтверждение, выполнить, перечитать баланс. */
  pay: (price: number, action: () => Promise<unknown>) => void
  run: (action: () => Promise<unknown>) => void
}

/** Рамки за монеты: превью на своём аватаре и тот же эффект на нике, что увидят в комментариях. */
export default function FrameShop({ me, name, avatarUrl, price, busy, pay, run }: Props) {
  const { t } = useTranslation()
  const balance = me?.balance ?? 0

  return (
    <div className={styles.grid}>
      {PREMIUM_FRAME_IDS.map((id) => {
        const available = !!me && (me.isPremium || me.ownedFrames.includes(id))
        const worn = available && me.avatarFrame === id
        return (
          <div key={id} className={`${styles.item} ${worn ? styles.worn : ''}`}>
            <AvatarWithFrame avatarUrl={avatarUrl} name={name} size={64} frame={id} />
            <span className={`${styles.nick} ${premiumNameClass(id)}`}>{name}</span>
            <span className={styles.label}>{t(`premium.frames.${id}`)}</span>
            {available ? (
              <button type="button" className={styles.button} disabled={busy} onClick={() => run(() => equipFrame(worn ? null : id))}>
                {worn ? t('wallet.frameRemove') : t('wallet.frameWear')}
              </button>
            ) : (
              <button
                type="button"
                className={styles.button}
                disabled={!me || busy || balance < price}
                onClick={() => pay(price, () => buyFrame(id))}
                aria-label={t('wallet.buyFor', { price: t('wallet.coins', { count: price }) }) ?? ''}
              >
                <Coins size={13} /> {price}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
