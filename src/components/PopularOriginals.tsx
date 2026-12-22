import { useTranslation } from 'react-i18next'
import { useOriginals } from '../services/originals/useOriginals'
import OriginalCard from './OriginalCard'
import ContentRail from './ContentRail'

/** Самые читаемые авторские работы одним рядом. Показывается, когда есть что сравнивать (хотя бы две работы с просмотрами). */
export default function PopularOriginals() {
  const { t } = useTranslation()
  const mangas = useOriginals()
  if (!mangas) return null
  const ranked = [...mangas].filter((m) => m.viewsCount > 0).sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 20)
  if (ranked.length < 2) return null

  return (
    <ContentRail title={t('home.popularOriginals')} seeAllTo="/originals">
      {ranked.map((m) => (
        <OriginalCard key={m.id} manga={m} />
      ))}
    </ContentRail>
  )
}
