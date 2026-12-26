/**
 * Новогоднее оформление (снег, гирлянда, шапки) само включается 1 декабря
 * и выключается после 14 января. Даты берутся по часам посетителя.
 */
export function isNewYearSeason(now: Date = new Date()): boolean {
  const month = now.getMonth()
  return month === 11 || (month === 0 && now.getDate() <= 14)
}
