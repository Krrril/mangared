# Факт-чек: how-to-publish-manga-online

Дата: 2026-12-20. Итог: 12 фактов о MangaGreen подтверждены по коду и локалям репозитория; фактов о чужих сервисах в статье нет; не проверено: ничего, что влияло бы на вывод. Источники — файлы репозитория на коммите ветки `work/seo`.

| Факт дословно | Вердикт | Источник |
|---|---|---|
| MangaGreen accepts JPEG, PNG and WebP | Подтверждено | `server/src/routes/upload.ts`: `ALLOWED_MIME_TYPES` = image/jpeg, image/png, image/webp |
| up to 10 MB per file | Подтверждено | `upload.ts`: `MAX_FILE_SIZE = 10 * 1024 * 1024` |
| up to 300 pages in one chapter | Подтверждено | `server/src/routes/originals.ts`: `pages: z.array(...).min(1).max(300)` |
| description at least 10 characters and no more than 5,000 | Подтверждено | `originals.ts`: `description: z.string().trim().min(10).max(5000)` |
| pick at least one genre and up to ten | Подтверждено | `originals.ts`: `genres: ...min(1).max(10)`; форма: «Choose at least one genre» |
| You can add [a cover] when you create the work | Подтверждено | `en.json` `creator.new.coverLabel`; форма создания |
| You choose 6+, 12+ or 16+. Content rated 18+ is not allowed | Подтверждено | `en.json` `ageRating` (6+, 12+, 16+, 18+); `legal.rules.s2p1`: 18+ completely prohibited |
| language chosen once and cannot be changed later; other languages can be added to each chapter | Подтверждено | `en.json` `creator.new.primaryLanguageHint` |
| four steps: account (email+password or Google), new work, chapters, submit for review | Подтверждено | `en.json` `publishGuide.step1–4` |
| content type manga, manhwa or comic; tick the box confirming rights and accept the rules | Подтверждено | `creator.contentType`, `creator.new.agreeText`, enum `MangaContentType` в `schema.prisma` |
| at least one chapter before submitting | Подтверждено | `originals.ts`, `/mine/:id/submit`: без главы отказ «Добавьте хотя бы одну главу» |
| publishing rules (original content only; permission; plagiarism; title removed, author may be blocked; 18+ banned; hate/extremism/law; moderation may precede catalog; complaints; removal without notice) | Подтверждено | `legal.rules.s1p1–s5p2` в `en.json` |
| rights are not transferred; site uses pages only so visitors can read them | Подтверждено | `legal.terms.s1p1–s1p2` |
| edit title/description/cover/genres only in draft or rejected; new chapters any time; delete any time, irreversible, pages erased | Подтверждено | `legal.terms.s2p1–s2p2` |
| public profile with follower count and read stats; links to social and donation pages | Подтверждено | `publishGuide.benefit3`, `benefit4` |

Мнения и советы (нумерация файлов, критерии выбора площадки, «некоторые сайты просят эксклюзивность», «площадки могут удалять работу») — общие рекомендации, фактами о конкретных сервисах не являются и не проверялись.
Замечание: правила написаны на английском в локали; текст статьи пересказывает их близко к исходнику, без копирования целых абзацев.
