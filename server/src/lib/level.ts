/**
 * Уровень и ачивки читателя. Ничего не хранится в базе: считается на лету из
 * существующих данных (прочитанные тайтлы, комментарии, избранное, реакции),
 * поэтому миграции не нужны, а старые данные сразу дают уровень.
 */

export interface LevelStats {
  titlesRead: number
  comments: number
  favorites: number
  reactions: number
}

export interface AchievementDef {
  id: string
  /** Какая метрика считается */
  metric: keyof LevelStats
  target: number
}

/** Очки опыта: чтение весит больше всего, реакции меньше всего. */
export function computeXp(s: LevelStats): number {
  return s.titlesRead * 10 + s.comments * 5 + s.favorites * 3 + s.reactions
}

/** Очков нужно для уровня n: 20 * (n-1)^2 (уровень 1 с нуля, 2 с 20, 3 с 80, 4 с 180 ...). */
export function xpForLevel(level: number): number {
  return 20 * (level - 1) * (level - 1)
}

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 20)) + 1
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_read', metric: 'titlesRead', target: 1 },
  { id: 'reader_10', metric: 'titlesRead', target: 10 },
  { id: 'reader_50', metric: 'titlesRead', target: 50 },
  { id: 'first_comment', metric: 'comments', target: 1 },
  { id: 'commenter_25', metric: 'comments', target: 25 },
  { id: 'collector_5', metric: 'favorites', target: 5 },
  { id: 'collector_25', metric: 'favorites', target: 25 },
  { id: 'critic_10', metric: 'reactions', target: 10 },
]

export function buildLevelPayload(stats: LevelStats) {
  const xp = computeXp(stats)
  const level = levelFromXp(xp)
  return {
    level,
    xp,
    levelStartXp: xpForLevel(level),
    nextLevelXp: xpForLevel(level + 1),
    stats,
    achievements: ACHIEVEMENTS.map((a) => ({
      id: a.id,
      target: a.target,
      progress: Math.min(stats[a.metric], a.target),
      unlocked: stats[a.metric] >= a.target,
    })),
  }
}
