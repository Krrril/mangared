import type { PointerEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ArtCardData } from '../services/wallet/api'
import styles from './ArtCard.module.css'

/** Наклон карты за мышью. Пальцем не наклоняем: мешало бы листать. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--ry', `${((e.clientX - box.left) / box.width - 0.5) * 12}deg`)
  e.currentTarget.style.setProperty('--rx', `${(0.5 - (e.clientY - box.top) / box.height) * 12}deg`)
}
function untilt(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--rx')
  e.currentTarget.style.removeProperty('--ry')
}

interface Props {
  card: ArtCardData
  onOpen?: () => void
  children?: ReactNode
}

/** Одна авторская карта: рисунок в рамке, номер или остаток тиража. */
export default function ArtCard({ card, onOpen, children }: Props) {
  const { t } = useTranslation()
  const limited = card.supply !== null
  const badge =
    card.serial !== null
      ? limited
        ? t('artcards.numberOf', { serial: card.serial, supply: card.supply })
        : t('artcards.number', { serial: card.serial })
      : limited
        ? card.sold >= card.supply!
          ? t('artcards.soldOut')
          : t('artcards.left', { left: card.supply! - card.sold, supply: card.supply })
        : null

  return (
    <div className={styles.item}>
      <button
        type="button"
        className={`${styles.card} ${card.official ? styles.official : limited ? styles.limited : ''}`}
        onClick={onOpen}
        onPointerMove={tilt}
        onPointerLeave={untilt}
        aria-label={`${t('artcards.view')}: ${card.title}`}
      >
        <img src={card.imageUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        {card.official && <span className={styles.officialMark}>MangaGreen</span>}
        {badge && <span className={styles.badge}>{badge}</span>}
        <span className={styles.caption}>
          <strong>{card.title}</strong>
          <span>{card.author.name}</span>
        </span>
      </button>
      {card.description && <p className={styles.description}>{card.description}</p>}
      {children}
    </div>
  )
}
