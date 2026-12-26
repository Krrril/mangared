import type { CSSProperties } from 'react'
import { isNewYearSeason } from '../utils/season'
import styles from './Snowfall.module.css'

/*
  Снег на заднем фоне. Двигается только transform (это делает видеокарта),
  поэтому прокрутка не тормозит. Положения посчитаны заранее, без
  Math.random: снежинки не прыгают при каждой перерисовке.
*/
const FLAKES = Array.from({ length: 36 }, (_, i) => {
  const size = 3 + (i % 4) * 2
  const duration = 11 + (i % 7) * 2
  return {
    left: `${(i * 61.8) % 100}%`,
    width: size,
    height: size,
    opacity: 0.35 + (i % 3) * 0.2,
    animationDuration: `${duration}s`,
    animationDelay: `-${((i * 3.7) % duration).toFixed(1)}s`,
    '--drift': `${(i % 2 ? 1 : -1) * (20 + (i % 5) * 12)}px`,
  } as CSSProperties
})

export default function Snowfall() {
  if (!isNewYearSeason()) return null
  return (
    <div className={styles.snow} aria-hidden="true">
      {FLAKES.map((style, i) => (
        <span key={i} className={styles.flake} style={style} />
      ))}
    </div>
  )
}
