import { Router } from 'express'
import { z } from 'zod'
import type { AgeRating } from '@prisma/client'
import { prisma } from '../db.js'
import { canReadChapter } from '../services/wallet.js'
import { requireAuth, optionalAuth } from '../middleware/auth.js'
import { verifyToken } from '../utils/jwt.js'
import { AGE_RATINGS } from '../constants/ageRating.js'
import { CURATED_GENRE_SLUGS } from '../constants/genres.js'
import { HEARD_FROM_OPTIONS } from '../constants/heardFrom.js'
import { enqueueOriginalChapter } from '../services/telegramPosts.js'
import { notifyNewChapter } from '../services/chapterNotice.js'
import { IdentityError, changeName, lookupAuthorUsername, suggestUniqueUsername } from '../services/identity.js'
import { deleteFile } from '../services/storage.js'
import { refundRemoved } from '../services/wallet.js'
import { getCategoryImages } from '../services/categoryImages.js'
import { displayCovers } from '../services/covers.js'
import { APP_LANGUAGE_CODES, orderLanguages } from '../constants/languages.js'
import { isPremiumActive, visibleFrame } from '../constants/premium.js'
import { isAvatarPresetPath } from '../constants/avatarPresets.js'

/** req.userId уже проверен (см. optionalAuth) — просто смотрим isAdmin в базе, без 401/403 (используется на публичных роутах для превью админом). */
async function isRequesterAdmin(userId: string | undefined): Promise<boolean> {
  if (!userId) return false
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true } })
  return !!user?.isAdmin
}

export const originalsRouter = Router()

/*
  "Originals" — авторская манга/манхва, которую пользователи публикуют
  сами (в отличие от каталога MangaDex выше — тот только проксируется,
  этот контент реально хранится в нашей базе + R2). requireAuth стоит
  точечно на каждом private-роуте, не на весь router — каталог и
  профили авторов должны быть доступны без входа.
*/

// Экспортируется для routes/auth.ts — при регистрации через Google/Яндекс
// (без формы с выбором ника) и для старых пользователей без профиля ник
// выдаётся одним и тем же способом: транслитерация имени, только латиница/
// цифры/подчёркивание, 3–20 символов, не зарезервированное слово и не занят
// (см. services/identity.ts). Потом его можно изменить в настройках профиля.
export async function ensureUniqueUsername(base: string): Promise<string> {
  return suggestUniqueUsername(base)
}

async function getOrCreateAuthorProfile(userId: string) {
  const existing = await prisma.authorProfile.findUnique({ where: { userId }, include: { user: { select: PREMIUM_USER_SELECT } } })
  if (existing) return existing

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
  const username = await ensureUniqueUsername(user.name || user.email.split('@')[0])
  return prisma.authorProfile.create({
    data: { userId, username, displayName: user.name },
    include: { user: { select: PREMIUM_USER_SELECT } },
  })
}

interface SocialLink {
  label: string
  url: string
}

// Поля User, нужные, чтобы отрисовать Premium-оформление (корона, рамка
// аватара, акцент) — см. server/src/constants/premium.ts. Общий select,
// чтобы не повторять один и тот же объект в каждом include.
export const PREMIUM_USER_SELECT = {
  isAdmin: true,
  premiumUntil: true,
  avatarFrame: true,
  ownedFrames: true,
  accentColor: true,
  profileTheme: true,
} as const

function publicAuthor(a: {
  id: string
  username: string
  displayName: string
  bio: string | null
  avatarUrl: string | null
  boostyUrl: string | null
  socialLinks: unknown
  followersCount: number
  user?: { isAdmin: boolean; premiumUntil: Date | null; avatarFrame: string | null; ownedFrames?: string[]; accentColor: string | null; profileTheme?: string | null } | null
}) {
  return {
    id: a.id,
    username: a.username,
    displayName: a.displayName,
    bio: a.bio,
    avatarUrl: a.avatarUrl,
    boostyUrl: a.boostyUrl,
    socialLinks: (Array.isArray(a.socialLinks) ? a.socialLinks : []) as SocialLink[],
    followersCount: a.followersCount,
    ...publicPremiumFields(a.user),
  }
}

/**
 * Корона + рамка/акцент напоказ ТОЛЬКО пока Premium активен (см.
 * schema.prisma — при истечении поля на User не стираются, чтобы при
 * продлении оформление вернулось само, но посторонним показывать
 * просроченный выбор не нужно: "не применяется", а не "видно всем как
 * будто он ещё платит"). Свой собственный кабинет (routes/auth.ts,
 * /api/premium/me) — другое дело, там нужны сырые значения даже
 * неактивными, чтобы владелец видел, что сохранено.
 */
function publicPremiumFields(
  user?: { isAdmin: boolean; premiumUntil: Date | null; avatarFrame: string | null; ownedFrames?: string[]; accentColor: string | null; profileTheme?: string | null } | null,
) {
  const isPremium = isPremiumActive(user)
  return {
    isPremium,
    avatarFrame: visibleFrame(user),
    accentColor: isPremium ? (user?.accentColor ?? null) : null,
    profileTheme: isPremium ? (user?.profileTheme ?? null) : null,
  }
}

/** Просмотры/лайки батчем для списка id — см. TitleStats в schema.prisma. Отсутствующая запись = ещё не было ни одного просмотра/лайка. */
async function titleStatsById(mangaIds: string[]): Promise<Map<string, { viewsCount: number; favoritesCount: number }>> {
  const rows = await prisma.titleStats.findMany({ where: { mangaId: { in: mangaIds } } })
  const byId = new Map(rows.map((r) => [r.mangaId, { viewsCount: r.viewsCount, favoritesCount: r.favoritesCount }]))
  for (const id of mangaIds) if (!byId.has(id)) byId.set(id, { viewsCount: 0, favoritesCount: 0 })
  return byId
}

/**
 * Языки тайтлов батчем: основной язык + языки переводов, которые есть хотя
 * бы у одной его главы (см. ChapterTranslation в schema.prisma). Основной
 * язык всегда первый — по нему фронтенд выбирает язык по умолчанию.
 */
async function languagesByManga(mangas: { id: string; primaryLanguage: string }[]): Promise<Map<string, string[]>> {
  const ids = mangas.map((m) => m.id)
  const rows = ids.length
    ? await prisma.chapterTranslation.findMany({
        where: { chapter: { mangaId: { in: ids } } },
        select: { language: true, chapter: { select: { mangaId: true } } },
      })
    : []
  const extra = new Map<string, Set<string>>()
  for (const r of rows) {
    const set = extra.get(r.chapter.mangaId) ?? new Set<string>()
    set.add(r.language)
    extra.set(r.chapter.mangaId, set)
  }
  return new Map(mangas.map((m) => [m.id, orderLanguages(m.primaryLanguage, extra.get(m.id) ?? [])]))
}

/**
 * Оценка работы для карточки: доля лайков среди всех реакций на тайтл целиком, в шкале 0..10
 * (как на странице работы). Меньше трёх голосов оценку не показываем: одна реакция даёт 10.0 или 0.0 и вводит в заблуждение.
 */
const MIN_VOTES_FOR_RATING = 3
async function ratingById(mangaIds: string[]): Promise<Map<string, { rating: number | null; votes: number }>> {
  const out = new Map<string, { rating: number | null; votes: number }>(mangaIds.map((id) => [id, { rating: null, votes: 0 }]))
  if (mangaIds.length === 0) return out
  const rows = await prisma.reaction.groupBy({ by: ['mangaId', 'type'], where: { mangaId: { in: mangaIds }, chapterId: '' }, _count: { _all: true } })
  const likes = new Map<string, number>()
  const total = new Map<string, number>()
  for (const r of rows) {
    total.set(r.mangaId, (total.get(r.mangaId) ?? 0) + r._count._all)
    if (r.type === 'like') likes.set(r.mangaId, r._count._all)
  }
  for (const [id, votes] of total) {
    out.set(id, { rating: votes >= MIN_VOTES_FOR_RATING ? Math.round(((likes.get(id) ?? 0) / votes) * 100) / 10 : null, votes })
  }
  return out
}

// --- Каталог (публичный, только опубликованные) ---

// genre/ageRating — списки через запятую (см. OriginalsCatalog.tsx/Search.tsx):
// любое совпадение хотя бы по одному значению (OR), не по всем сразу —
// обычная семантика фильтра "показать эти жанры" в каталогах.
const catalogQuerySchema = z.object({
  sort: z.enum(['new', 'popular']).optional().default('new'),
  genre: z.string().trim().optional(),
  ageRating: z.string().trim().optional(),
  contentType: z.enum(['manga', 'manhwa', 'comic']).optional(),
})

originalsRouter.get('/mangas', async (req, res) => {
  const parsed = catalogQuerySchema.safeParse(req.query)
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные параметры запроса' })
    return
  }
  const { sort, genre, ageRating, contentType } = parsed.data
  const genreList = genre ? genre.split(',').map((g) => g.trim()).filter(Boolean) : undefined
  // Мусорные значения в query (не из AGE_RATINGS) просто отфильтровываются —
  // не 400, чтобы битая ссылка на фильтр не роняла всю страницу каталога.
  const ageRatingList = ageRating
    ? ageRating.split(',').map((r) => r.trim()).filter((r): r is AgeRating => (AGE_RATINGS as readonly string[]).includes(r))
    : undefined

  const mangas = await prisma.userManga.findMany({
    where: {
      status: 'published',
      genres: genreList ? { hasSome: genreList } : undefined,
      ageRating: ageRatingList && ageRatingList.length > 0 ? { in: ageRatingList } : undefined,
      contentType,
    },
    include: { author: { include: { user: { select: PREMIUM_USER_SELECT } } }, _count: { select: { chapters: true } } },
    // "new" — по updatedAt, не createdAt: черновик мог пролежать месяцами
    // до модерации, дата его создания не отражает, когда он реально стал
    // виден в каталоге (approve — это тоже update, см. routes/admin.ts).
    orderBy: sort === 'popular' ? [{ author: { followersCount: 'desc' } }, { updatedAt: 'desc' }] : { updatedAt: 'desc' },
  })

  const stats = await titleStatsById(mangas.map((m) => m.id))
  const ratings = await ratingById(mangas.map((m) => m.id))
  const languages = await languagesByManga(mangas)
  const covers = await displayCovers(mangas)

  res.json(
    mangas.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      primaryLanguage: m.primaryLanguage,
      languages: languages.get(m.id),
      coverUrl: covers.get(m.id),
      genres: m.genres,
      contentType: m.contentType,
      ageRating: m.ageRating,
      chaptersCount: m._count.chapters,
      // Год для карточки каталога (/catalog) — год появления тайтла на сайте.
      createdAt: m.createdAt,
      author: publicAuthor(m.author),
      ...stats.get(m.id),
      ...ratings.get(m.id),
    })),
  )
})

/**
 * «Сейчас читают»: какие работы авторов открывали за последние трое суток. Считается по сырым просмотрам глав
 * (ChapterView), миграций не нужно. Публично, без личных данных: только id работы и число просмотров.
 */
const TRENDING_WINDOW_MS = 72 * 3600 * 1000
originalsRouter.get('/trending', async (_req, res) => {
  const since = new Date(Date.now() - TRENDING_WINDOW_MS)
  const rows = await prisma.chapterView.groupBy({
    by: ['mangaId'],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
    orderBy: { _count: { mangaId: 'desc' } },
    take: 60,
  })
  const published = await prisma.userManga.findMany({
    where: { id: { in: rows.map((r) => r.mangaId) }, status: 'published' },
    select: { id: true },
  })
  const ok = new Set(published.map((m) => m.id))
  res.set('Cache-Control', 'public, max-age=120')
  res.json(rows.filter((r) => ok.has(r.mangaId)).slice(0, 20).map((r) => ({ mangaId: r.mangaId, views: r._count._all })))
})

/**
 * «Новые главы»: тайтлы по времени последней главы, по строке на тайтл. В пачку
 * входят главы за сутки до последней, чтобы массовая загрузка не заняла всю ленту.
 */
const CHAPTER_BATCH_MS = 24 * 3600 * 1000
originalsRouter.get('/updates', async (req, res) => {
  const limit = Math.min(Math.max(Math.trunc(Number(req.query.limit)) || 12, 1), 50)
  const latest = await prisma.chapter.groupBy({
    by: ['mangaId'],
    where: { manga: { status: 'published' } },
    _max: { publishedAt: true },
    orderBy: { _max: { publishedAt: 'desc' } },
    take: limit,
  })
  res.set('Cache-Control', 'public, max-age=60')
  if (latest.length === 0) {
    res.json([])
    return
  }
  const [chapters, mangas] = await Promise.all([
    prisma.chapter.findMany({
      where: { OR: latest.map((l) => ({ mangaId: l.mangaId, publishedAt: { gte: new Date(l._max.publishedAt!.getTime() - CHAPTER_BATCH_MS) } })) },
      select: { mangaId: true, number: true, priceCoins: true },
    }),
    prisma.userManga.findMany({
      where: { id: { in: latest.map((l) => l.mangaId) } },
      include: { author: { include: { user: { select: PREMIUM_USER_SELECT } } } },
    }),
  ])
  const byId = new Map(mangas.map((m) => [m.id, m]))
  const covers = await displayCovers(mangas)
  res.json(
    latest.flatMap((l) => {
      const m = byId.get(l.mangaId)
      const batch = chapters.filter((c) => c.mangaId === l.mangaId)
      if (!m || batch.length === 0) return []
      const numbers = batch.map((c) => c.number)
      return [
        {
          mangaId: m.id,
          title: m.title,
          coverUrl: covers.get(m.id),
          author: publicAuthor(m.author),
          from: Math.min(...numbers),
          to: Math.max(...numbers),
          count: batch.length,
          paid: batch.filter((c) => c.priceCoins > 0).length,
          latestAt: l._max.publishedAt!.toISOString(),
        },
      ]
    }),
  )
})

/** Курируемый список жанров (см. constants/genres.ts) — для фильтра в /originals и /search (см. фронтенд). Статический, не зависит от того, что уже реально опубликовано, — так фильтр остаётся стабильным набором при пустом/малом каталоге. */
originalsRouter.get('/genres', async (_req, res) => {
  res.json(CURATED_GENRE_SLUGS)
})

/** Обложка самого популярного тайтла на жанр (MangaDex + Originals), для карточек категорий (см. services/categoryImages.ts). Кэшируется на сутки там же. */
originalsRouter.get('/category-images', async (_req, res) => {
  const images = await getCategoryImages()
  res.json(images)
})

// optionalAuth — не блокирует гостей, но если пришёл валидный токен
// админа, позволяет превью тайтла/главы в любом статусе (не только
// published), см. "Просмотр как читатель" в docs/ARCHITECTURE.md.
originalsRouter.get('/mangas/:id', optionalAuth, async (req, res) => {
  const manga = await prisma.userManga.findUnique({
    where: { id: req.params.id },
    include: {
      author: { include: { user: { select: PREMIUM_USER_SELECT } } },
      chapters: { orderBy: { number: 'asc' }, select: { id: true, number: true, title: true, publishedAt: true, priceCoins: true, translations: { select: { language: true } } } },
    },
  })

  if (!manga || (manga.status !== 'published' && !(await isRequesterAdmin(req.userId)))) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }

  const stats = (await titleStatsById([manga.id])).get(manga.id)!
  const paidIds = manga.chapters.filter((c) => c.priceCoins > 0).map((c) => c.id)
  const unlockedIds = new Set(
    req.userId && paidIds.length
      ? (await prisma.chapterUnlock.findMany({ where: { userId: req.userId, chapterId: { in: paidIds } }, select: { chapterId: true } })).map((u) => u.chapterId)
      : [],
  )

  res.json({
    id: manga.id,
    title: manga.title,
    description: manga.description,
    coverUrl: (await displayCovers([manga])).get(manga.id),
    genres: manga.genres,
    contentType: manga.contentType,
    ageRating: manga.ageRating,
    // Статус нужен фронту только чтобы показать баннер "предпросмотр
    // черновика/на модерации/отклонён" админу — для гостя тут всегда
    // 'published' (иначе запрос выше уже вернул бы 404).
    status: manga.status,
    author: publicAuthor(manga.author),
    primaryLanguage: manga.primaryLanguage,
    // Языки тайтла = основной + языки, которые есть у его глав; у каждой
    // главы — свой список (основной + её переводы), по нему фронтенд
    // фильтрует список глав под выбранный язык чтения.
    languages: orderLanguages(
      manga.primaryLanguage,
      manga.chapters.flatMap((c) => c.translations.map((t) => t.language)),
    ),
    chapters: manga.chapters.map(({ translations, ...c }) => ({
      ...c,
      unlocked: unlockedIds.has(c.id),
      languages: orderLanguages(manga.primaryLanguage, translations.map((t) => t.language)),
    })),
    ...stats,
  })
})

originalsRouter.get('/mangas/:id/chapters/:chapterId', optionalAuth, async (req, res) => {
  const chapter = await prisma.chapter.findUnique({
    where: { id: req.params.chapterId },
    include: { manga: true, translations: true },
  })

  if (!chapter || chapter.mangaId !== req.params.id || (chapter.manga.status !== 'published' && !(await isRequesterAdmin(req.userId)))) {
    res.status(404).json({ error: 'Глава не найдена' })
    return
  }

  // Счётчик прочтений засчитывается отдельным явным вызовом с фронтенда
  // (см. POST /api/stats/view, Reader.tsx) — там же дедупликация "не чаще
  // раза в день на пользователя+главу", здесь её не было (см. DECISIONS.md).

  // ?read=xx — язык версии главы. Если такой версии нет (битая ссылка,
  // язык убрали) — отдаём основную и честно сообщаем язык в ответе.
  const wanted = typeof req.query.read === 'string' ? req.query.read : chapter.manga.primaryLanguage
  const translation = wanted !== chapter.manga.primaryLanguage ? chapter.translations.find((t) => t.language === wanted) : undefined

  // Платная глава без покупки: всё, кроме страниц.
  const locked = !(await canReadChapter(req.userId, chapter))
  if (chapter.priceCoins > 0) res.set('Cache-Control', 'private, no-store')

  res.json({
    id: chapter.id,
    mangaId: chapter.mangaId,
    number: chapter.number,
    title: chapter.title,
    pages: locked ? [] : translation ? translation.pages : chapter.pages,
    priceCoins: chapter.priceCoins,
    locked,
    language: translation ? translation.language : chapter.manga.primaryLanguage,
    languages: orderLanguages(chapter.manga.primaryLanguage, chapter.translations.map((t) => t.language)),
    contentType: chapter.manga.contentType,
  })
})

// --- Авторская студия (свои тайтлы, любой статус) ---

// Как связаться с автором: Telegram (@ник), почта и т.п. Не ссылка, поэтому без проверки схемы.
const contactField = z.string().trim().min(3, 'Укажите контакт: Telegram или почту').max(200)

const createMangaSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10).max(5000),
  coverUrl: z.string().url().optional(),
  // Курируемый список (см. constants/genres.ts) — минимум 1, не свободный
  // текст (см. задачу про фидбек от Siva, "жанры вводились в разнобой").
  genres: z.array(z.enum(CURATED_GENRE_SLUGS)).min(1).max(10),
  contentType: z.enum(['manga', 'manhwa', 'comic']),
  // Основной язык — обязателен при создании (язык страниц глав), потом не
  // меняется (см. updateMangaSchema): иначе уже загруженные страницы
  // оказались бы "на другом языке".
  primaryLanguage: z.enum(APP_LANGUAGE_CODES, { errorMap: () => ({ message: 'Выберите основной язык тайтла' }) }),
  // 'unrated' сюда намеренно не входит (см. constants/ageRating.ts) —
  // это служебное значение только для тайтлов до введения поля, автор
  // не может ни выбрать его при создании, ни вернуться в него правкой.
  ageRating: z.enum(AGE_RATINGS),
  agreedToRules: z.literal(true, { errorMap: () => ({ message: 'Нужно принять правила публикации' }) }),
  // Необязательный вопрос "Как вы о нас узнали?" — пишется в профиль автора
  // один раз (см. ниже), к самому тайтлу не относится.
  heardFrom: z.enum(HEARD_FROM_OPTIONS).optional(),
  // Контакт для связи (приватный, см. AuthorProfile.contact): сохраняется в профиль, если там ещё пусто.
  contact: contactField.optional(),
})

originalsRouter.post('/mangas', requireAuth, async (req, res) => {
  const parsed = createMangaSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const author = await getOrCreateAuthorProfile(req.userId!)
  const { agreedToRules: _agreedToRules, heardFrom, contact, ...data } = parsed.data
  if (contact && !author.contact) {
    await prisma.authorProfile.update({ where: { id: author.id }, data: { contact } })
  }

  // Ответ записываем только если автор ещё не отвечал — повторная
  // публикация с другим ответом не перезаписывает первый.
  if (heardFrom && !author.heardFrom) {
    await prisma.authorProfile.update({ where: { id: author.id }, data: { heardFrom, heardFromAt: new Date() } })
  }

  const manga = await prisma.userManga.create({
    data: { ...data, authorId: author.id, status: 'draft', rulesAgreedAt: new Date() },
  })

  res.status(201).json(manga)
})

originalsRouter.get('/mine', requireAuth, async (req, res) => {
  const author = await prisma.authorProfile.findUnique({ where: { userId: req.userId } })
  if (!author) {
    res.json([])
    return
  }

  const mangas = await prisma.userManga.findMany({
    where: { authorId: author.id },
    include: { _count: { select: { chapters: true } } },
    orderBy: { updatedAt: 'desc' },
  })
  const stats = await titleStatsById(mangas.map((m) => m.id))

  res.json(mangas.map((m) => ({ ...m, chaptersCount: m._count.chapters, ...stats.get(m.id) })))
})

async function loadOwnManga(userId: string, mangaId: string) {
  const manga = await prisma.userManga.findUnique({
    where: { id: mangaId },
    include: {
      author: true,
      chapters: {
        orderBy: { number: 'asc' },
        include: { translations: { orderBy: { createdAt: 'asc' }, select: { id: true, language: true, pages: true } } },
      },
    },
  })
  if (!manga || manga.author.userId !== userId) return null
  return manga
}

originalsRouter.get('/mine/:id', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }
  const stats = (await titleStatsById([manga.id])).get(manga.id)!
  // Последняя заявка на смену обложки (любого статуса) — чтобы автор видел
  // Pending/Approved/Rejected в своей студии (см. задачу). null, если ни
  // разу не предлагал новую обложку.
  const latestCoverRequest = await prisma.coverChangeRequest.findFirst({
    where: { mangaId: manga.id },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ ...manga, ...stats, latestCoverRequest })
})

/**
 * Смена обложки уже опубликованного тайтла — через повторную модерацию,
 * не напрямую (см. schema.prisma, CoverChangeRequest, комментарий там же
 * объясняет, почему это отдельная сущность, а не поле на UserManga).
 * Только для published: черновик/отклонённый/на модерации тайтл автор и
 * так может редактировать напрямую (см. PATCH /mine/:id выше) — этот
 * эндпоинт специально для контента, УЖЕ прошедшего модерацию.
 */
const coverRequestSchema = z.object({ coverUrl: z.string().url() })

originalsRouter.post('/mine/:id/cover-request', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }
  if (manga.status !== 'published') {
    res.status(409).json({ error: 'Сменить обложку через модерацию можно только у опубликованного тайтла' })
    return
  }

  const parsed = coverRequestSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const existingPending = await prisma.coverChangeRequest.findFirst({
    where: { mangaId: manga.id, status: 'pending' },
  })
  if (existingPending) {
    res.status(409).json({ error: 'У этого тайтла уже есть заявка на смену обложки на рассмотрении' })
    return
  }

  const request = await prisma.coverChangeRequest.create({
    data: { mangaId: manga.id, oldCoverUrl: manga.coverUrl, newCoverUrl: parsed.data.coverUrl, status: 'pending' },
  })
  res.status(201).json(request)
})

// Экспортируется для переиспользования в routes/admin.ts — редактирование
// метаданных тайтла администратором использует ту же схему валидации.
export const updateMangaSchema = createMangaSchema.omit({ agreedToRules: true, primaryLanguage: true, heardFrom: true }).partial()

originalsRouter.patch('/mine/:id', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }
  if (manga.status === 'pending' || manga.status === 'published') {
    res.status(409).json({ error: 'Нельзя редактировать тайтл на модерации или уже опубликованный' })
    return
  }

  const parsed = updateMangaSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const updated = await prisma.userManga.update({ where: { id: manga.id }, data: parsed.data })
  res.json(updated)
})

const updateClassificationSchema = z.object({
  genres: z.array(z.enum(CURATED_GENRE_SLUGS)).min(1).max(10),
  ageRating: z.enum(AGE_RATINGS),
})

/**
 * Жанры/рейтинг — отдельный от PATCH /mine/:id выше эндпоинт БЕЗ
 * ограничения по статусу (в отличие от title/description/cover/contentType,
 * которые нельзя менять после отправки на модерацию — см. PATCH выше).
 * Жанр и возрастной рейтинг — не содержание тайтла, а его классификация;
 * менять их у уже опубликованной работы не требует повторной модерации
 * и не является способом "подменить" одобренный контент. Без этого
 * эндпоинта автор вообще не мог поправить возрастной рейтинг/жанры уже
 * опубликованного тайтла — см. баг-репорт Siva ("поля не отображаются
 * при редактировании") — раньше единственная форма для этого была
 * жёстко привязана к status==='draft'||'rejected' (см. MangaDetail.tsx).
 */
originalsRouter.patch('/mine/:id/classification', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }

  const parsed = updateClassificationSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const updated = await prisma.userManga.update({ where: { id: manga.id }, data: parsed.data })
  res.json(updated)
})

// Автор может удалить свою публикацию в любой момент, независимо от
// статуса (черновик/на модерации/опубликован/отклонён) — в отличие от
// PATCH выше, здесь нет ограничения по статусу: "удалить и передумать"
// проще, чем "отредактировать и передумать" (см. публичный текст
// пользовательского соглашения, /terms).
originalsRouter.delete('/mine/:id', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }
  await prisma.$transaction(
    async (tx) => {
      await refundRemoved(tx, { chapterIds: manga.chapters.map((c) => c.id), note: manga.title })
      await tx.userManga.delete({ where: { id: manga.id } })
    },
    { timeout: 30_000 },
  )
  res.json({ ok: true })
})

originalsRouter.post('/mine/:id/submit', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }
  if (manga.status !== 'draft' && manga.status !== 'rejected') {
    res.status(409).json({ error: 'Отправить на модерацию можно только черновик или отклонённый тайтл' })
    return
  }
  if (manga.chapters.length === 0) {
    res.status(400).json({ error: 'Добавьте хотя бы одну главу перед отправкой на модерацию' })
    return
  }

  const updated = await prisma.userManga.update({ where: { id: manga.id }, data: { status: 'pending' } })
  res.json(updated)
})

const createChapterSchema = z.object({
  number: z.number().positive(),
  title: z.string().trim().max(200).optional(),
  pages: z.array(z.string().url()).min(1).max(300),
})

originalsRouter.post('/mine/:id/chapters', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }

  const parsed = createChapterSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const existing = await prisma.chapter.findUnique({
    where: { mangaId_number: { mangaId: manga.id, number: parsed.data.number } },
  })
  if (existing) {
    res.status(409).json({ error: `Глава ${parsed.data.number} уже существует` })
    return
  }

  const chapter = await prisma.chapter.create({ data: { ...parsed.data, mangaId: manga.id } })
  // Для одобренных тайтлов — в очередь постов Telegram (пачки склеиваются, см. telegramPosts.ts).
  enqueueOriginalChapter(chapter.id, manga.id)
  notifyNewChapter(manga.id)
  res.status(201).json(chapter)
})

const updateChapterPagesSchema = z.object({
  pages: z.array(z.string().url()).min(1).max(300),
  // null — сбросить на дефолт (первая страница главы), отсутствие поля —
  // не трогать (на случай будущих вызовов этого эндпоинта без миниатюры,
  // хотя сам фронт сейчас всегда шлёт оба поля вместе одной формой).
  feedThumbnailUrl: z.string().url().nullable().optional(),
})

/**
 * Точечная правка страниц уже сохранённой главы — заменить одну страницу,
 * вставить новую в середину/конец, удалить одну, без перезаливки всей
 * главы целиком (см. фидбек от Siva: раньше единственный способ поправить
 * страницу — удалить главу и загрузить заново). Фронтенд присылает
 * ПОЛНЫЙ новый массив pages (сам решает, что заменить/вставить/убрать —
 * см. PagesDropzone.tsx), а не отдельные операции: так один и тот же
 * простой контракт покрывает все три случая сразу.
 *
 * Без ограничения по статусу тайтла — как и жанры/рейтинг (см.
 * /mine/:id/classification выше), это не "подмена одобренного контента"
 * в том смысле, для которого существует блокировка PATCH /mine/:id: та
 * же самая правка страниц уже была доступна админу без каких-либо
 * ограничений (см. DELETE /admin/chapters/:id/pages/:index) — здесь
 * ровно та же власть просто дана самому автору напрямую для его же
 * тайтла, не новая категория риска.
 *
 * R2-уборка: URL, которые были в старом pages, но которых нет в новом —
 * удаляются из R2 (замена/удаление страницы не должны копить мусор).
 * Не блокирует ответ и не проваливает его при ошибке уборки — это
 * побочная гигиена, не то, от чего должен зависеть успех самой правки.
 */
originalsRouter.patch('/mine/:id/chapters/:chapterId', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  if (!manga) {
    res.status(404).json({ error: 'Тайтл не найден' })
    return
  }

  const chapter = manga.chapters.find((c) => c.id === req.params.chapterId)
  if (!chapter) {
    res.status(404).json({ error: 'Глава не найдена' })
    return
  }

  const parsed = updateChapterPagesSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const removedUrls = chapter.pages.filter((url) => !parsed.data.pages.includes(url))
  // Старую кастомную миниатюру ленты чистим из R2 только если её реально
  // заменили/сбросили И она не используется как одна из страниц главы —
  // иначе снесли бы файл, который всё ещё показывается читателю.
  if (
    parsed.data.feedThumbnailUrl !== undefined &&
    chapter.feedThumbnailUrl &&
    chapter.feedThumbnailUrl !== parsed.data.feedThumbnailUrl &&
    !parsed.data.pages.includes(chapter.feedThumbnailUrl)
  ) {
    removedUrls.push(chapter.feedThumbnailUrl)
  }

  const updated = await prisma.chapter.update({
    where: { id: chapter.id },
    data: {
      pages: parsed.data.pages,
      ...(parsed.data.feedThumbnailUrl !== undefined ? { feedThumbnailUrl: parsed.data.feedThumbnailUrl } : {}),
    },
  })
  Promise.all(removedUrls.map((url) => deleteFile(url))).catch(() => {})

  res.json(updated)
})

// --- Языковые версии главы (ChapterTranslation) ---

const translationPagesSchema = z.object({
  pages: z.array(z.string().url()).min(1).max(300),
})
const addTranslationSchema = translationPagesSchema.extend({
  language: z.enum(APP_LANGUAGE_CODES, { errorMap: () => ({ message: 'Некорректный язык' }) }),
})

/**
 * Добавить язык к УЖЕ существующей главе: те же страницы главы, но на
 * другом языке (одна запись главы, один номер). Основной язык тайтла сюда
 * не подходит — это язык самой Chapter.pages, он уже есть.
 */
originalsRouter.post('/mine/:id/chapters/:chapterId/languages', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  const chapter = manga?.chapters.find((c) => c.id === req.params.chapterId)
  if (!manga || !chapter) {
    res.status(404).json({ error: 'Глава не найдена' })
    return
  }
  const parsed = addTranslationSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }
  if (parsed.data.language === manga.primaryLanguage) {
    res.status(409).json({ error: 'Это основной язык тайтла, его версия главы уже есть' })
    return
  }
  if (chapter.translations.some((t) => t.language === parsed.data.language)) {
    res.status(409).json({ error: 'Эта языковая версия главы уже добавлена' })
    return
  }
  const created = await prisma.chapterTranslation.create({
    data: { chapterId: chapter.id, language: parsed.data.language, pages: parsed.data.pages },
    select: { id: true, language: true, pages: true },
  })
  res.status(201).json(created)
})

/** Замена/удаление/перестановка страниц ОДНОЙ языковой версии (см. PagesDropzone.tsx) — полный новый массив pages, как и у основной версии. */
originalsRouter.patch('/mine/:id/chapters/:chapterId/languages/:language', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  const chapter = manga?.chapters.find((c) => c.id === req.params.chapterId)
  const translation = chapter?.translations.find((t) => t.language === req.params.language)
  if (!manga || !chapter || !translation) {
    res.status(404).json({ error: 'Языковая версия не найдена' })
    return
  }
  const parsed = translationPagesSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }
  const removedUrls = translation.pages.filter((url) => !parsed.data.pages.includes(url))
  const updated = await prisma.chapterTranslation.update({
    where: { id: translation.id },
    data: { pages: parsed.data.pages },
    select: { id: true, language: true, pages: true },
  })
  Promise.all(removedUrls.map((url) => deleteFile(url))).catch(() => {})
  res.json(updated)
})

originalsRouter.delete('/mine/:id/chapters/:chapterId/languages/:language', requireAuth, async (req, res) => {
  const manga = await loadOwnManga(req.userId!, req.params.id)
  const chapter = manga?.chapters.find((c) => c.id === req.params.chapterId)
  const translation = chapter?.translations.find((t) => t.language === req.params.language)
  if (!manga || !chapter || !translation) {
    res.status(404).json({ error: 'Языковая версия не найдена' })
    return
  }
  await prisma.chapterTranslation.delete({ where: { id: translation.id } })
  Promise.all(translation.pages.map((url) => deleteFile(url))).catch(() => {})
  res.json({ ok: true })
})

// --- Профиль автора: редактирование своего + публичный просмотр чужого ---

// Ссылки от пользователей выводятся в <a href> и <img src>: пропускаем только http(s),
// иначе zod .url() принимает и javascript:, и data:.
const httpUrl = z
  .string()
  .trim()
  .url()
  .refine((u) => /^https?:\/\//i.test(u), 'Ссылка должна начинаться с http:// или https://')

const socialLinkSchema = z.object({
  label: z.string().trim().min(1).max(30),
  url: httpUrl,
})

const updateAuthorProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(60).optional(),
  bio: z.string().trim().max(1000).optional(),
  // Своя картинка (полный адрес) или готовый аватар сайта (путь из списка AVATAR_PRESET_IDS).
  avatarUrl: httpUrl
    .optional()
    .or(z.literal(''))
    .or(z.string().refine(isAvatarPresetPath, 'Некорректный аватар')),
  boostyUrl: httpUrl.optional().or(z.literal('')),
  // До 6 ссылок — профиль не должен превращаться в простыню (см. форму
  // редактирования в CreatorHome.tsx).
  socialLinks: z.array(socialLinkSchema).max(10).optional(),
  // Приватный контакт для связи; пустая строка стирает значение.
  contact: contactField.or(z.literal('')).optional(),
})

originalsRouter.get('/authors/me', requireAuth, async (req, res) => {
  const author = await getOrCreateAuthorProfile(req.userId!)
  // Единственное место, где контакт отдаётся: владельцу профиля.
  res.json({ ...publicAuthor(author), contact: author.contact })
})

originalsRouter.patch('/authors/me', requireAuth, async (req, res) => {
  const parsed = updateAuthorProfileSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Некорректные данные' })
    return
  }

  const author = await getOrCreateAuthorProfile(req.userId!)
  const { boostyUrl, avatarUrl, displayName, contact, ...rest } = parsed.data

  // Имя автора — то же самое поле, что и имя пользователя (User.name):
  // меняется по тем же правилам (2–30 символов, без ссылок, не чаще раза в
  // 7 дней) и обновляется везде сразу. Отдельного "имени автора" нет.
  if (displayName !== undefined && displayName.trim() !== author.displayName) {
    try {
      await changeName(req.userId!, displayName, { actor: { type: 'user' } })
    } catch (err) {
      if (err instanceof IdentityError) {
        res.status(err.status).json({
          error: err.message,
          code: err.code,
          ...(err.nextChangeAt ? { nextChangeAt: err.nextChangeAt.toISOString() } : {}),
        })
        return
      }
      throw err
    }
  }

  const updated = await prisma.authorProfile.update({
    where: { id: author.id },
    data: {
      ...rest,
      ...(boostyUrl !== undefined ? { boostyUrl: boostyUrl || null } : {}),
      ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
      ...(contact !== undefined ? { contact: contact || null } : {}),
    },
  })
  res.json({ ...publicAuthor(updated), contact: updated.contact })
})

// Регистрируется ДО /authors/:username — иначе "search" сам попал бы туда
// как значение :username. Ищет и по юзернейму, и по отображаемому имени;
// ведущий "@" (пользователи вводят "@kirill", см. пункт 8 задачи) просто
// срезаем перед поиском.
originalsRouter.get('/authors/search', async (req, res) => {
  const raw = String(req.query.q ?? '').trim()
  const q = raw.startsWith('@') ? raw.slice(1) : raw
  if (q.length < 2) {
    res.json([])
    return
  }
  const authors = await prisma.authorProfile.findMany({
    where: { OR: [{ username: { contains: q, mode: 'insensitive' } }, { displayName: { contains: q, mode: 'insensitive' } }] },
    include: { user: { select: PREMIUM_USER_SELECT } },
    take: 10,
  })
  res.json(authors.map(publicAuthor))
})

originalsRouter.get('/authors/:username', async (req, res) => {
  // Старый ник (или другой регистр) → 301 на актуальный адрес. fetch на
  // клиенте сам идёт по редиректу, а в теле ответа приходит уже актуальный
  // username — по нему страница профиля поправит адресную строку.
  const lookup = await lookupAuthorUsername(req.params.username)
  if (lookup.kind === 'redirect') {
    const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : ''
    res.redirect(301, `${req.baseUrl}/authors/${encodeURIComponent(lookup.username)}${query}`)
    return
  }

  const author = await prisma.authorProfile.findUnique({
    where: { username: req.params.username },
    include: {
      mangas: { where: { status: 'published' }, include: { _count: { select: { chapters: true } } } },
      user: { select: PREMIUM_USER_SELECT },
    },
  })

  if (!author) {
    res.status(404).json({ error: 'Автор не найден' })
    return
  }

  const mangaIds = author.mangas.map((m) => m.id)
  const worksLanguages = await languagesByManga(author.mangas)
  const worksStats = await titleStatsById(mangaIds)
  const worksCovers = await displayCovers(author.mangas)

  // "Суммарные прочтения" — сумма viewsCount по всем главам всех
  // опубликованных тайтлов автора. Простой счётчик, не аналитика с
  // графиками (той сознательно нет на этом этапе, см. ROADMAP).
  const readsAgg = await prisma.chapter.aggregate({
    where: { manga: { authorId: author.id, status: 'published' } },
    _sum: { viewsCount: true },
  })

  // "Лайки" автора — сумма TitleStats.favoritesCount по его тайтлам, та же
  // единая таблица просмотров/лайков, что и везде на сайте (см.
  // titleStatsById выше) — не отдельный подсчёт через Reaction (тот per-
  // объектный like/dislike под конкретной главой/тайтлом, другая фича).
  const likesAgg = mangaIds.length
    ? await prisma.titleStats.aggregate({ where: { mangaId: { in: mangaIds } }, _sum: { favoritesCount: true } })
    : null

  // Последние опубликованные главы автора (по всем его тайтлам разом) —
  // источник для ленты "Последние главы" на профиле (см. AuthorProfile.tsx).
  const recentChaptersRaw = mangaIds.length
    ? await prisma.chapter.findMany({
        where: { mangaId: { in: mangaIds } },
        orderBy: { publishedAt: 'desc' },
        take: 20,
        select: { id: true, number: true, pages: true, feedThumbnailUrl: true, publishedAt: true, mangaId: true, priceCoins: true },
      })
    : []
  const mangaTitleById = new Map(author.mangas.map((m) => [m.id, m.title]))

  const followingCount = await prisma.authorFollow.count({ where: { followerId: author.userId } })

  // Профиль публичный (без requireAuth), но если пришёл валидный токен —
  // можно сразу сказать фронту, подписан ли этот конкретный зритель и не
  // его ли это собственный профиль, не заставляя делать второй запрос.
  let isFollowing = false
  let isOwnProfile = false
  const authHeader = req.headers.authorization
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (token) {
    try {
      const { userId } = verifyToken(token)
      if (userId === author.userId) {
        isOwnProfile = true
      } else {
        const follow = await prisma.authorFollow.findUnique({
          where: { followerId_authorId: { followerId: userId, authorId: author.id } },
        })
        isFollowing = !!follow
      }
    } catch {
      // невалидный/истёкший токен — просто считаем гостем, не 401-им публичный роут
    }
  }

  res.json({
    ...publicAuthor(author),
    worksCount: author.mangas.length,
    totalReads: readsAgg._sum.viewsCount ?? 0,
    totalLikes: likesAgg?._sum.favoritesCount ?? 0,
    followingCount,
    isFollowing,
    isOwnProfile,
    recentChapters: recentChaptersRaw.map((c) => ({
      chapterId: c.id,
      mangaId: c.mangaId,
      mangaTitle: mangaTitleById.get(c.mangaId) ?? '',
      number: c.number,
      // null == автор не задавал свою миниатюру для ленты — используем
      // первую страницу главы (см. feedThumbnailUrl в schema.prisma).
      thumbnailUrl: c.feedThumbnailUrl ?? (c.priceCoins > 0 ? null : (c.pages[0] ?? null)),
      publishedAt: c.publishedAt.toISOString(),
    })),
    mangas: author.mangas.map((m) => ({
      id: m.id,
      title: m.title,
      coverUrl: worksCovers.get(m.id),
      contentType: m.contentType,
      ageRating: m.ageRating,
      chaptersCount: m._count.chapters,
      primaryLanguage: m.primaryLanguage,
      languages: worksLanguages.get(m.id),
      viewsCount: worksStats.get(m.id)?.viewsCount ?? 0,
    })),
  })
})

originalsRouter.post('/authors/:username/follow', requireAuth, async (req, res) => {
  const author = await prisma.authorProfile.findUnique({ where: { username: req.params.username } })
  if (!author) {
    res.status(404).json({ error: 'Автор не найден' })
    return
  }
  if (author.userId === req.userId) {
    res.status(400).json({ error: 'Нельзя подписаться на самого себя' })
    return
  }

  const existing = await prisma.authorFollow.findUnique({
    where: { followerId_authorId: { followerId: req.userId!, authorId: author.id } },
  })

  if (existing) {
    await prisma.$transaction([
      prisma.authorFollow.delete({ where: { id: existing.id } }),
      prisma.authorProfile.update({ where: { id: author.id }, data: { followersCount: { decrement: 1 } } }),
    ])
    res.json({ following: false })
    return
  }

  await prisma.$transaction([
    prisma.authorFollow.create({ data: { followerId: req.userId!, authorId: author.id } }),
    prisma.authorProfile.update({ where: { id: author.id }, data: { followersCount: { increment: 1 } } }),
    prisma.notification.create({ data: { userId: author.userId, type: 'follow', actorId: req.userId! } }),
  ])
  res.json({ following: true })
})

// Читатель, подписанный на автора, не обязательно сам когда-либо публиковал
// работы — своего AuthorProfile (и потому /author/:username страницы) у
// него может и не быть. profileUsername === null в таком случае — фронт
// показывает имя без ссылки (см. FollowListModal.tsx).
function publicFollower(u: {
  id: string
  name: string
  authorProfile: { username: string; displayName: string; avatarUrl: string | null } | null
}) {
  return {
    userId: u.id,
    name: u.authorProfile?.displayName ?? u.name,
    avatarUrl: u.authorProfile?.avatarUrl ?? null,
    profileUsername: u.authorProfile?.username ?? null,
  }
}

originalsRouter.get('/authors/:username/followers', async (req, res) => {
  const author = await prisma.authorProfile.findUnique({ where: { username: req.params.username } })
  if (!author) {
    res.status(404).json({ error: 'Автор не найден' })
    return
  }
  const rows = await prisma.authorFollow.findMany({
    where: { authorId: author.id },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { follower: { select: { id: true, name: true, authorProfile: { select: { username: true, displayName: true, avatarUrl: true } } } } },
  })
  res.json(rows.map((r) => publicFollower(r.follower)))
})

originalsRouter.get('/authors/:username/following', async (req, res) => {
  const author = await prisma.authorProfile.findUnique({ where: { username: req.params.username } })
  if (!author) {
    res.status(404).json({ error: 'Автор не найден' })
    return
  }
  const rows = await prisma.authorFollow.findMany({
    where: { followerId: author.userId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { author: { include: { user: { select: PREMIUM_USER_SELECT } } } },
  })
  res.json(rows.map((r) => publicAuthor(r.author)))
})
