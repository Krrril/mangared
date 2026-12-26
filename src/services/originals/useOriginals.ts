import { useEffect, useState } from 'react'
import { getPublicMangas } from './api'
import type { PublicManga, AuthorSummary } from './types'

/*
  Список опубликованных авторских работ для главной и страницы авторов: один
  запрос на всю страницу (общий промис), а не по одному на каждый блок.
  Кэш живёт, пока открыта вкладка; новая публикация видна после перезагрузки.
*/
let cached: Promise<PublicManga[]> | null = null

export function loadOriginals(): Promise<PublicManga[]> {
  if (!cached) {
    cached = getPublicMangas({ sort: 'new' }).catch(() => {
      cached = null
      return []
    })
  }
  return cached
}

/** null — ещё грузится. */
export function useOriginals(): PublicManga[] | null {
  const [list, setList] = useState<PublicManga[] | null>(null)
  useEffect(() => {
    let alive = true
    loadOriginals().then((l) => alive && setList(l))
    return () => {
      alive = false
    }
  }, [])
  return list
}

export interface AuthorWithWorks {
  author: AuthorSummary
  worksCount: number
}

/** Авторы, у которых есть опубликованные работы: по порядку самой свежей публикации (список уже отсортирован «новые сверху»). */
export function groupAuthors(mangas: PublicManga[]): AuthorWithWorks[] {
  const byId = new Map<string, AuthorWithWorks>()
  for (const m of mangas) {
    const found = byId.get(m.author.id)
    if (found) found.worksCount += 1
    else byId.set(m.author.id, { author: m.author, worksCount: 1 })
  }
  return [...byId.values()]
}
