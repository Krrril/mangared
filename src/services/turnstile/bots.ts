/*
  Роботы, которые не проходят капчу при заходе на сайт: иначе они увидят окно
  проверки вместо страницы (поиск, превью ссылок, проверки скорости и доступности).
  User-Agent можно подделать — это осознанный компромисс: заслон и так только
  в интерфейсе. Шаблоны подобраны так, чтобы люди (в том числе во встроенных
  браузерах приложений и в Яндекс.Браузере) под них не попадали.
*/
const BOT_PATTERNS = [
  // Google: поиск, картинки, инспектор в Search Console, озвучка, PageSpeed/Lighthouse, реклама, ленты
  'googlebot',
  'google-inspectiontool',
  'google-read-aloud',
  'google-site-verification',
  'googleother',
  'apis-google',
  'storebot-google',
  'feedfetcher-google',
  'adsbot-google',
  'mediapartners-google',
  'google page speed',
  'pagespeed',
  'lighthouse',
  // Яндекс: YandexBot, Mobile, Images, Video, Media, Metrika, Direct, Webmaster, Turbo и др. — все с «Yandex» в User-Agent
  'yandex',
  'yadirectfetcher',
  // Другие поисковики
  'bingbot',
  'bingpreview',
  'msnbot',
  'duckduckbot',
  'duckduckgo-favicons-bot',
  'applebot',
  'baiduspider',
  '\\byeti\\b',
  'naverbot',
  'slurp',
  'petalbot',
  // Превью ссылок в мессенджерах и соцсетях
  'telegrambot',
  'facebookexternalhit',
  'facebot',
  'twitterbot',
  'whatsapp/',
  'discordbot',
  'slackbot',
  'slack-imgproxy',
  'linkedinbot',
  'vkshare',
  // Мониторинг доступности
  'uptimerobot',
  'pingdom',
  'statuscake',
  'better uptime',
  'betterstack',
  'site24x7',
  'cron-job\\.org',
] as const

const BOT_RE = new RegExp(BOT_PATTERNS.join('|'), 'i')

export function isSearchBot(userAgent: string): boolean {
  return BOT_RE.test(userAgent)
}
