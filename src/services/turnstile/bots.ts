/*
  Роботы поисковиков не проходят капчу при заходе: иначе они проиндексируют
  окно проверки вместо страницы и сайт выпадет из поиска. User-Agent можно
  подделать — это осознанный компромисс: заслон и так только в интерфейсе.
*/
const SEARCH_BOT_RE =
  /googlebot|google-inspectiontool|googleother|adsbot-google|mediapartners-google|chrome-lighthouse|yandex(?:bot|images|mobilebot|accessibilitybot)|yandex\.com\/bots|bingbot|duckduckbot|baiduspider|\byeti\b|naverbot|applebot|slurp|petalbot/i

export function isSearchBot(userAgent: string): boolean {
  return SEARCH_BOT_RE.test(userAgent)
}
