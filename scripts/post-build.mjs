#!/usr/bin/env node
/*
  Шаги после сборки (запускается из npm run build).

  1. Сверка адресов. Сайт одностраничный: раньше ЛЮБОЙ адрес отдавал главную с кодом 200,
     поэтому несуществующие страницы выглядели для поисковиков как настоящие («мягкая 404»).
     Теперь в vercel.json перечислены только настоящие адреса приложения, а остальные
     получают честный 404. Чтобы список не разошёлся с кодом, здесь он сверяется с
     маршрутами из src/app/App.tsx. Добавили маршрут и забыли vercel.json (или наоборот):
     сборка падает, и на сайт ничего не выкатывается.

  2. dist/404.html. Копия главной страницы: Vercel отдаёт её с кодом 404 для неизвестных
     адресов, приложение внутри показывает обычную страницу «не найдено».
*/
import { readFileSync, copyFileSync, existsSync } from 'node:fs'

const appSrc = readFileSync('src/app/App.tsx', 'utf8')
const appPaths = new Set([...appSrc.matchAll(/path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*'))

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'))
const spaPaths = new Set(
  // Список допустимых значений в скобках — ограничение Vercel, в App.tsx его нет.
  (vercel.rewrites ?? []).filter((r) => r.destination === '/index.html').map((r) => r.source.replace(/\([^)]*\)/g, '')),
)

const missingInVercel = [...appPaths].filter((p) => !spaPaths.has(p))
const extraInVercel = [...spaPaths].filter((p) => !appPaths.has(p))

if (missingInVercel.length || extraInVercel.length) {
  console.error('\nОШИБКА: список адресов в vercel.json не совпадает с маршрутами в src/app/App.tsx.')
  if (missingInVercel.length) console.error('  Есть в App.tsx, нет в vercel.json (эти страницы получат 404!):\n   ' + missingInVercel.join('\n   '))
  if (extraInVercel.length) console.error('  Есть в vercel.json, нет в App.tsx:\n   ' + extraInVercel.join('\n   '))
  console.error('\nПравило: каждый <Route path="..."> из App.tsx должен быть строкой {"source": "<тот же path>", "destination": "/index.html"} в rewrites vercel.json.\n')
  process.exit(1)
}

if (!existsSync('dist/index.html')) {
  console.error('ОШИБКА: dist/index.html не найден, сначала нужна сборка.')
  process.exit(1)
}
copyFileSync('dist/index.html', 'dist/404.html')
console.log(`Адреса: ${appPaths.size} маршрутов приложения совпадают с vercel.json. dist/404.html создан.`)
