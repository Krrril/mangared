/*
  Выключатель каталога MangaDex.

  false: на сайте остаются только работы наших авторов. Пропадают каталог и
  страницы манги MangaDex, «Топ», лента обновлений MangaDex, их адреса в
  выдаче для поисковиков; поиск по названию ищет среди работ авторов.
  Закладки и история читателей по MangaDex не удаляются и вернутся, если
  включить обратно.

  Этот файл читают сайт, middleware.ts и api/sitemap.ts. У сервера свой такой же
  выключатель (подборка для Telegram): server/src/constants/mangadex.ts. Менять оба.
*/
export const MANGADEX_ENABLED: boolean = true

/** Без MangaDex раздела «Маньхуа» нет: у работ наших авторов такого типа не бывает. */
export function visibleTypes<T extends string>(types: readonly T[]): T[] {
  return types.filter((type) => MANGADEX_ENABLED || type !== 'manhua')
}
