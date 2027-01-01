// Сообщает Яндексу адреса из карты сайта (протокол IndexNow). Запускать после выкладки: npm run indexnow
const SITE = 'https://www.mangagreen.com'
// Ключ не секрет: тот же файл лежит на сайте и подтверждает, что отправляет его владелец.
const KEY = '925d6622e6588ccd1027c70347acfd9a'

const xml = await (await fetch(`${SITE}/sitemap.xml`)).text()
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'))
if (urlList.length === 0) throw new Error('В карте сайта нет адресов')
const check = await fetch(`${SITE}/${KEY}.txt`)
if ((await check.text()).trim() !== KEY) throw new Error('Файл ключа ещё не на сайте')

const res = await fetch('https://yandex.com/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
})
console.log(`Отправлено адресов: ${urlList.length}. Ответ Яндекса: ${res.status} ${(await res.text()).slice(0, 200)}`)
