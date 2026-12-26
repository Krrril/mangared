import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Coins } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ArtCard from './ArtCard'
import AvatarLightbox from './AvatarLightbox'
import { useAuth } from '../services/auth/AuthContext'
import { WalletError, buyArtCard, reviewArtCard, updateArtCard } from '../services/wallet/api'
import type { ArtCardData } from '../services/wallet/api'
import styles from './ArtCardGrid.module.css'

interface Props {
  cards: ArtCardData[]
  /** Свои карты: вместо покупки управление. */
  own?: boolean
  onChanged: () => void
}

export default function ArtCardGrid({ cards, own, onChanged }: Props) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState<ArtCardData | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } catch (err) {
      setMessage(err instanceof WalletError ? t(`wallet.errors.${err.code}`, { defaultValue: err.message }) : t('wallet.errors.generic'))
    }
    onChanged()
    setBusy(false)
  }

  function buy(card: ArtCardData) {
    if (!window.confirm(t('wallet.confirm', { price: t('wallet.coins', { count: card.price }) }))) return
    run(() => buyArtCard(card.id, card.price))
  }

  function changePrice(card: ArtCardData) {
    const value = window.prompt(t('artcards.price') ?? '', String(card.price))
    if (value) run(() => updateArtCard(card.id, { price: Number(value) }))
  }

  /** Администратор убирает карту с сайта; купившим возвращаются монеты. */
  function takedown(card: ArtCardData) {
    const reason = window.prompt(t('artcards.takedownAsk') ?? '')
    if (reason === null) return
    run(() => reviewArtCard(card.id, false, reason))
  }

  return (
    <>
      {message && (
        <p className={styles.message} role="status">
          {message}
        </p>
      )}
      <div className={styles.grid}>
        {cards.map((card) => (
          <ArtCard key={card.id} card={card} onOpen={() => setOpen(card)}>
            {own ? (
              <>
                <span className={styles.status}>
                  {card.status && card.status !== 'approved' ? t(`artcards.status.${card.status}`) : t('artcards.sales', { sold: card.sold, price: card.price })}
                  {card.rejectReason ? `: ${card.rejectReason}` : ''}
                </span>
                {(card.status === 'approved' || card.status === 'hidden') && (
                  <div className={styles.row}>
                    <button type="button" className={styles.ghost} disabled={busy} onClick={() => changePrice(card)}>
                      {t('artcards.changePrice')}
                    </button>
                    <button type="button" className={styles.ghost} disabled={busy} onClick={() => run(() => updateArtCard(card.id, { hidden: card.status === 'approved' }))}>
                      {card.status === 'approved' ? t('artcards.hide') : t('artcards.show')}
                    </button>
                  </div>
                )}
              </>
            ) : card.serial !== null ? (
              <span className={styles.status}>{t('artcards.yours')}</span>
            ) : !user ? (
              <Link to="/auth" className={styles.button}>
                <Coins size={14} /> {card.price}
              </Link>
            ) : (
              <button
                type="button"
                className={styles.button}
                disabled={busy || (card.supply !== null && card.sold >= card.supply)}
                onClick={() => buy(card)}
                aria-label={t('wallet.buyFor', { price: t('wallet.coins', { count: card.price }) }) ?? ''}
              >
                <Coins size={14} /> {card.price}
              </button>
            )}
            {user?.isAdmin && (card.status ?? 'approved') !== 'pending' && card.status !== 'rejected' && (
              <button type="button" className={styles.ghost} disabled={busy} onClick={() => takedown(card)}>
                {t('artcards.takedown')}
              </button>
            )}
          </ArtCard>
        ))}
      </div>
      {open && <AvatarLightbox src={open.imageUrl} alt={open.title} onClose={() => setOpen(null)} />}
    </>
  )
}
