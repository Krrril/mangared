import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import ContentRail from './ContentRail'
import { getExclusive, useWalletEnabled } from '../services/wallet/api'
import styles from './ExclusiveRow.module.css'

/** Работы с платными главами. Пустой ряд и выключенный кошелёк не показываются. */
export default function ExclusiveRow() {
  const { t } = useTranslation()
  const enabled = useWalletEnabled()
  const [works, setWorks] = useState<Awaited<ReturnType<typeof getExclusive>>>([])

  useEffect(() => {
    if (enabled) getExclusive().then(setWorks).catch(() => setWorks([]))
  }, [enabled])

  if (works.length === 0) return null

  return (
    <ContentRail title={t('wallet.exclusiveTitle')}>
      {works.map((w) => (
        <Link key={w.id} to={`/originals/${w.id}`} className={styles.card}>
          <span className={styles.cover}>
            {w.coverUrl && <img src={w.coverUrl} alt="" loading="lazy" />}
            <span className={styles.badge}>
              <Lock size={11} /> {w.paidChapters}
            </span>
          </span>
          <span className={styles.title}>{w.title}</span>
        </Link>
      ))}
    </ContentRail>
  )
}
