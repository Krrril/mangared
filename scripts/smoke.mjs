#!/usr/bin/env node
/*
  Быстрая проверка сайта после слияния или деплоя (правило 6 из WORKFLOW.md).
  Только чтение и запросы без секретов: ничего не создаёт и не меняет.

  Запуск:
    node scripts/smoke.mjs                 проверить прод (главная, sitemap, роботы, закрытые адреса)
    node scripts/smoke.mjs --new           добавить проверки нового движка (форум, отзывы, «Сейчас читают»);
                                           до слияния work/redesign на проде они вернут 404, это нормально
    node scripts/smoke.mjs --base=http://localhost:5173 --api=http://localhost:4001   локально

  Код выхода 0, если все обязательные проверки прошли, иначе 1.
  Если у Render холодный старт, первый запрос к API может идти до минуты: ждём до 70 секунд.
*/

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((a) => a.startsWith('--'))
    .map((a) => {
      const [k, v] = a.slice(2).split('=')
      return [k, v ?? true]
    }),
)
const BASE = String(args.base ?? 'https://www.mangagreen.com').replace(/\/$/, '')
const API = String(args.api ?? 'https://mangared-api.onrender.com').replace(/\/$/, '')
const WITH_NEW = !!args.new

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
const results = []

async function call(url, { method = 'GET', ua, timeoutMs = 20000 } = {}) {
  const started = Date.now()
  try {
    const res = await fetch(url, {
      method,
      headers: ua ? { 'user-agent': ua } : undefined,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })
    const text = await res.text()
    return { status: res.status, text, ms: Date.now() - started, type: res.headers.get('content-type') ?? '' }
  } catch (err) {
    return { status: 0, text: '', ms: Date.now() - started, type: '', error: String(err?.message ?? err) }
  }
}

function record(name, ok, detail, { required = true } = {}) {
  results.push({ name, ok, detail, required })
  const mark = ok ? 'OK ' : required ? 'FAIL' : 'warn'
  console.log(`${mark}  ${name}${detail ? `  (${detail})` : ''}`)
}

async function check(name, url, test, opts = {}) {
  const r = await call(url, opts)
  const verdict = r.status === 0 ? { ok: false, note: r.error } : test(r)
  record(name, verdict.ok, `${r.status} ${r.ms} мс${verdict.note ? ', ' + verdict.note : ''}`, opts)
  return r
}

console.log(`Сайт: ${BASE}\nAPI:  ${API}\n`)

// --- сайт ---
await check('Главная отвечает 200 и это наше приложение', `${BASE}/`, (r) => ({
  ok: r.status === 200 && r.text.includes('id="root"'),
}))
await check('Главная для Googlebot: 200 без капчи и заглушки', `${BASE}/`, (r) => ({
  ok: r.status === 200 && r.text.includes('id="root"') && !/cf-challenge|Just a moment|turnstile/i.test(r.text),
}), { ua: GOOGLEBOT })
await check('/robots.txt', `${BASE}/robots.txt`, (r) => ({
  ok: r.status === 200 && /Sitemap:/i.test(r.text) && !/^Disallow:\s*\/\s*$/m.test(r.text),
  note: /^Disallow:\s*\/\s*$/m.test(r.text) ? 'сайт закрыт от индексации целиком!' : undefined,
}))
const sm = await check('/sitemap.xml', `${BASE}/sitemap.xml`, (r) => {
  const urls = (r.text.match(/<loc>/g) ?? []).length
  return { ok: r.status === 200 && r.text.includes('<urlset') && urls > 5, note: `${urls} адресов` }
})
if (WITH_NEW) {
  record('В sitemap есть /forum', sm.text.includes('/forum'), '', { required: true })
}
await check('/blog открывается', `${BASE}/blog`, (r) => ({ ok: r.status === 200 }), { required: false })
// Старый сайт отдавал 200 на любой адрес («мягкая 404»). Новый (work/redesign) обязан отдавать 404.
await check(
  WITH_NEW ? 'Несуществующий адрес даёт настоящий 404' : 'Несуществующий адрес не даёт 5xx',
  `${BASE}/__smoke_not_found__`,
  (r) => ({ ok: WITH_NEW ? r.status === 404 : r.status < 500 }),
)

// --- API ---
await check('API жив (/health)', `${API}/health`, (r) => {
  let ok = false
  try { ok = JSON.parse(r.text).ok === true } catch { /* не JSON */ }
  return { ok: r.status === 200 && ok, note: r.ms > 8000 ? 'холодный старт Render' : undefined }
}, { timeoutMs: 70000 })

// закрытые адреса без токена/секрета обязаны отвечать 401, а не 200 и не 500
await check('Админка без токена: 401', `${API}/api/admin/users`, (r) => ({ ok: r.status === 401 }))
await check('Админка Telegram без токена: 401', `${API}/api/admin/telegram`, (r) => ({ ok: r.status === 401 }))
await check('Крон подборки без секрета: 401', `${API}/api/internal/telegram-digest`, (r) => ({ ok: r.status === 401 }), { method: 'POST' })
await check('Настройки Premium без токена: 401', `${API}/api/premium/customize`, (r) => ({ ok: r.status === 401 }), { method: 'PATCH' })

// публичное чтение работает без входа
await check('Список работ авторов открыт без входа', `${API}/api/originals/mangas?sort=new`, (r) => ({ ok: r.status === 200 }))

if (WITH_NEW) {
  await check('Нов.: «Сейчас читают» (/api/originals/trending)', `${API}/api/originals/trending`, (r) => ({ ok: r.status === 200 }))
  await check('Нов.: форум (/api/forum/topics)', `${API}/api/forum/topics`, (r) => {
    let ok = false
    try { ok = Array.isArray(JSON.parse(r.text).topics) } catch { /* не JSON */ }
    return { ok: r.status === 200 && ok }
  })
  await check('Нов.: свежие отзывы (/api/reviews/recent)', `${API}/api/reviews/recent`, (r) => ({ ok: r.status === 200 }))
  await check('Нов.: страница статьи блога открывается', `${BASE}/blog/how-to-publish-manga-online`, (r) => ({ ok: r.status === 200 && /<h1/i.test(r.text) }))
  await check('Нов.: настоящий адрес с параметром открывается (200)', `${BASE}/author/__smoke__`, (r) => ({ ok: r.status === 200 }))
  await check('Нов.: страница /forum открывается', `${BASE}/forum`, (r) => ({ ok: r.status === 200 && r.text.includes('id="root"') }))
}

const failed = results.filter((r) => !r.ok && r.required)
const warned = results.filter((r) => !r.ok && !r.required)
console.log(`\nИтого: ${results.length - failed.length - warned.length} из ${results.length} в порядке, ошибок ${failed.length}, предупреждений ${warned.length}.`)
console.log('Это проверка по запросам. Глазами (главная 60 секунд, консоль браузера, обложки /covers/) смотрится отдельно.')
process.exit(failed.length ? 1 : 0)
