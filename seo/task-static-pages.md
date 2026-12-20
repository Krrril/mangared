# Задание: страницы, которые поисковик видит без JavaScript

Сейчас сайт — SPA: `middleware.ts` подставляет title и description, а `<body>` приходит пустым. Статей нет, типы манги живут в `/catalog?type=` с canonical на `/catalog`.

Перед работой прочитай `WORKFLOW.md`, `HANDOFF.md`, `vercel.json`, `middleware.ts`, `api/sitemap.ts`. Покажи план и дождись согласия.

## Часть 1. Раздел `/blog`
- Статьи: `content/blog/<slug>.md` с полями `title, description, slug, lang, h1, lead, date, updated, cover, coverAlt`.
- При сборке из них получаются готовые HTML-страницы: `dist/blog/<slug>/index.html` и список `dist/blog/index.html`. Текст статьи лежит в HTML, а не подгружается скриптом.
- Шаблон в стиле сайта (тёмная и светлая тема, шапка со ссылками на каталог). Одна библиотека для Markdown допустима.
- В `<head>`: title, description, canonical, Open Graph, разметка `Article`.
- Статьи в `api/sitemap.ts` (список slug можно генерировать при сборке).
- Ссылка на блог в меню и подвале.

Проверить на preview: отдаёт ли Vercel эти файлы раньше правила `/(.*) → /index.html` из `vercel.json`, с косой чертой в конце и без.

## Часть 2. Отдельные адреса типов
- `/catalog/manga`, `/catalog/manhwa`, `/catalog/manhua`, `/catalog/comic` — тот же каталог с выбранной вкладкой.
- Свои title, description, H1, canonical и короткое вступление из локалей; добавить в `matcher` и `isKnownSeoPath` в `middleware.ts` и в карту сайта.
- H1 и вступление `middleware.ts` должен вставлять в `<body>` готового HTML, а React — не дублировать их.
- Старые `/catalog?type=…` ведут на новые адреса.
- `/catalog` и остальное поведение не ломать.

## Как принять
```
curl -s https://<preview>/blog/<slug> | grep "<h1"
curl -s https://<preview>/catalog/manga | grep "<h1"
curl -s https://<preview>/sitemap.xml | grep -c "/blog/"
```
Заголовок и текст видны без JavaScript, в консоли браузера чисто, каталог и читалка работают на телефоне и компьютере.
