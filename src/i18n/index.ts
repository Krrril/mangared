import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import { APP_LANGUAGES } from './languages'

const STORAGE_KEY = 'mangared:lang'
const SUPPORTED_CODES = new Set(APP_LANGUAGES.map((l) => l.code))

/**
 * ?lang=xx в URL — так на конкретный язык страницы ссылаются поисковики
 * (см. hreflang в SeoHead.tsx и middleware.ts) и делятся пользователи.
 * Если параметр есть и валиден, он должен победить сохранённое в
 * localStorage предпочтение — иначе тот, кто перешёл по ссылке на
 * японскую версию, увидит интерфейс на языке своего прошлого визита.
 */
function languageFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  const lang = new URLSearchParams(window.location.search).get('lang')
  return lang && SUPPORTED_CODES.has(lang) ? lang : null
}

/*
  Мультиязычность заложена с самого начала (см. docs/DECISIONS.md).
  ru и en переведены полностью, остальные 8 языков с макета выбора
  языка — рабочие заготовки (структура ключей та же, часть текста пока
  на английском, см. docs/DESIGN_SYSTEM.md про добавление языков).
*/
/*
  Английский (запасной язык) лежит в основном файле сайта, остальные девять
  подгружаются отдельными файлами только когда нужны: выбранный язык грузится
  до первого показа страницы (см. i18nReady и main.tsx), остальные при
  переключении. Так основной файл на ~500 КБ легче, а для человека ничего не
  меняется. Все вызовы i18n.changeLanguage сами сначала догружают язык.
*/
const LOADERS: Record<string, () => Promise<{ default: Record<string, unknown> }>> = {
  ru: () => import('./locales/ru.json'),
  kk: () => import('./locales/kk.json'),
  es: () => import('./locales/es.json'),
  fr: () => import('./locales/fr.json'),
  de: () => import('./locales/de.json'),
  tr: () => import('./locales/tr.json'),
  ko: () => import('./locales/ko.json'),
  zh: () => import('./locales/zh.json'),
  ja: () => import('./locales/ja.json'),
}

const rawSaved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
const savedLanguage = rawSaved && SUPPORTED_CODES.has(rawSaved) ? rawSaved : null
const initialLanguage = languageFromUrl() ?? savedLanguage ?? 'en'

i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

async function ensureLanguage(code: string): Promise<void> {
  if (code === 'en' || i18n.hasResourceBundle(code, 'translation')) return
  const load = LOADERS[code]
  if (!load) return
  const mod = await load()
  i18n.addResourceBundle(code, 'translation', mod.default, true, true)
}

// Любое переключение языка (шапка и т.д.) сначала догружает файл с переводом.
const originalChangeLanguage = i18n.changeLanguage.bind(i18n)
i18n.changeLanguage = async (lng, callback) => {
  if (lng) {
    try {
      await ensureLanguage(lng)
    } catch {
      // нет сети или файл недоступен: остаёмся на запасном английском
    }
  }
  return originalChangeLanguage(lng, callback)
}

i18n.on('languageChanged', (lng) => {
  localStorage.setItem(STORAGE_KEY, lng)
})

/** Резолвится, когда выбранный язык загружен; никогда не отклоняется (при сбое сайт покажется на английском). */
export const i18nReady: Promise<void> =
  initialLanguage === 'en' ? Promise.resolve() : i18n.changeLanguage(initialLanguage).then(
    () => undefined,
    () => undefined,
  )

export default i18n
