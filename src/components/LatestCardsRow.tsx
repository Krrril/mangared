import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ArtCard from './ArtCard'
import HorizontalScroller from './HorizontalScroller'
import { getLatestArtCards, useWalletEnabled } from '../services/wallet/api'
import type { ArtCardData } from '../services/wallet/api'
import styles from './LatestCardsRow.module.css'

/** Свежие карты авторов на главной. Кошелёк выключен или карт нет: блока нет. */
export default function LatestCardsRow() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const enabled = useWalletEnabled()
  const [cards, setCards] = useState<ArtCardData[]>([])

  useEffect(() => {
    if (enabled) getLatestArtCards().then((all) => setCards(all.slice(0, 12))).catch(() => setCards([]))
  }, [enabled])

  if (cards.length === 0) return null

  return (
    <section className={styles.section}>
      <div className={styles.head}>
        <h2>{t('artcards.pageTitle')}</h2>
        <Link to="/cards">
          {t('artcards.all')} <ChevronRight size={16} />
        </Link>
      </div>
      <HorizontalScroller itemWidth={150}>
        {cards.map((c) => (
          <ArtCard key={c.id} card={c} onOpen={() => navigate(`/author/${c.author.username}`)} />
        ))}
      </HorizontalScroller>
    </section>
  )
}
