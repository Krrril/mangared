import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import NewChapters from '../../components/NewChapters'
import MainLayout from '../../layouts/MainLayout'
import SeoHead from '../../components/SeoHead'
import FeaturedCarousel from '../../components/FeaturedCarousel'
import AuthorsFeed from '../../components/AuthorsFeed'
import Reveal from '../../components/Reveal'
import OriginalsShowcase from '../../components/OriginalsShowcase'
import ExclusiveRow from '../../components/ExclusiveRow'
import LatestCardsRow from '../../components/LatestCardsRow'
import AuthorsStrip from '../../components/AuthorsStrip'
import AuthorCtaBand from '../../components/AuthorCtaBand'
import PopularOriginals from '../../components/PopularOriginals'
import ReadingNow from '../../components/ReadingNow'
import CatalogTiles from '../../components/CatalogTiles'
import LatestArticles from '../../components/LatestArticles'
import RecentComments from '../../components/RecentComments'
import RecentReviews from '../../components/RecentReviews'
import ForumRecent from '../../components/ForumRecent'
import ContinueReadingRow from '../../components/ContinueReadingRow'
import HorizontalScroller from '../../components/HorizontalScroller'
import TelegramCta from '../../components/TelegramCta'
import { getContinueReading } from '../../services/content'
import { CURATED_GENRES } from '../../constants/genres'
import type { ContinueReadingEntry } from '../../services/content'
import styles from './Home.module.css'

const GENRE_CHIPS = 10

/*
  Главная показывает только наших авторов и их работы (по решению владельца,
  2026-12-22). Каталог MangaDex остаётся в /catalog, /top, /updates, поиске и на
  страницах типов — главная его больше не витрина.
*/
export default function Home() {
  const { t } = useTranslation()
  const [continueReading, setContinueReading] = useState<ContinueReadingEntry[]>([])

  useEffect(() => {
    getContinueReading(12).then(setContinueReading)
  }, [])

  return (
    <MainLayout>
      <SeoHead title={t('seo.home.title')} description={t('seo.home.description')} />
      <h1 className={styles.srOnly}>{t('seo.home.title')}</h1>

      <nav className={styles.chips} aria-label={t('home.genresNav') ?? ''}>
        {CURATED_GENRES.slice(0, GENRE_CHIPS).map((genre) => (
          <Link key={genre.id} to={`/catalog?genre=${genre.mangadexTagId}`} className={styles.chip}>
            {t(`genres.${genre.id}`)}
          </Link>
        ))}
      </nav>

      <FeaturedCarousel />

      <OriginalsShowcase />

      <NewChapters limit={9} seeAll />

      <ExclusiveRow />
      <LatestCardsRow />

      <Reveal>
        <AuthorCtaBand />
      </Reveal>

      <Reveal>
        <AuthorsFeed />
      </Reveal>

      <Reveal>
        <AuthorsStrip />
      </Reveal>

      <Reveal>
        <ReadingNow />
      </Reveal>

      <Reveal>
        <PopularOriginals />
      </Reveal>

      {continueReading.length > 0 && (
        <section>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>{t('sections.continueReading')}</h2>
            <Link to="/history" className={styles.seeAll}>
              {t('sections.seeAll')} <ChevronRight size={16} />
            </Link>
          </div>
          <HorizontalScroller itemWidth={260}>
            {continueReading.map((entry) => (
              <ContinueReadingRow key={entry.title.id} title={entry.title} progress={entry.progress} card />
            ))}
          </HorizontalScroller>
        </section>
      )}

      <Reveal>
        <CatalogTiles />
      </Reveal>

      <Reveal>
        <ForumRecent />
      </Reveal>

      <Reveal>
        <RecentReviews />
      </Reveal>

      <Reveal>
        <RecentComments />
      </Reveal>

      <Reveal>
        <LatestArticles />
      </Reveal>

      <TelegramCta placement="home" dismissible />
    </MainLayout>
  )
}
