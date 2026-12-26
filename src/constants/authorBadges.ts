import type { PublicAuthorProfile } from '../services/originals/types'

export interface AuthorBadgeDef {
  id: string
  /** Выдан ли бейдж по публичным данным профиля. */
  earned: (p: PublicAuthorProfile) => boolean
}

/**
 * Бейджи автора на публичном профиле. Ничего не хранятся: считаются из тех же
 * счётчиков, что уже показаны на странице (прочтения, лайки, подписчики, работы),
 * поэтому не нужна миграция, а у старых авторов бейджи появляются сразу.
 */
export const AUTHOR_BADGES: AuthorBadgeDef[] = [
  { id: 'firstWork', earned: (p) => p.worksCount >= 1 },
  { id: 'threeWorks', earned: (p) => p.worksCount >= 3 },
  { id: 'reads100', earned: (p) => p.totalReads >= 100 },
  { id: 'reads1000', earned: (p) => p.totalReads >= 1000 },
  { id: 'likes50', earned: (p) => p.totalLikes >= 50 },
  { id: 'followers10', earned: (p) => p.followersCount >= 10 },
  { id: 'followers100', earned: (p) => p.followersCount >= 100 },
]
