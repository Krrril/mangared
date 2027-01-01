import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ArrowLeft, Sun, Settings, List, ExternalLink, BookOpenCheck, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getChapterById, getChapterPages, getChapters, getTitleById } from '../../services/content'
import type { Chapter, Title } from '../../services/content'
import { saveProgress } from '../../services/progress'
import { getStoredReadingLanguage, READ_PARAM } from '../../services/readingLanguage'
import { reportLanguageProblem } from '../../api/mangadex/workingLanguages'
import { reportBrokenChapter } from '../../services/bugReports/api'
import { languageName } from '../../constants/languages'
import { getPublicChapter, getPublicManga } from '../../services/originals/api'
import { mapPublicChapterToChapter, mapPublicChapterSummaryToChapter, mapPublicMangaToTitle } from '../../services/reader/adapter'
import { recordChapterView } from '../../services/stats/api'
import { useAuth } from '../../services/auth/AuthContext'
import { deleteAdminPage } from '../../services/admin/api'
import ImageWithRetry from '../../components/ImageWithRetry'
import ReactionButtons from '../../components/ReactionButtons'
import ChapterLock from '../../components/ChapterLock'
import CommentSection from '../../components/CommentSection'
import TelegramCta from '../../components/TelegramCta'
import styles from './Reader.module.css'

type Mode = 'horizontal' | 'vertical'
type Direction = 'ltr' | 'rtl'

export default function Reader() {
  const { titleId, chapterId } = useParams<{ titleId: string; chapterId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { t, i18n } = useTranslation()
  const [searchParams] = useSearchParams()
  const { user, token } = useAuth()

  // Один и тот же компонент читалки для каталога MangaDex (/title/...) и
  // авторского контента (/originals/...) — источник данных отличается, вся
  // остальная логика (пролистывание, конец главы, next/prev) общая.
  const isOriginals = location.pathname.startsWith('/originals/')
  const basePath = isOriginals ? '/originals' : '/title'

  const [title, setTitle] = useState<Title | null>(null)
  const [chapter, setChapter] = useState<Chapter | null>(null)
  const [pageUrls, setPageUrls] = useState<string[]>([])
  const [pageIndex, setPageIndex] = useState(0)
  const [brightness, setBrightness] = useState(100)
  // Вертикальный режим — дефолт для любого тайтла (и MangaDex, и Originals),
  // независимо от заявленного типа контента (манга/манхва/комикс): авторы
  // Originals не всегда корректно выставляют тип при публикации, а MangaDex
  // вообще не несёт для читалки понятия направления. Горизонтальный режим
  // и его направление — только ручная опция в настройках ниже.
  const [mode, setMode] = useState<Mode>('vertical')
  const [direction, setDirection] = useState<Direction>('ltr')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chapterList, setChapterList] = useState<Chapter[]>([])
  const [showChapterEnd, setShowChapterEnd] = useState(false)
  // getChapterPages бросает, если сам запрос at-home сессии не удался (не
  // отдельная страница, а вообще все — см. ReaderPageImage про повторы по
  // отдельным страницам, это другой случай). Без этого флага такой отказ
  // был необработанным отклонением промиса: pageUrls оставался пустым
  // навсегда, и пользователь видел вечную надпись "Загрузка страниц..."
  // без единого намёка, что что-то пошло не так и стоит попробовать ещё раз.
  const [pagesFailed, setPagesFailed] = useState(false)
  // Цена платной главы, которую этот читатель ещё не купил (только Originals).
  const [lockedPrice, setLockedPrice] = useState<number | null>(null)
  const [unlockCount, setUnlockCount] = useState(0)

  // Во вкладке и в истории браузера — что именно читают.
  useEffect(() => {
    if (title && chapter) document.title = `${title.name}, ${t('common.chapter', { number: chapter.number })} | MangaGreen`
  }, [title, chapter, t])
  // Сколько раз уже запрашивали новую at-home сессию (см. handlePageExhausted
  // ниже) для текущей главы — ограничиваем, чтобы битый узел не заставил нас
  // бесконечно долбить API, если не повезёт с новым узлом тоже пару раз подряд.
  const sessionRefreshCount = useRef(0)
  // Самопочинка выбора языка (см. server/src/services/mangadexLanguages.ts):
  // если у этой главы совсем не открылось много страниц (после всех
  // повторов и запасных адресов, см. ImageWithRetry), это, скорее всего, не
  // временный сбой узла, а язык, который у тайтла фактически не читается —
  // сообщаем об этом на backend (после нескольких таких жалоб язык
  // скрывается из списка для всех) и подсказываем читателю выбрать другой.
  const exhaustedPagesCount = useRef(0)
  const [showLanguageProblem, setShowLanguageProblem] = useState(false)
  const reportedLanguageProblem = useRef(false)
  const reportedBrokenChapter = useRef(false)

  useEffect(() => {
    if (!titleId || !chapterId) return
    setChapter(null)
    setPageUrls([])
    setPageIndex(0)
    setShowChapterEnd(false)
    setPagesFailed(false)
    sessionRefreshCount.current = 0
    exhaustedPagesCount.current = 0
    reportedLanguageProblem.current = false
    reportedBrokenChapter.current = false
    setShowLanguageProblem(false)

    if (isOriginals) {
      // Язык версии: ?read= из ссылки -> запомненный для тайтла -> язык интерфейса.
      // Если у главы нет такой версии, сервер отдаёт основную и сообщает её язык в res.language.
      const wantedLang = searchParams.get(READ_PARAM) ?? getStoredReadingLanguage(titleId) ?? i18n.resolvedLanguage
      getPublicChapter(titleId, chapterId, wantedLang ?? undefined).then((res) => {
        setChapter(mapPublicChapterToChapter(res))
        setPageUrls(res.pages)
        setLockedPrice(res.locked ? (res.priceCoins ?? 0) : null)
      })
    } else {
      getTitleById(titleId).then((res) => setTitle(res ?? null))
      getChapterById(titleId, chapterId).then((res) => setChapter(res ?? null))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleId, chapterId, isOriginals, unlockCount])

  // Полный список глав тайтла — нужен, чтобы найти следующую/предыдущую
  // главу по порядку номеров (список уже дедуплицирован по группам
  // сканлейта, см. groupAndDedupeChapters в api/mangadex/chapters.ts).
  // Грузим один раз на тайтл, не на каждую главу. Для Originals заодно
  // приходит и сам тайтл — MangaDex-ветка получает его отдельным запросом
  // (см. выше), поэтому setTitle здесь только для Originals-ветки.
  useEffect(() => {
    if (!titleId) return
    if (isOriginals) {
      getPublicManga(titleId).then((manga) => {
        setTitle(mapPublicMangaToTitle(manga))
        // Бэкенд отдаёт главы по возрастанию (удобно для оглавления на
        // странице тайтла) — next/prev-логика ниже по файлу, как и у
        // MangaDex, ожидает убывающий порядок (индекс 0 — самая новая).
        setChapterList(
          manga.chapters
            .slice()
            .reverse()
            .map((c) => mapPublicChapterSummaryToChapter(c, manga.id, manga.primaryLanguage)),
        )
      })
    } else if (chapter) {
      // Список глав — на том же языке, что и открытая глава (у MangaDex id главы привязан к языку).
      getChapters(titleId, chapter.translatedLanguage).then(setChapterList)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleId, isOriginals, chapter?.translatedLanguage])

  useEffect(() => {
    if (isOriginals || !chapter || chapter.isExternal) return
    // Ссылки на страницы запрашиваются только сейчас, при открытии главы —
    // не заранее и не пакетно (см. src/api/mangadex/chapters.ts). Для
    // Originals страницы уже приходят вместе с главой (см. эффект выше).
    setPagesFailed(false)
    getChapterPages(chapter.id)
      .then((urls) => {
        // Пустой at-home (глава без страниц) — не вечная "Загрузка страниц...", а понятная ошибка.
        if (urls.length === 0) setPagesFailed(true)
        else setPageUrls(urls)
      })
      .catch(() => setPagesFailed(true))
  }, [chapter, isOriginals])

  // Глава так и не открылась ни одной страницей (at-home сам не ответил или
  // отдал пустой список) — самый явный сигнал, что язык не читается.
  useEffect(() => {
    if (isOriginals || !chapter || !titleId || !pagesFailed || reportedLanguageProblem.current) return
    reportedLanguageProblem.current = true
    reportLanguageProblem(titleId, chapter.translatedLanguage)
    reportBrokenChapter(titleId, chapter.id, chapter.translatedLanguage)
  }, [isOriginals, chapter, titleId, pagesFailed])

  useEffect(() => {
    // titleId годится как mangaId для обоих источников — маршруты
    // /title/:titleId/read/... и /originals/:titleId/read/... оба несут
    // его в одном и том же параметре. Лицензированные (isExternal) главы
    // не читаются у нас — не засчитываем их как "просмотр".
    if (!titleId || !chapter || chapter.isExternal || lockedPrice !== null) return
    recordChapterView(titleId, chapter.id, isOriginals ? 'original' : 'mangadex')
  }, [titleId, chapter, isOriginals, lockedPrice])

  const totalPages = pageUrls.length

  const MAX_SESSION_REFRESHES = 2
  // Страница исчерпала все повторы на текущем узле @Home — вероятно, узлу
  // не повезло целиком на эту главу (все страницы главы раздаёт один и тот
  // же узел, см. ReaderPageImage). Просим MangaDex назначить новую сессию
  // (обычно — другой узел) для всей главы: если узел был просто временно
  // плох, "мёртвые" картинки на экране сами обновятся, как только придёт
  // новый pageUrls (src меняется — ReaderPageImage сам сбрасывает свой
  // "failed" и пробует заново).
  // С какой доли исчерпавших все попытки страниц считаем, что дело не во
  // временно больном узле, а в самом языке (см. exhaustedPagesCount выше).
  const BROKEN_LANGUAGE_RATIO = 0.4

  function handlePageExhausted() {
    if (isOriginals || !chapter) return

    exhaustedPagesCount.current += 1
    if (!reportedBrokenChapter.current) {
      reportedBrokenChapter.current = true
      reportBrokenChapter(titleId!, chapter.id, chapter.translatedLanguage)
    }
    if (!reportedLanguageProblem.current && totalPages > 0 && exhaustedPagesCount.current / totalPages >= BROKEN_LANGUAGE_RATIO) {
      reportedLanguageProblem.current = true
      reportLanguageProblem(titleId!, chapter.translatedLanguage)
      setShowLanguageProblem(true)
    }

    if (sessionRefreshCount.current >= MAX_SESSION_REFRESHES) return
    sessionRefreshCount.current += 1
    // Отказ здесь просто оставляет прежний (тоже битый) pageUrls — у
    // отдельных страниц уже есть своя кнопка "повторить" (см.
    // ImageWithRetry), плодить второй, отдельный экран ошибки поверх не
    // нужно.
    getChapterPages(chapter.id, true)
      .then(setPageUrls)
      .catch(() => {})
  }

  useEffect(() => {
    // Прогресс чтения авторского контента пока не пишем в общий
    // ReadingProgress — "Continue Reading" на главной резолвит записи через
    // MangaDex-каталог (getTitleById), и Originals-тайтл там не найдётся.
    if (isOriginals || !title || !chapter || totalPages === 0) return
    saveProgress({
      titleId: title.id,
      chapterId: chapter.id,
      chapterNumber: chapter.number,
      pageNumber: pageIndex,
      updatedAt: new Date().toISOString(),
    }).catch(console.error)
  }, [title, chapter, pageIndex, totalPages, isOriginals])

  // chapterList отсортирован по убыванию номера (order[chapter]=desc) —
  // следующая по чтению глава оказывается ПЕРЕД текущей в массиве,
  // предыдущая — ПОСЛЕ. Раз список содержит только реально существующие
  // главы, "следующий элемент массива" уже сам по себе пропускает дыры
  // (см. п.4 в задаче) — ничего искать по номеру вручную не нужно.
  // Для Originals в навигации участвуют только главы с версией на языке открытой главы.
  const navList =
    isOriginals && chapter
      ? chapterList.filter((c) => c.languages?.includes(chapter.translatedLanguage) ?? true)
      : chapterList
  const currentChapterIndex = chapter ? navList.findIndex((c) => c.id === chapter.id) : -1
  const nextChapter = currentChapterIndex > 0 ? navList[currentChapterIndex - 1] : undefined
  const prevChapter =
    currentChapterIndex !== -1 && currentChapterIndex < navList.length - 1
      ? navList[currentChapterIndex + 1]
      : undefined
  const isLastAvailableChapter = currentChapterIndex === 0
  const skippedChapterNumber =
    chapter && nextChapter && Number.isInteger(chapter.number) && Number.isInteger(nextChapter.number) && nextChapter.number - chapter.number > 1
      ? chapter.number + 1
      : null

  // Язык чтения сохраняется при переходах: назад к тайтлу и к соседней главе.
  const langQuery = chapter ? `?${READ_PARAM}=${encodeURIComponent(chapter.translatedLanguage)}` : ''

  const goToChapter = (target: Chapter | undefined) => {
    if (!title || !target) return
    navigate(`${basePath}/${title.id}/read/${target.id}${langQuery}`)
  }

  const isAdminView = isOriginals && !!user?.isAdmin

  async function handleDeletePage(index: number) {
    if (!token || !chapter) return
    if (!window.confirm(t('reader.deletePageConfirm', { number: index + 1 }) ?? '')) return
    const result = await deleteAdminPage(token, chapter.id, index, chapter.translatedLanguage).catch((err) => {
      window.alert(err instanceof Error ? err.message : t('reader.deletePageFailed'))
      return null
    })
    if (!result) return
    setPageUrls(result.pages)
    setPageIndex((i) => Math.min(i, Math.max(0, result.pages.length - 1)))
  }

  const goNext = () => {
    if (pageIndex >= totalPages - 1) {
      setShowChapterEnd(true)
      return
    }
    setPageIndex((i) => Math.min(totalPages - 1, i + 1))
  }
  const goPrev = () => {
    if (showChapterEnd) {
      setShowChapterEnd(false)
      return
    }
    setPageIndex((i) => Math.max(0, i - 1))
  }

  const clickZones = useMemo(
    () => (direction === 'ltr' ? { left: goPrev, right: goNext } : { left: goNext, right: goPrev }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [direction, totalPages, showChapterEnd],
  )

  if (!title || !chapter) {
    return <div className={styles.loading}>{t('common.loading')}</div>
  }

  if (isOriginals && lockedPrice !== null && chapter.id === chapterId) {
    return (
      <ChapterLock
        chapterId={chapter.id}
        price={lockedPrice}
        backTo={`${basePath}/${title.id}${langQuery}`}
        heading={`${title.name}, ${t('common.chapter', { number: chapter.number })}`}
        onUnlocked={() => setUnlockCount((n) => n + 1)}
      />
    )
  }

  if (chapter.isExternal) {
    return (
      <div className={styles.reader}>
        <header className={styles.topbar}>
          <Link to={`${basePath}/${title.id}${langQuery}`} className={styles.backButton} aria-label={t('a11y.back') ?? ''}>
            <ArrowLeft size={20} />
          </Link>
          <div className={styles.titleBlock}>
            <p className={styles.titleName}>{title.name}</p>
            <p className={styles.chapterName}>{t('common.chapter', { number: chapter.number })}</p>
          </div>
          <div className={styles.topbarChapterNav}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => goToChapter(prevChapter)}
              disabled={!prevChapter}
              aria-label={t('reader.prevChapter') ?? ''}
              title={t('reader.prevChapter') ?? ''}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => goToChapter(nextChapter)}
              disabled={!nextChapter}
              aria-label={t('reader.nextChapter') ?? ''}
              title={t('reader.nextChapter') ?? ''}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </header>
        <div className={styles.externalNotice}>
          <ExternalLink size={32} />
          <p>{t('reader.externalChapterNotice')}</p>
          {chapter.externalUrl && (
            <a href={chapter.externalUrl} target="_blank" rel="noopener noreferrer" className={styles.externalButton}>
              {t('title.readExternal')}
            </a>
          )}
        </div>
      </div>
    )
  }

  if (totalPages === 0 && pagesFailed) {
    return (
      <div className={styles.loading}>
        <div className={styles.externalNotice}>
          <p>{t('reader.pagesLoadFailed')}</p>
          <button
            type="button"
            className={styles.externalButton}
            onClick={() => {
              setPagesFailed(false)
              getChapterPages(chapter.id, true)
                .then((urls) => (urls.length === 0 ? setPagesFailed(true) : setPageUrls(urls)))
                .catch(() => setPagesFailed(true))
            }}
          >
            {t('reader.retry')}
          </button>
        </div>
      </div>
    )
  }

  if (totalPages === 0) {
    return <div className={styles.loading}>{t('reader.loadingPages')}</div>
  }

  return (
    <div className={styles.reader}>
      <header className={styles.topbar}>
        <Link to={`${basePath}/${title.id}${langQuery}`} className={styles.backButton} aria-label={t('a11y.back') ?? ''}>
          <ArrowLeft size={20} />
        </Link>
        <div className={styles.titleBlock}>
          <p className={styles.titleName}>{title.name}</p>
          <p className={styles.chapterName}>{t('common.chapter', { number: chapter.number })}</p>
        </div>
        <div className={styles.topbarChapterNav}>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => goToChapter(prevChapter)}
            disabled={!prevChapter}
            aria-label={t('reader.prevChapter') ?? ''}
            title={t('reader.prevChapter') ?? ''}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => goToChapter(nextChapter)}
            disabled={!nextChapter}
            aria-label={t('reader.nextChapter') ?? ''}
            title={t('reader.nextChapter') ?? ''}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label={t('reader.settings') ?? ''}
        >
          <Settings size={18} />
        </button>
      </header>

      {showLanguageProblem && (
        <div className={styles.languageProblemBanner} role="alert">
          <span>{t('reader.languageProblem', { language: languageName(chapter.translatedLanguage, i18n.resolvedLanguage ?? i18n.language) })}</span>
          <Link to={`${basePath}/${title.id}`} className={styles.languageProblemLink}>
            {t('reader.chooseAnotherLanguage')}
          </Link>
          <button
            type="button"
            className={styles.languageProblemDismiss}
            aria-label={t('a11y.close') ?? ''}
            onClick={() => setShowLanguageProblem(false)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className={styles.viewport} style={{ filter: `brightness(${brightness}%)` }}>
        {mode === 'horizontal' ? (
          showChapterEnd ? (
            <ChapterEndBlock
              t={t}
              mangaId={title.id}
              chapter={chapter}
              nextChapter={nextChapter}
              prevChapter={prevChapter}
              isLastAvailableChapter={isLastAvailableChapter}
              skippedChapterNumber={skippedChapterNumber}
              titleHref={`${basePath}/${title.id}${langQuery}`}
              onGoToChapter={goToChapter}
            />
          ) : (
            <div className={styles.page}>
              <button type="button" className={styles.clickZoneLeft} onClick={clickZones.left} aria-label={t('a11y.previous') ?? ''} />
              <button type="button" className={styles.clickZoneRight} onClick={clickZones.right} aria-label={t('a11y.next') ?? ''} />
              <ImageWithRetry
                eager
                src={pageUrls[pageIndex]}
                alt={t('reader.pageAlt', { number: pageIndex + 1 }) ?? ''}
                className={styles.pageImage}
                onExhausted={handlePageExhausted}
              />
              {isAdminView && (
                <button
                  type="button"
                  className={styles.adminDeletePageButton}
                  aria-label={t('a11y.deletePage') ?? ''}
                  title={t('reader.deletePageTooltip') ?? ''}
                  onClick={() => handleDeletePage(pageIndex)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          )
        ) : (
          <div className={styles.verticalScroll}>
            {pageUrls.map((url, i) => (
              <div key={url} className={styles.pageImageVerticalWrap}>
                <ImageWithRetry
                  eager={i < 2}
                  src={url}
                  alt={t('reader.pageAlt', { number: i + 1 }) ?? ''}
                  className={styles.pageImageVertical}
                  onExhausted={handlePageExhausted}
                />
                {isAdminView && (
                  <button
                    type="button"
                    className={styles.adminDeletePageButton}
                    aria-label={t('a11y.deletePage') ?? ''}
                    title={t('reader.deletePageTooltip') ?? ''}
                    onClick={() => handleDeletePage(i)}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
            <ChapterEndBlock
              t={t}
              mangaId={title.id}
              chapter={chapter}
              nextChapter={nextChapter}
              prevChapter={prevChapter}
              isLastAvailableChapter={isLastAvailableChapter}
              skippedChapterNumber={skippedChapterNumber}
              titleHref={`${basePath}/${title.id}${langQuery}`}
              onGoToChapter={goToChapter}
              inline
            />
          </div>
        )}
      </div>

      <footer className={styles.bottomBar}>
        {mode === 'horizontal' && (
          <div className={styles.navControls}>
            <button type="button" onClick={goPrev} disabled={pageIndex === 0 && !showChapterEnd} aria-label={t('a11y.previousPage') ?? ''}>
              <ChevronLeft size={18} />
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(0, totalPages - 1)}
              value={pageIndex}
              onChange={(e) => {
                setShowChapterEnd(false)
                setPageIndex(Number(e.target.value))
              }}
              className={styles.slider}
            />
            <button type="button" onClick={goNext} aria-label={t('a11y.nextPage') ?? ''}>
              <ChevronRight size={18} />
            </button>
            <span className={styles.pageCounter}>
              {pageIndex + 1} / {totalPages}
            </span>
          </div>
        )}
        <div className={styles.toolIcons}>
          <button type="button" className={styles.toolButton} aria-label={t('reader.content') ?? ''}>
            <List size={18} />
          </button>
          <label className={styles.brightnessControl}>
            <Sun size={18} />
            <input
              type="range"
              min={30}
              max={100}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
            />
          </label>
        </div>
      </footer>

      {settingsOpen && (
        <div className={styles.settingsPanel}>
          <h3 className={styles.settingsHeading}>{t('reader.settingsHeading')}</h3>

          <p className={styles.settingsLabel}>{t('reader.readingMode')}</p>
          <div className={styles.segmented}>
            <button
              type="button"
              className={mode === 'vertical' ? styles.segmentActive : styles.segment}
              onClick={() => setMode('vertical')}
            >
              {t('reader.modeVertical')}
            </button>
            <button
              type="button"
              className={mode === 'horizontal' ? styles.segmentActive : styles.segment}
              onClick={() => setMode('horizontal')}
            >
              {t('reader.modeHorizontal')}
            </button>
          </div>

          {mode === 'horizontal' && (
            <>
              <p className={styles.settingsLabel}>{t('reader.direction')}</p>
              <div className={styles.segmented}>
                <button
                  type="button"
                  className={direction === 'ltr' ? styles.segmentActive : styles.segment}
                  onClick={() => setDirection('ltr')}
                >
                  {t('reader.directionLtr')}
                </button>
                <button
                  type="button"
                  className={direction === 'rtl' ? styles.segmentActive : styles.segment}
                  onClick={() => setDirection('rtl')}
                >
                  {t('reader.directionRtl')}
                </button>
              </div>
            </>
          )}

          {chapter.scanlationGroup && (
            <p className={styles.attribution}>{t('reader.translationBy', { group: chapter.scanlationGroup })}</p>
          )}

          <button type="button" className={styles.closeSettings} onClick={() => setSettingsOpen(false)}>
            {t('reader.done')}
          </button>
        </div>
      )}
    </div>
  )
}

interface ChapterEndBlockProps {
  t: (key: string, opts?: Record<string, unknown>) => string
  mangaId: string
  chapter: Chapter
  nextChapter: Chapter | undefined
  prevChapter: Chapter | undefined
  isLastAvailableChapter: boolean
  skippedChapterNumber: number | null
  titleHref: string
  onGoToChapter: (target: Chapter | undefined) => void
  /** true — встроен в конец вертикальной ленты страниц, false — во всю высоту (горизонтальный режим) */
  inline?: boolean
}

/**
 * Экран/блок конца главы — общий для горизонтального режима (заменяет
 * последнюю страницу после клика "вперёд") и вертикального (просто идёт
 * последним элементом ленты, достигается обычным скроллом).
 */
function ChapterEndBlock({
  t,
  mangaId,
  chapter,
  nextChapter,
  prevChapter,
  isLastAvailableChapter,
  skippedChapterNumber,
  titleHref,
  onGoToChapter,
  inline,
}: ChapterEndBlockProps) {
  return (
    <div className={`${styles.chapterEnd} ${inline ? styles.chapterEndInline : ''}`}>
      <BookOpenCheck size={32} />
      <p className={styles.chapterEndHeading}>{t('reader.chapterEnd', { number: chapter.number })}</p>

      {skippedChapterNumber !== null && nextChapter && (
        <p className={styles.chapterEndSkipped}>
          {t('reader.chapterSkipped', { skipped: skippedChapterNumber, next: nextChapter.number })}
        </p>
      )}

      <div className={styles.chapterEndActions}>
        {nextChapter ? (
          <button type="button" className={styles.chapterEndPrimary} onClick={() => onGoToChapter(nextChapter)}>
            {t('reader.readNextChapter', { number: nextChapter.number })}
            <ChevronRight size={18} />
          </button>
        ) : isLastAvailableChapter ? (
          <>
            <p className={styles.chapterEndLast}>{t('reader.lastChapterNotice')}</p>
            <Link to={titleHref} className={styles.chapterEndPrimary}>
              {t('reader.backToTitle')}
            </Link>
          </>
        ) : null}

        {prevChapter && (
          <button type="button" className={styles.chapterEndSecondary} onClick={() => onGoToChapter(prevChapter)}>
            <ChevronLeft size={16} />
            {t('reader.backToPrevChapter', { number: prevChapter.number })}
          </button>
        )}
      </div>

      <TelegramCta placement="reader" />

      <div className={styles.chapterEndReactions}>
        <ReactionButtons mangaId={mangaId} chapterId={chapter.id} />
      </div>

      <div className={styles.chapterEndComments}>
        <CommentSection mangaId={mangaId} chapterId={chapter.id} />
      </div>
    </div>
  )
}
