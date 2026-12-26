import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { matchPath, useLocation } from 'react-router-dom'

/**
 * Название вкладки для личных страниц. Им не нужны SEO-теги (см. SeoHead), но
 * без этого во вкладке и в истории браузера оставалось название прошлой
 * страницы. Страницы со своим SeoHead сюда не входят.
 */
const TITLES: [path: string, key: string][] = [
  ['/library', 'nav.library'],
  ['/wallet', 'wallet.title'],
  ['/cards', 'artcards.pageTitle'],
  ['/favorites', 'nav.favorites'],
  ['/history', 'nav.history'],
  ['/downloads', 'nav.downloads'],
  ['/settings', 'settings.title'],
  ['/creator', 'creator.home.title'],
  ['/creator/new', 'creator.new.title'],
  ['/creator/:mangaId', 'creator.home.title'],
  ['/admin', 'admin.title'],
  ['/auth', 'auth.login'],
  ['/forgot-password', 'forgotPassword.title'],
  ['/reset-password', 'resetPassword.title'],
]

export default function RouteTitle() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()

  useEffect(() => {
    // Первое совпадение: '/creator/new' стоит раньше '/creator/:mangaId'.
    const found = TITLES.find(([path]) => matchPath(path, pathname))
    if (found) document.title = `${t(found[1])} | MangaGreen`
  }, [pathname, t, i18n.resolvedLanguage])

  return null
}
