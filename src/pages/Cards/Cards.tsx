import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import SeoHead from '../../components/SeoHead'
import ArtCardGrid from '../../components/ArtCardGrid'
import { getLatestArtCards, getWalletCatalog, useWalletEnabled } from '../../services/wallet/api'
import type { ArtCardData, WalletCatalog } from '../../services/wallet/api'
import styles from './Cards.module.css'

export default function Cards() {
  const { t } = useTranslation()
  const enabled = useWalletEnabled()
  const [cards, setCards] = useState<ArtCardData[] | null>(null)
  const [rules, setRules] = useState<WalletCatalog['artCard'] | null>(null)

  const reload = useCallback(() => {
    getLatestArtCards().then(setCards).catch(() => setCards([]))
  }, [])

  useEffect(() => {
    if (!enabled) return
    reload()
    getWalletCatalog().then((c) => setRules(c.artCard)).catch(() => setRules(null))
  }, [enabled, reload])

  if (enabled !== true) {
    return (
      <MainLayout>
        <p className={styles.note}>{enabled === null ? t('common.loading') : t('wallet.off')}</p>
      </MainLayout>
    )
  }

  return (
    <MainLayout>
      <SeoHead title={t('artcards.seoTitle')} description={t('artcards.seoDescription')} />
      <div className={styles.page}>
        <header className={styles.header}>
          <h1>{t('artcards.pageTitle')}</h1>
          {rules && <p>{t('artcards.intro', { percent: rules.sharePercent })}</p>}
          {rules && <p className={styles.note}>{t('artcards.forAuthors', { fee: rules.fee })}</p>}
        </header>
        {cards === null ? (
          <p className={styles.note}>{t('common.loading')}</p>
        ) : cards.length === 0 ? (
          <p className={styles.note}>{t('artcards.empty')}</p>
        ) : (
          <ArtCardGrid cards={cards} onChanged={reload} />
        )}
      </div>
    </MainLayout>
  )
}
