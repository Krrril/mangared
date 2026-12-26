/** Ссылки автора на другие площадки: узнаём площадку по адресу, чтобы не заставлять писать название. */

const PLATFORMS: [hosts: string[], name: string, color: string][] = [
  [['t.me', 'telegram.me'], 'Telegram', '#2aabee'],
  [['vk.com', 'vk.ru'], 'VK', '#0077ff'],
  [['boosty.to'], 'Boosty', '#f15f2c'],
  [['youtube.com', 'youtu.be'], 'YouTube', '#ff0033'],
  [['tiktok.com'], 'TikTok', '#ee1d52'],
  [['instagram.com'], 'Instagram', '#e1306c'],
  [['x.com', 'twitter.com'], 'X', '#71767b'],
  [['discord.gg', 'discord.com'], 'Discord', '#5865f2'],
  [['patreon.com'], 'Patreon', '#ff424d'],
  [['pixiv.net'], 'Pixiv', '#0096fa'],
  [['deviantart.com'], 'DeviantArt', '#05cc47'],
  [['artstation.com'], 'ArtStation', '#13aff0'],
  [['webtoons.com'], 'WEBTOON', '#00d564'],
  [['tapas.io'], 'Tapas', '#ffce00'],
  [['twitch.tv'], 'Twitch', '#9146ff'],
  [['donationalerts.com'], 'DonationAlerts', '#f57d07'],
  [['ko-fi.com'], 'Ko-fi', '#29abe0'],
]

/** «t.me/nick» без https сервер не принял бы: дописываем сами. */
export function normalizeUrl(raw: string): string {
  const url = raw.trim()
  if (!url || /^[a-z][a-z0-9+.-]*:/i.test(url)) return url
  return /^[\p{L}\d-]+(\.[\p{L}\d-]+)+([/?#]|$)/u.test(url) ? `https://${url}` : url
}

function hostOf(url: string): string {
  try {
    return new URL(normalizeUrl(url)).hostname.replace(/^(www|m)\./, '')
  } catch {
    return ''
  }
}

export function platformOf(url: string): { name: string; color: string } | null {
  const host = hostOf(url)
  const found = PLATFORMS.find(([hosts]) => hosts.some((h) => host === h || host.endsWith(`.${h}`)))
  return found ? { name: found[1], color: found[2] } : null
}

/** Название по умолчанию: площадка или адрес сайта. Сервер принимает до 30 знаков. */
export function autoLabel(url: string): string {
  return (platformOf(url)?.name ?? hostOf(url)).slice(0, 30)
}
