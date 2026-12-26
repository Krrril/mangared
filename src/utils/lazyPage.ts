import { lazy, type ComponentType } from 'react'

const RELOAD_KEY = 'mangared:chunk-reload'

/**
 * Страница, которая подгружается при переходе, а не лежит в общем файле сайта.
 * Если после нового деплоя файл страницы с прежним именем уже удалён (у человека
 * открыта старая вкладка), страница один раз перезагружается и берёт свежую
 * версию; при повторной ошибке её увидит ErrorBoundary.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const mod = await load()
      sessionStorage.removeItem(RELOAD_KEY)
      return mod
    } catch (err) {
      if (!sessionStorage.getItem(RELOAD_KEY)) {
        sessionStorage.setItem(RELOAD_KEY, '1')
        window.location.reload()
        return new Promise<never>(() => {})
      }
      throw err
    }
  })
}
