import { useTranslation } from 'react-i18next'
import { useOriginals } from '../services/originals/useOriginals'
import OriginalCard from './OriginalCard'
import ContentRail from './ContentRail'

// Секция появляется сразу после первой одобренной авторской работы.
const MIN_TITLES_TO_SHOW = 1

/**
 * Все работы авторов одним рядом: листается зажатой мышкой, стрелками, свайпом.
 * Новые сверху (updatedAt на бэкенде). Для манхвы и других подборок берётся
 * тот же ContentRail с другими карточками.
 */
export default function OriginalsShowcase() {
  const { t } = useTranslation()
  const mangas = useOriginals()

  if (!mangas || mangas.length < MIN_TITLES_TO_SHOW) return null

  return (
    <ContentRail title={t('originals.showcaseTitle')} seeAllTo="/originals">
      {mangas.slice(0, 30).map((m) => (
        <OriginalCard key={m.id} manga={m} />
      ))}
    </ContentRail>
  )
}
