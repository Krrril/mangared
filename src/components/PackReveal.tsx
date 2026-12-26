import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import CardArt from './CardArt'
import type { CardRarity } from '../services/wallet/api'
import styles from './PackReveal.module.css'

interface Props {
  id: string
  rarity: CardRarity
  name: string
  onClose: () => void
}

/** Открытие пака: конверт дрожит, потом из него выходит карта. С «меньше анимации» карта видна сразу. */
export default function PackReveal({ id, rarity, name, onClose }: Props) {
  const { t } = useTranslation()
  const [opened, setOpened] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    if (opened) return
    const timer = window.setTimeout(() => setOpened(true), 1100)
    return () => window.clearTimeout(timer)
  }, [opened])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className={`${styles.backdrop} ${styles[rarity]}`} role="dialog" aria-modal="true" aria-label={t('wallet.newCard') ?? ''} onClick={opened ? onClose : () => setOpened(true)}>
      {opened ? (
        <div className={styles.result} onClick={(e) => e.stopPropagation()}>
          <span className={styles.rays} aria-hidden="true" />
          <div className={styles.card}>
            <CardArt id={id} rarity={rarity} name={name} />
          </div>
          <p>
            <strong>{name}</strong>
            <span>{t(`wallet.rarity.${rarity}`)}</span>
          </p>
          <button type="button" autoFocus onClick={onClose}>
            {t('a11y.close')}
          </button>
        </div>
      ) : (
        <div className={styles.pack} aria-hidden="true">
          <span>MG</span>
        </div>
      )}
    </div>
  )
}
