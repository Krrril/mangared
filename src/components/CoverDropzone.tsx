import { useEffect, useRef, useState } from 'react'
import { ImagePlus, RotateCw, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../services/auth/AuthContext'
import { uploadFile } from '../services/upload/api'
import styles from './CoverDropzone.module.css'

const MAX_SIZE_MB = 10
// JPG и PNG перед отправкой сжимаются (см. upload/compress.ts), поэтому на входе принимаем крупнее.
const MAX_COMPRESSIBLE_MB = 40
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

interface Props {
  value: string | null
  onChange: (url: string | null) => void
  /** Логическая папка в R2 — 'covers' для обложек тайтлов (по умолчанию), 'avatars' для аватара автора. */
  folder?: 'covers' | 'avatars' | 'cards'
  /** Своя подпись вместо «перетащите обложку». */
  prompt?: string
  /** Пока файл грузится или не загрузился, value ещё не содержит того, что видно в превью. */
  onStatusChange?: (status: UploadStatus) => void
}

export type UploadStatus = 'idle' | 'uploading' | 'failed'

/** Загрузка обложки/аватара: drag&drop или клик, превью сразу (до ответа сервера), прогресс, retry при ошибке. */
export default function CoverDropzone({ value, onChange, folder = 'covers', prompt, onStatusChange }: Props) {
  const { t } = useTranslation()
  const { token } = useAuth()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragActive, setDragActive] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const status: UploadStatus = progress !== null ? 'uploading' : error ? 'failed' : 'idle'

  useEffect(() => {
    onStatusChange?.(status)
  }, [status, onStatusChange])

  async function upload(file: File) {
    if (!ACCEPTED.includes(file.type)) {
      setError(t('creator.cover.invalidType'))
      return
    }
    const maxMb = file.type === 'image/webp' ? MAX_SIZE_MB : MAX_COMPRESSIBLE_MB
    if (file.size > maxMb * 1024 * 1024) {
      setError(t('creator.cover.tooLarge', { mb: maxMb }))
      return
    }

    setError(null)
    setPendingFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setProgress(0)

    try {
      const result = await uploadFile(token!, file, folder, setProgress)
      onChange(result.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('creator.cover.uploadFailed'))
    } finally {
      setProgress(null)
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragActive(false)
    const file = e.dataTransfer.files[0]
    if (file) upload(file)
  }

  const shownUrl = previewUrl ?? value

  return (
    <div
      className={`${styles.zone} ${dragActive ? styles.zoneActive : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragActive(true)
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(',')}
        className={styles.hiddenInput}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) upload(file)
          e.target.value = ''
        }}
      />

      {shownUrl ? (
        <img src={shownUrl} alt="" className={styles.preview} />
      ) : (
        <div className={styles.placeholder}>
          <ImagePlus size={28} />
          <span>{prompt ?? t('creator.cover.prompt')}</span>
        </div>
      )}

      {progress !== null && (
        <div className={styles.progressOverlay}>
          <div className={styles.progressBar} style={{ width: `${progress}%` }} />
        </div>
      )}

      {error && (
        <div className={styles.errorOverlay}>
          <span>{error}</span>
          <button
            type="button"
            className={styles.retryButton}
            onClick={(e) => {
              e.stopPropagation()
              if (pendingFile) upload(pendingFile)
            }}
          >
            <RotateCw size={13} />
            {t('creator.retry')}
          </button>
        </div>
      )}

      {/* После оверлея ошибки, чтобы неудачный файл можно было убрать. */}
      {progress === null && (shownUrl || error) && (
        <button
          type="button"
          className={styles.removeButton}
          onClick={(e) => {
            e.stopPropagation()
            setPreviewUrl(null)
            // при ошибке убираем только неудачный файл, прежняя картинка остаётся
            if (error) setError(null)
            else onChange(null)
          }}
          aria-label={t('creator.cover.remove') ?? ''}
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
