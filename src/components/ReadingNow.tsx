import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOriginals } from '../services/originals/useOriginals'
import { getTrending, type TrendingEntry } from '../services/originals/api'
import OriginalCard from './OriginalCard'
import ContentRail from './ContentRail'

/** «Сейчас читают»: работы авторов, которые открывали за последние трое суток. Нет просмотров или работ: блок не показывается. */
export default function ReadingNow() {
  const { t } = useTranslation()
  const mangas = useOriginals()
  const [trending, setTrending] = useState<TrendingEntry[]>([])
  useEffect(() => {
    getTrending().then(setTrending)
  }, [])
  if (!mangas || trending.length === 0) return null
  const byId = new Map(mangas.map((m) => [m.id, m]))
  const list = trending.map((e) => byId.get(e.mangaId)).filter((m): m is NonNullable<typeof m> => Boolean(m))
  if (list.length === 0) return null

  return (
    <ContentRail title={t('home.readingNow')} seeAllTo="/originals">
      {list.map((m) => (
        <OriginalCard key={m.id} manga={m} />
      ))}
    </ContentRail>
  )
}
