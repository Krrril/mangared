import { isNewYearSeason } from '../utils/season'
import styles from './SantaHat.module.css'

/**
 * Новогодняя шапка поверх аватара или логотипа. Родитель должен быть
 * position: relative и без overflow: hidden. size: диаметр того, на что
 * надеваем.
 */
export default function SantaHat({ size }: { size: number }) {
  if (!isNewYearSeason()) return null
  const width = Math.round(size * 0.72)
  return (
    <svg
      viewBox="0 0 48 40"
      width={width}
      height={Math.round((width * 40) / 48)}
      className={styles.hat}
      style={{ left: -Math.round(size * 0.14), top: -Math.round(size * 0.22) }}
      aria-hidden="true"
    >
      <path d="M7 30C9 15 19 5 30 6c8 1 13 6 14 15l-6-3c0 4 1 8 2 12z" fill="#d93a3a" />
      <path d="M30 6c8 1 13 6 14 15l-6-3c-1-6-4-10-8-12z" fill="#b32b2b" />
      <rect x="4" y="28" width="39" height="10" rx="5" fill="#fff" />
      <circle cx="43" cy="23" r="5" fill="#fff" />
    </svg>
  )
}
