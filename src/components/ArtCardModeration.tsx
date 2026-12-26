import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getPendingArtCards, reviewArtCard } from '../services/wallet/api'
import type { ArtCardData } from '../services/wallet/api'
import styles from './ArtCardModeration.module.css'

/** Очередь карт на проверке. Видит только администратор. */
export default function ArtCardModeration() {
  const { t } = useTranslation()
  const [cards, setCards] = useState<ArtCardData[]>([])
  const [busy, setBusy] = useState(false)

  const reload = useCallback(() => {
    getPendingArtCards().then(setCards).catch(() => setCards([]))
  }, [])
  useEffect(reload, [reload])

  async function decide(card: ArtCardData, approve: boolean) {
    const reason = approve ? undefined : window.prompt(t('artcards.reason') ?? '')
    if (reason === null) return
    setBusy(true)
    await reviewArtCard(card.id, approve, reason).catch(() => null)
    reload()
    setBusy(false)
  }

  if (cards.length === 0) return <p className={styles.empty}>{t('artcards.queueEmpty')}</p>

  return (
    <ul className={styles.list}>
      {cards.map((c) => (
        <li key={c.id}>
          <a href={c.imageUrl} target="_blank" rel="noopener noreferrer">
            <img src={c.imageUrl} alt={c.title} loading="lazy" referrerPolicy="no-referrer" />
          </a>
          <div>
            <strong>{c.title}</strong>
            <Link to={`/author/${c.author.username}`}>{c.author.name}</Link>
            <span>{t('artcards.sales', { sold: c.sold, price: c.price })}</span>
            {c.description && <span>{c.description}</span>}
            <div className={styles.actions}>
              <button type="button" disabled={busy} onClick={() => decide(c, true)}>
                {t('artcards.approve')}
              </button>
              <button type="button" disabled={busy} onClick={() => decide(c, false)}>
                {t('artcards.reject')}
              </button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}
