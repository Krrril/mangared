import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Heart, Eye, BookOpen, ArrowDownUp, Search, Pencil, Trash2, X, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import CoverPlaceholder from '../../components/CoverPlaceholder'
import SeoHead from '../../components/SeoHead'
import CoverDropzone from '../../components/CoverDropzone'
import GenreRatingFields from '../../components/GenreRatingFields'
import AgeRatingBadge from '../../components/AgeRatingBadge'
import TitleAside from '../../components/TitleAside'
import CommentSection from '../../components/CommentSection'
import ReviewSection from '../../components/ReviewSection'
import LanguageBadge from '../../components/LanguageBadge'
import { pickReadingLanguage, READ_PARAM, readingPath, storeReadingLanguage } from '../../services/readingLanguage'
import { getPublicManga } from '../../services/originals/api'
import type { PublicMangaDetail } from '../../services/originals/types'
import { isFavorite, toggleFavorite } from '../../services/favorites'
import { getStoredToken } from '../../services/auth/token'
import { useAuth } from '../../services/auth/AuthContext'
import { deleteAdminChapter, deleteAdminManga, updateAdminManga } from '../../services/admin/api'
import { formatCount } from '../../utils/formatCount'
import { CURATED_GENRES } from '../../constants/genres'
import { APP_LANGUAGES } from '../../i18n/languages'
import type { SelectableAgeRating } from '../../constants/ageRating'
import styles from './Originals.module.css'
import { showLikes, showViews } from '../../utils/publicStats'

function genreLabel(slug: string, t: (key: string) => string): string {
  const genre = CURATED_GENRES.find((g) => g.slug === slug)
  return genre ? t(`genres.${genre.id}`) : slug
}

export default function OriginalDetail() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { mangaId } = useParams<{ mangaId: string }>()
  const { user, token } = useAuth()
  const [manga, setManga] = useState<PublicMangaDetail | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [tab, setTab] = useState<'about' | 'chapters' | 'reviews' | 'comments'>('chapters')
  const [chapterQuery, setChapterQuery] = useState('')
  const [newestFirst, setNewestFirst] = useState(true)
  const [favorite, setFavorite] = useState(false)

  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editGenres, setEditGenres] = useState<string[]>([])
  const [editAgeRating, setEditAgeRating] = useState<SelectableAgeRating | null>(null)
  const [editCoverUrl, setEditCoverUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [adminError, setAdminError] = useState<string | null>(null)

  const isAdminView = !!user?.isAdmin
  const isOwnerView = !!manga && !!user?.authorUsername && user.authorUsername === manga.author.username

  function reload() {
    if (!mangaId) return
    getPublicManga(mangaId)
      .then(setManga)
      .catch(() => setNotFound(true))
  }

  useEffect(() => {
    reload()
    if (mangaId) isFavorite(mangaId).then(setFavorite)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mangaId])

  const handleToggleFavorite = () => {
    if (!mangaId) return
    // См. тот же комментарий в TitlePage.tsx — гостевое избранное не
    // трогает счётчик на бэкенде, оптимистичный +1 только для вошедших.
    const isLoggedIn = !!getStoredToken()
    toggleFavorite(mangaId).then((newValue) => {
      setFavorite(newValue)
      if (isLoggedIn) {
        setManga((prev) => (prev ? { ...prev, favoritesCount: Math.max(0, prev.favoritesCount + (newValue ? 1 : -1)) } : prev))
      }
    })
  }

  function startEditing() {
    if (!manga) return
    setEditTitle(manga.title)
    setEditDescription(manga.description)
    setEditGenres(manga.genres)
    setEditAgeRating(manga.ageRating === 'unrated' ? null : manga.ageRating)
    setEditCoverUrl(manga.coverUrl)
    setAdminError(null)
    setEditing(true)
  }

  async function handleSaveEdit() {
    if (!token || !manga) return
    setSaving(true)
    setAdminError(null)
    try {
      await updateAdminManga(token, manga.id, {
        title: editTitle,
        description: editDescription,
        genres: editGenres,
        ageRating: editAgeRating ?? undefined,
        coverUrl: editCoverUrl ?? undefined,
      })
      setEditing(false)
      reload()
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : t('creator.genericError'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteManga() {
    if (!token || !manga) return
    if (!window.confirm(t('originals.deleteMangaConfirm', { title: manga.title, count: manga.chapters.length }) ?? '')) return
    try {
      await deleteAdminManga(token, manga.id)
      navigate('/admin')
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : t('creator.genericError'))
    }
  }

  async function handleDeleteChapter(chapterId: string, chapterNumber: number) {
    if (!token) return
    if (!window.confirm(t('originals.deleteChapterConfirm', { number: chapterNumber }) ?? '')) return
    try {
      await deleteAdminChapter(token, chapterId)
      reload()
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : t('creator.genericError'))
    }
  }

  if (notFound) {
    return (
      <MainLayout>
        <p className={styles.hint}>{t('originals.notFound')}</p>
      </MainLayout>
    )
  }

  if (!manga) {
    return (
      <MainLayout>
        <p className={styles.hint}>{t('common.loading')}</p>
      </MainLayout>
    )
  }

  // Язык чтения: ?read= -> запомненный -> язык интерфейса -> основной язык тайтла.
  // Главы показываем только те, у которых есть версия на выбранном языке.
  const readingLang =
    pickReadingLanguage({
      available: manga.languages,
      primary: manga.primaryLanguage,
      uiLang: i18n.resolvedLanguage ?? i18n.language,
      titleId: manga.id,
      requested: searchParams.get(READ_PARAM),
    }) ?? manga.primaryLanguage
  const visibleChapters = manga.chapters.filter((c) => c.languages.includes(readingLang))
  const firstChapter = visibleChapters[0]
  const needle = chapterQuery.trim().toLowerCase()
  const shownChapters = visibleChapters
    .filter((c) => !needle || String(c.number).includes(needle) || (c.title ?? '').toLowerCase().includes(needle))
    .sort((a, b) => (newestFirst ? b.number - a.number : a.number - b.number))
  // Число глав на каждый язык — для списка в LanguageBadge (variant="block").
  const chapterCounts = Object.fromEntries(manga.languages.map((l) => [l, manga.chapters.filter((c) => c.languages.includes(l)).length]))

  function handleChangeLanguage(language: string) {
    storeReadingLanguage(manga!.id, language)
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set(READ_PARAM, language)
        return next
      },
      { replace: true },
    )
  }

  return (
    <MainLayout>
      <SeoHead
        title={t('seo.titlePage.titleTemplate', { name: manga.title })}
        description={t('seo.titlePage.descriptionTemplate', { name: manga.title, genre: manga.genres[0] ?? '' })}
      />
      {isAdminView && manga.status !== 'published' && (
        <p className={styles.adminPreviewBanner}>
          {t('originals.adminPreviewBanner', { status: t(`creator.status.${manga.status}`) })}
        </p>
      )}
      {adminError && <p className={styles.adminError}>{adminError}</p>}

      <div className={styles.detailHeader}>
        {editing ? (
          <CoverDropzone value={editCoverUrl} onChange={setEditCoverUrl} />
        ) : (
          <div className={styles.detailCoverWrap}>
            <CoverPlaceholder
              cover={{ from: '#2a2a3a', to: '#1a1a24' }}
              name={manga.title}
              imageUrl={manga.coverUrl ?? undefined}
              className={styles.detailCover}
            />
            <LanguageBadge languages={[readingLang]} />
          </div>
        )}
        <div className={styles.detailInfo}>
          <span className={styles.originalBadge}>{t('originals.badge')}</span>
          {!editing && <AgeRatingBadge rating={manga.ageRating} />}

          {editing ? (
            <div className={styles.adminEditForm}>
              <input
                type="text"
                className={styles.adminEditInput}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder={t('creator.new.titleLabel') ?? ''}
              />
              <textarea
                className={styles.adminEditTextarea}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder={t('creator.new.descriptionLabel') ?? ''}
              />
              <GenreRatingFields
                genres={editGenres}
                onGenresChange={setEditGenres}
                ageRating={editAgeRating}
                onAgeRatingChange={setEditAgeRating}
              />
              <div className={styles.adminEditActions}>
                <button type="button" className={styles.adminSaveButton} disabled={saving} onClick={handleSaveEdit}>
                  <Check size={14} /> {t('common.save')}
                </button>
                <button type="button" className={styles.adminCancelButton} onClick={() => setEditing(false)}>
                  <X size={14} /> {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1 className={styles.name}>{manga.title}</h1>
              <Link to={`/author/${manga.author.username}`} className={styles.authorLink}>
                {manga.author.displayName}
              </Link>
              <div className={styles.tags}>
                <span className={styles.pill}>{t(`creator.contentType.${manga.contentType}`)}</span>
                {manga.genres.map((g) => (
                  <span key={g} className={styles.pill}>
                    {genreLabel(g, t)}
                  </span>
                ))}
              </div>
              <div className={styles.statsRow}>
                {(isOwnerView || isAdminView || showViews(manga.viewsCount)) && (
                  <div className={styles.statTile}>
                    <Eye size={16} />
                    <span className={styles.statValue}>{formatCount(manga.viewsCount)}</span>
                    <span className={styles.statLabel}>{t('stats.views')}</span>
                  </div>
                )}
                {(isOwnerView || isAdminView || showLikes(manga.favoritesCount)) && (
                  <div className={styles.statTile}>
                    <Heart size={16} />
                    <span className={styles.statValue}>{formatCount(manga.favoritesCount)}</span>
                    <span className={styles.statLabel}>{t('stats.favorites')}</span>
                  </div>
                )}
                <div className={styles.statTile}>
                  <BookOpen size={16} />
                  <span className={styles.statValue}>{manga.chapters.length}</span>
                  <span className={styles.statLabel}>{t('stats.chapters')}</span>
                </div>
              </div>
              <p className={styles.description}>{manga.description}</p>
            </>
          )}

          <div className={styles.actionsRow}>
            {!editing && firstChapter && (
              <Link to={readingPath(`/originals/${manga.id}/read/${firstChapter.id}`, readingLang)} className={styles.readButton}>
                {t('common.read')}
              </Link>
            )}
            {!editing && manga.languages.length > 1 && (
              // overlay={false} — см. тот же фикс и комментарий в TitlePage.tsx:
              // без него бейдж вылетает из потока (position:absolute по
              // умолчанию, рассчитан на флаг поверх обложки) и всплывает в
              // углу ближайшего position:relative-предка.
              <LanguageBadge
                variant="block"
                overlay={false}
                languages={manga.languages}
                preferred={readingLang}
                chapterCounts={chapterCounts}
                onSelect={handleChangeLanguage}
              />
            )}
            {!editing && isOwnerView && (
              <Link to={`/creator/${manga.id}`} className={styles.adminToolButton}>
                <Pencil size={14} /> {t('originals.editButton')}
              </Link>
            )}
            {!editing && (
              <div className={styles.favoriteWrap}>
                <button
                  type="button"
                  className={`${styles.favoriteButton} ${favorite ? styles.favoriteButtonActive : ''}`}
                  aria-label={t('a11y.favorite') ?? ''}
                  aria-pressed={favorite}
                  onClick={handleToggleFavorite}
                >
                  <Heart size={20} fill={favorite ? 'currentColor' : 'none'} />
                </button>
                {showLikes(manga.favoritesCount) && (
                  <span className={styles.favoriteCount} title={t('stats.favorites') ?? ''}>
                    {formatCount(manga.favoritesCount)}
                  </span>
                )}
              </div>
            )}
            {isAdminView && !editing && (
              <>
                <button type="button" className={styles.adminToolButton} onClick={startEditing}>
                  <Pencil size={14} /> {t('originals.editButton')}
                </button>
                <button type="button" className={styles.adminDangerButton} onClick={handleDeleteManga}>
                  <Trash2 size={14} /> {t('creator.detail.deleteManga')}
                </button>
              </>
            )}
          </div>
        </div>
        {!editing && <TitleAside manga={manga} />}
      </div>

      <div className={styles.tabs} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'about'} className={`${styles.tab} ${tab === 'about' ? styles.tabActive : ''}`} onClick={() => setTab('about')}>
          {t('originals.tabAbout')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'chapters'} className={`${styles.tab} ${tab === 'chapters' ? styles.tabActive : ''}`} onClick={() => setTab('chapters')}>
          {t('creator.detail.chapters', { count: visibleChapters.length })}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'reviews'} className={`${styles.tab} ${tab === 'reviews' ? styles.tabActive : ''}`} onClick={() => setTab('reviews')}>
          {t('reviews.tab')}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'comments'} className={`${styles.tab} ${tab === 'comments' ? styles.tabActive : ''}`} onClick={() => setTab('comments')}>
          {t('originals.tabComments')}
        </button>
      </div>

      {tab === 'about' && (
        <dl className={styles.infoTable}>
          <dt>{t('originals.infoAuthor')}</dt>
          <dd><Link to={`/author/${manga.author.username}`}>{manga.author.displayName}</Link></dd>
          <dt>{t('originals.infoType')}</dt>
          <dd>{t(`creator.contentType.${manga.contentType}`)}</dd>
          <dt>{t('originals.infoAge')}</dt>
          <dd><AgeRatingBadge rating={manga.ageRating} /></dd>
          <dt>{t('originals.infoLanguages')}</dt>
          <dd>{manga.languages.map((l) => APP_LANGUAGES.find((x) => x.code === l)?.nativeName ?? l).join(', ')}</dd>
          <dt>{t('originals.infoGenres')}</dt>
          <dd>{manga.genres.map((g) => genreLabel(g, t)).join(', ')}</dd>
        </dl>
      )}

      {tab === 'chapters' && (
        <div className={styles.chapterToolbar}>
          <label className={styles.chapterSearch}>
            <Search size={16} />
            <input type="search" value={chapterQuery} onChange={(e) => setChapterQuery(e.target.value)} placeholder={t('originals.searchChapters') ?? ''} />
          </label>
          <button type="button" className={styles.sortToggle} onClick={() => setNewestFirst((v) => !v)}>
            <ArrowDownUp size={15} /> {newestFirst ? t('originals.sortNewest') : t('originals.sortOldest')}
          </button>
        </div>
      )}

      {tab === 'chapters' && (
      <div className={styles.chapterList}>
        {shownChapters.map((c) => (
          <div key={c.id} className={styles.chapterRowWrap}>
            <Link to={readingPath(`/originals/${manga.id}/read/${c.id}`, readingLang)} className={styles.chapterRow}>
              <span>{t('common.chapter', { number: c.number })}</span>
              {c.title && <span className={styles.chapterTitleText}>{c.title}</span>}
              <span className={styles.chapterDate}>{new Date(c.publishedAt).toLocaleDateString()}</span>
            </Link>
            {isAdminView && (
              <button
                type="button"
                className={styles.adminChapterDelete}
                aria-label={t('a11y.deleteChapter') ?? ''}
                onClick={() => handleDeleteChapter(c.id, c.number)}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      )}

      {tab === 'reviews' && <ReviewSection mangaId={manga.id} isOwnWork={isOwnerView} />}
      {tab === 'comments' && <CommentSection mangaId={manga.id} />}
    </MainLayout>
  )
}
