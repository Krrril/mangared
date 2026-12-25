import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ArtCard from './ArtCard'
import AvatarLightbox from './AvatarLightbox'
import CardArt from './CardArt'
import { getUserCards, useWalletEnabled } from '../services/wallet/api'
import type { ArtCardData, CardRarity } from '../services/wallet/api'
import styles from './CardShowcase.module.css'

/** Собранные карточки в профиле. Пусто или кошелёк выключен: блока нет. */
export default function CardShowcase({ username }: { username: string }) {
  const { t } = useTranslation()
  const enabled = useWalletEnabled()
  const [data, setData] = useState<{ username: string; total: number; cards: { id: string; rarity: CardRarity }[]; art: ArtCardData[] } | null>(null)

  const [open, setOpen] = useState<ArtCardData | null>(null)

  useEffect(() => {
    if (!enabled) return
    let stale = false
    getUserCards(username)
      .then((d) => !stale && setData({ username, ...d }))
      .catch(() => !stale && setData(null))
    return () => {
      stale = true
    }
  }, [enabled, username])

  if (!data || data.username !== username || (data.cards.length === 0 && data.art.length === 0)) return null

  return (
    <section className={styles.section}>
      <h2>
        {t('wallet.cardsHeading')} <span>{data.cards.length}/{data.total}</span>
      </h2>
      {data.art.length > 0 && (
        <div className={styles.art}>
          {data.art.map((c) => (
            <ArtCard key={c.id} card={c} onOpen={() => setOpen(c)} />
          ))}
        </div>
      )}
      <div className={styles.cards}>
        {data.cards.map((c) => (
          <div key={c.id} className={styles.card}>
            <CardArt id={c.id} rarity={c.rarity} name={t(`wallet.cardNames.${c.id}`)} />
          </div>
        ))}
      </div>
      {open && <AvatarLightbox src={open.imageUrl} alt={open.title} onClose={() => setOpen(null)} />}
    </section>
  )
}
