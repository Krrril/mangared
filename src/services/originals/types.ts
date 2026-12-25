import type { AgeRating, SelectableAgeRating } from '../../constants/ageRating'

export type MangaContentType = 'manga' | 'manhwa' | 'comic'
export type MangaStatus = 'draft' | 'pending' | 'published' | 'rejected'
export type { AgeRating, SelectableAgeRating }

export interface SocialLink {
  label: string
  url: string
}

export interface AuthorSummary {
  id: string
  username: string
  displayName: string
  bio: string | null
  avatarUrl: string | null
  boostyUrl: string | null
  socialLinks: SocialLink[]
  followersCount: number
  // --- MangaGreen Premium (см. E3/E4): корона + рамка аватара + акцентный
  // цвет ника — видны всем, где показывается автор (профиль, комментарии,
  // список авторов в поиске).
  isPremium: boolean
  avatarFrame: string | null
  accentColor: string | null
  /** Фон шапки профиля (Premium). Старый бэкенд поля не присылает. */
  profileTheme?: string | null
}

export interface AuthorWorkSummary {
  id: string
  title: string
  coverUrl: string | null
  contentType: MangaContentType
  ageRating: AgeRating
  chaptersCount: number
  /** Основной язык + языки, которые есть у глав (см. ChapterTranslation на бэкенде) */
  primaryLanguage: string
  languages: string[]
  /** Нет, пока сервер старой версии. */
  viewsCount?: number
}

/** Запись в ленте "Последние главы" на публичном профиле автора — см. AuthorRecentChapters.tsx. */
export interface RecentChapterEntry {
  chapterId: string
  mangaId: string
  mangaTitle: string
  number: number
  /** null только если у главы вообще нет страниц (не должно случаться на практике) — автор не задал свою миниатюру, тогда это первая страница главы. */
  thumbnailUrl: string | null
  publishedAt: string
}

export interface PublicAuthorProfile extends AuthorSummary {
  worksCount: number
  totalReads: number
  totalLikes: number
  followingCount: number
  isFollowing: boolean
  isOwnProfile: boolean
  recentChapters: RecentChapterEntry[]
  mangas: AuthorWorkSummary[]
}

export type CoverChangeStatus = 'pending' | 'approved' | 'rejected'

/** Заявка на смену обложки уже опубликованного тайтла (см. server/prisma/schema.prisma, CoverChangeRequest). */
export interface CoverChangeRequest {
  id: string
  mangaId: string
  oldCoverUrl: string | null
  newCoverUrl: string
  status: CoverChangeStatus
  createdAt: string
  reviewedAt: string | null
}

export interface MyMangaChapter {
  id: string
  priceCoins?: number
  number: number
  title: string | null
  pages: string[]
  publishedAt: string
  /** Кастомная миниатюра для ленты "Последние главы" на профиле автора — null, если не задавалась (используется первая страница). */
  feedThumbnailUrl: string | null
  /** Дополнительные языковые версии (основная версия — pages выше, язык — primaryLanguage тайтла) */
  translations: ChapterTranslation[]
}

export interface ChapterTranslation {
  id: string
  language: string
  pages: string[]
}

export interface MyManga extends TitleStatsFields {
  id: string
  authorId: string
  title: string
  description: string
  coverUrl: string | null
  genres: string[]
  contentType: MangaContentType
  ageRating: AgeRating
  primaryLanguage: string
  status: MangaStatus
  chaptersCount: number
  createdAt: string
  updatedAt: string
}

export interface MyMangaDetail extends Omit<MyManga, 'chaptersCount'> {
  chapters: MyMangaChapter[]
  /** Последняя заявка на смену обложки (любого статуса), null — если ни разу не подавалась. */
  latestCoverRequest: CoverChangeRequest | null
}

export interface CreateMangaInput {
  title: string
  description: string
  coverUrl?: string
  genres: string[]
  contentType: MangaContentType
  ageRating: SelectableAgeRating
  primaryLanguage: string
  agreedToRules: true
  /** Необязательный ответ на «Как вы о нас узнали?» (только при первой публикации). */
  heardFrom?: string
  /** Приватный контакт для связи с автором (только при первой публикации; видят автор и админы). */
  contact?: string
}

export interface CreateChapterInput {
  number: number
  title?: string
  pages: string[]
}

/** Просмотры/лайки — см. TitleStats на бэкенде. "Лайк" = добавление в избранное, отдельной сущности нет. */
export interface TitleStatsFields {
  viewsCount: number
  favoritesCount: number
}

export interface PublicManga extends TitleStatsFields {
  /** Оценка 0..10 по лайкам и дизлайкам; null, пока голосов меньше трёх (или старый бэкенд не прислал). */
  rating?: number | null
  votes?: number
  id: string
  title: string
  description: string
  coverUrl: string | null
  genres: string[]
  contentType: MangaContentType
  ageRating: AgeRating
  chaptersCount: number
  /** Есть только в списке каталога (GET /mangas) — для года на карточке в /catalog. */
  createdAt?: string
  author: AuthorSummary
  primaryLanguage: string
  languages: string[]
}

export interface PublicMangaChapterSummary {
  priceCoins?: number
  unlocked?: boolean
  id: string
  number: number
  title: string | null
  publishedAt: string
  /** Языковые версии этой главы: основной язык тайтла + её переводы */
  languages: string[]
}

export interface PublicMangaDetail extends Omit<PublicManga, 'chaptersCount'> {
  /** Не-published виден только админу в превью (см. routes/originals.ts, optionalAuth на GET /mangas/:id) — для гостя тут всегда 'published'. */
  status: MangaStatus
  chapters: PublicMangaChapterSummary[]
}

export interface PublicChapter {
  id: string
  mangaId: string
  number: number
  title: string | null
  pages: string[]
  /** Цена в монетах (0 = бесплатно) и закрыта ли глава для этого зрителя. */
  priceCoins?: number
  locked?: boolean
  /** Язык отданной версии (при отсутствии запрошенной — основной) */
  language: string
  languages: string[]
  contentType: MangaContentType
}

export type OriginalsSort = 'new' | 'popular'

/** Запись в списке подписчиков автора — обычный читатель может не иметь своего AuthorProfile (никогда не публиковался), тогда profileUsername === null и ссылка на профиль не показывается (см. AuthorProfile.tsx). */
export interface FollowerEntry {
  userId: string
  name: string
  avatarUrl: string | null
  profileUsername: string | null
}
