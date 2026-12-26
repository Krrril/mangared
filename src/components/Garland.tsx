import { isNewYearSeason } from '../utils/season'
import styles from './Garland.module.css'

/** Гирлянда с мишурой под шапкой сайта. Рисунок задан в CSS и повторяется по ширине. */
export default function Garland() {
  if (!isNewYearSeason()) return null
  return <div className={styles.garland} aria-hidden="true" />
}
