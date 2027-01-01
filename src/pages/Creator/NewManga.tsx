import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import RequireAuth from '../../components/RequireAuth'
import CoverDropzone, { type UploadStatus } from '../../components/CoverDropzone'
import GenreRatingFields from '../../components/GenreRatingFields'
import LanguagePicker from '../../components/LanguagePicker'
import HeardFromField, { type HeardFromOption } from '../../components/HeardFromField'
import { CONTENT_LANGUAGES } from '../../constants/languages'
import { useAuth } from '../../services/auth/AuthContext'
import { createManga, getMyMangas } from '../../services/originals/api'
import type { MangaContentType } from '../../services/originals/types'
import type { SelectableAgeRating } from '../../constants/ageRating'
import styles from './Creator.module.css'

const CONTENT_TYPES: MangaContentType[] = ['manga', 'manhwa', 'comic']

function NewMangaForm() {
  const { t } = useTranslation()
  const { token, refreshUser } = useAuth()
  const navigate = useNavigate()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [coverUrl, setCoverUrl] = useState<string | null>(null)
  const [coverStatus, setCoverStatus] = useState<UploadStatus>('idle')
  const [contentType, setContentType] = useState<MangaContentType>('manga')
  // Без значения по умолчанию: язык обязателен и должен быть выбран осознанно.
  const [primaryLanguage, setPrimaryLanguage] = useState<string | null>(null)
  const [genres, setGenres] = useState<string[]>([])
  const [ageRating, setAgeRating] = useState<SelectableAgeRating | null>(null)
  const [agreed, setAgreed] = useState(false)
  // Необязательный вопрос "Как вы о нас узнали?" — только на ПЕРВОЙ
  // публикации (у автора ещё нет ни одного тайтла). Если список тайтлов не
  // загрузился — вопрос просто не показываем, форма от этого не зависит.
  const [isFirstPublication, setIsFirstPublication] = useState(false)
  const [heardFrom, setHeardFrom] = useState<HeardFromOption | null>(null)
  // Контакт для связи (приватный): обязателен на первой публикации, дальше правится в профиле.
  const [contact, setContact] = useState('')

  useEffect(() => {
    if (!token) return
    let cancelled = false
    getMyMangas(token)
      .then((mangas) => {
        if (!cancelled) setIsFirstPublication(mangas.length === 0)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [token])
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!primaryLanguage) {
      setError(t('creator.new.needLanguage'))
      return
    }
    if (genres.length === 0) {
      setError(t('creator.new.needGenre'))
      return
    }
    if (!ageRating) {
      setError(t('creator.new.needAgeRating'))
      return
    }
    if (isFirstPublication && contact.trim().length < 3) {
      setError(t('creator.contact.required'))
      return
    }
    if (!agreed) {
      setError(t('creator.new.mustAgree'))
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const manga = await createManga(token!, {
        title,
        description,
        coverUrl: coverUrl ?? undefined,
        genres,
        contentType,
        ageRating,
        primaryLanguage,
        agreedToRules: true,
        heardFrom: isFirstPublication ? (heardFrom ?? undefined) : undefined,
        contact: isFirstPublication ? contact.trim() : undefined,
      })
      // Это могла быть первая публикация пользователя — на бэкенде она
      // заодно создаёт AuthorProfile (см. getOrCreateAuthorProfile в
      // originals.ts). Без этого authorUsername в контексте оставался бы
      // null до следующего входа, и пункт меню "Мой профиль автора" не
      // появлялся сразу после публикации.
      refreshUser().catch(() => {})
      navigate(`/creator/${manga.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('creator.genericError'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <MainLayout>
      <form className={styles.formPage} onSubmit={handleSubmit}>
        <h1 className={styles.pageTitle}>{t('creator.new.title')}</h1>

        <div className={styles.formRow}>
          <div>
            <label className={styles.label} htmlFor="manga-title">
              {t('creator.new.titleLabel')}
            </label>
            <input
              id="manga-title"
              className={styles.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              minLength={2}
              maxLength={200}
              required
            />

            <label className={styles.label} htmlFor="manga-description">
              {t('creator.new.descriptionLabel')}
            </label>
            <textarea
              id="manga-description"
              className={styles.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              minLength={10}
              maxLength={5000}
              rows={6}
              required
            />

            <label className={styles.label}>{t('creator.new.contentTypeLabel')}</label>
            <div className={styles.segmented}>
              {CONTENT_TYPES.map((ct) => (
                <button
                  key={ct}
                  type="button"
                  className={contentType === ct ? styles.segmentActive : styles.segment}
                  onClick={() => setContentType(ct)}
                >
                  {t(`creator.contentType.${ct}`)}
                </button>
              ))}
            </div>

            <label className={styles.label}>{t('creator.new.primaryLanguageLabel')}</label>
            <LanguagePicker
              options={CONTENT_LANGUAGES}
              value={primaryLanguage}
              onChange={setPrimaryLanguage}
              ariaLabel={t('creator.new.primaryLanguageLabel') ?? ''}
            />
            <p className={styles.hint}>{t('creator.new.primaryLanguageHint')}</p>

            <GenreRatingFields genres={genres} onGenresChange={setGenres} ageRating={ageRating} onAgeRatingChange={setAgeRating} />
          </div>

          <div>
            <label className={styles.label}>{t('creator.new.coverLabel')}</label>
            <CoverDropzone value={coverUrl} onChange={setCoverUrl} onStatusChange={setCoverStatus} />
            {coverStatus === 'idle' && !coverUrl && <p className={styles.coverHint}>{t('creator.new.noCoverHint')}</p>}
          </div>
        </div>

        {isFirstPublication && (
          <div>
            <label className={styles.label} htmlFor="author-contact">
              {t('creator.contact.label')}
            </label>
            <input
              id="author-contact"
              className={styles.input}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={t('creator.contact.placeholder') ?? ''}
              maxLength={200}
              required
            />
            <p className={styles.hint}>{t('creator.contact.hint')}</p>
          </div>
        )}

        {isFirstPublication && <HeardFromField value={heardFrom} onChange={setHeardFrom} />}

        <label className={styles.checkboxRow}>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            {t('creator.new.agreeText')} <Link to="/publishing-rules">{t('creator.new.agreeLink')}</Link>
          </span>
        </label>

        {error && <p className={styles.error}>{error}</p>}

        {coverStatus !== 'idle' && (
          <p className={styles.error} role="status">
            {t(coverStatus === 'uploading' ? 'creator.new.coverUploading' : 'creator.new.coverFailed')}
          </p>
        )}

        <button type="submit" className={styles.primaryButton} disabled={submitting || coverStatus !== 'idle'}>
          {submitting ? t('common.loading') : t('creator.new.submit')}
        </button>
      </form>
    </MainLayout>
  )
}

export default function NewManga() {
  return (
    <RequireAuth>
      <NewMangaForm />
    </RequireAuth>
  )
}
