# Выдача Google: выводы

Снято 2026-12-20: Google, США, английский, 35 запросов из `seo/queries/start.txt`, топ-10 каждого (`seo/tools/serp.mjs`), заголовки 138 страниц с текстом из 191 адреса (`seo/tools/tags.mjs`). Сырые данные лежат локально в `seo/data/serp/` (в git не входят).

Важно: это выдача, а не спрос. Число поисков в месяц мы не измеряли (нет выгрузки Планировщика Google), поэтому «стоит бороться» ниже оценивает только конкуренцию и тип страниц в топе. Выдача по США; зависит от страны и меняется.

## Кто в топе

| Домен | В скольких запросах из 35 | Что это |
|---|---|---|
| reddit.com | 35 | обсуждения, есть в каждой выдаче |
| facebook.com, instagram.com, quora.com, youtube.com | 5–11 | соцсети и вопросы-ответы |
| cbr.com, screenrant.com, gamerant.com, imdb.com | 7–11 | крупные издания: подборки и объяснения |
| myanimelist.net | 5 | списки «Interest Stacks» |
| crunchyroll.com, viz.com, globalcomix.com, manta.net | 4 | издатели и платформы чтения |
| nypl.org, bookriot.com, kobo.com | 3–4 | библиотеки и книжные: гиды для новичков |
| chapterbrief.net, comistitch.com, domestika.org | 2–4 | небольшие профильные блоги |

Малых сайтов в топе много: у запросов с «best…» по 3–5 небольших блогов. Reddit стоит выше почти везде, его не вытеснить, но он занимает лишь одну строку из десяти.

## Какой тип страницы стоит в топе

| Группа запросов | Тип страницы в топе | Выход для MangaGreen |
|---|---|---|
| read manga / manhwa / manhua online, manga online free | главные и разделы сайтов-читалок (Anime-Planet, Crunchyroll, VIZ, ToonGod, Manta, Asura), плюс Reddit | страницы-разделы: `/catalog/manga` и другие типы. Конкуренция сильная: бренды с большим доверием; у нас нет объёма тайтлов, как у них, и контент MangaDex в индекс не отдаётся |
| read comics / webcomics online (free) | GlobalComix, Hoopla, Marvel, WebComics App | `/catalog/comic`; шанс есть у небольших платформ |
| where to start reading manga, how to read manga/manhwa | гиды библиотек (NYPL), издания, Reddit | статья-гид; в топе видны даже библиотеки и школы, то есть планка по авторитету не космическая |
| manga vs manhwa vs manhua, what is manhwa/manhua | статьи с ответом сразу: Medium, CBR, wikiHow, BookBaby, Wikipedia | статья; интент «объясни», в топе 5–8 статей, но контент почти однотипный |
| best completed manhwa, best manhwa for beginners, best romance/fantasy/isekai manhwa, best short manga | подборки-списки (CBR, Screen Rant, MAL, Chapterbrief, Gamerant) | подборки; много конкурентов, но 1–3 места занимают небольшие блоги |
| publish your manga / webcomic online, where to post your comic, best platforms for webcomic creators | гиды и обзоры платформ (Reedsy, Domestika, Comistitch, Clip Studio), ответы Reddit/Quora, страницы самих платформ | статья «где публиковать мангу/веб-комикс» и страница `/become-author`; здесь у сайта свой продукт |
| mangadex alternative, webtoon alternative, manga reader website | Reddit, обзоры альтернатив, приложения | сомнительно: запросы про пиратские альтернативы и мобильные приложения |

## За что бороться, а за что нет

**Реалистично и полезно (приоритет):**
1. **Для авторов**: `publish your manga online`, `where to publish your manga for free`, `how to publish a webcomic`, `where to post your comic online`, `publish manhwa online`. Тема продукта: Originals позволяет публиковать бесплатно. Тип в топе — статьи-гиды и обзоры платформ; их пишут небольшие сайты. Это самый осмысленный кандидат на первую статью, потому что читатель сразу приводит к действию (`/become-author`).
2. **Новичкам**: `where to start reading manga`, `how to read manhwa`, `manga vs manhwa vs manhua`, `what is manhwa`, `what is manhua`. Тип страницы совпадает со статьёй; объём текста у конкурентов небольшой (см. ниже). Конкуренты известные (CBR, Crunchyroll), но выдача разнородная.
3. **Подборки малого размера**: `best completed manhwa`, `best isekai manhwa`, `short manga series`. Хороши как статьи, если опираться на своих авторов и данные каталога, а не пересказывать чужие списки. Права: сюжеты подробно не пересказывать (`seo/project-rules.md`).

**Разделы каталога (`/catalog/manga` и др.):** запросы `read X online` занимают крупные читалки. Шанс низкий; страницы делаем, но их позиции не обещаем. Единственный тип, где конкуренты слабее, — `read comics online free` / `read webcomics online`, где в топе ещё и небольшие сайты.

**Не бороться:**
- `mangadex alternative`, `webtoon alternative`, `manga reader website`: выдача про пиратские сайты и приложения, это другой интент и репутационный риск.
- `best manga to read online`, `best webtoons to read`: перегружены (VIZ, Reedsy, CBR, Screen Rant, Reddit) и не про наш продукт.
- `difference between manga and comics`: низкая связь с продуктом, выдача из вопросов и форумов.

## Что у конкурентов и чего нет (по 135 страницам с текстом)

- Объём текста: нижняя четверть около 900 слов, медиана около 1 800, верхняя четверть около 2 800. Подборки CBR — порядка 1 100–2 200 слов, гид по платформам для авторов (Comistitch) — свыше 4 600.
- Структура гидов: быстрый ответ в начале, потом разделы по вопросам; в обзорах платформ — таблица «платформа / формат / выплаты / права» и раздел «какую выбрать».
- Общие темы по 138 страницам почти не дают сигнала: в списке `seo/data/serp/tags-us-en.terms.txt` в основном служебные слова сайтов (terms, privacy, contact). Для выводов по содержанию читать заголовки H2 конкурентов, а не этот список.
- Чего не хватает у конкурентов в гидах для авторов: сравнение с условиями «публикация без издателя», бесплатная публикация, права автора на работу, формат загрузки страниц. Всё это у нас есть как продукт, но факты нужно брать из правил сайта (`/publishing-rules`, `/terms`), а не придумывать.

## Ограничения этого анализа

- Нет данных о числе поисков: запросов Планировщика Google не загружали. Пока нельзя сказать, какой из запросов крупнее другого.
- Только США и английский. Для других стран выдача другая.
- 53 из 191 страниц не удалось разобрать (защита от ботов или пустой HTML без JavaScript); их заголовки не учтены.
- Топ-10 одного дня; позиции плавают.
