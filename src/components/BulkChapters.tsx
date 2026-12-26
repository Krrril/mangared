import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Layers, X } from 'lucide-react'
import { useAuth } from '../services/auth/AuthContext'
import { addChapter } from '../services/originals/api'
import { UploadError, uploadFile } from '../services/upload/api'
import { ARCHIVE_EXTENSIONS, IMAGE_TYPES, importPages, type ImportResult } from '../lib/pageImport'
import { MAX_BATCH_CHAPTERS, readBatch, type BatchChapter } from '../lib/chapterBatch'
import styles from './BulkChapters.module.css'

const PARALLEL = 4
const WAIT_MS = 30_000
const RETRIES = 2

interface Row {
  id: string
  label: string
  number: string
  files: BatchChapter['files']
  done: boolean
  progress: { done: number; total: number } | null
  error: string | null
}

interface Props {
  mangaId: string
  existingNumbers: number[]
  /** Опубликованная работа: новые главы видны читателям сразу. */
  published: boolean
  onUploaded: () => void
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Несколько глав за раз: папки в архиве или архив на главу. */
export default function BulkChapters({ mangaId, existingNumbers, published, onUploaded }: Props) {
  const { t } = useTranslation()
  const { token } = useAuth()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<Row[]>([])
  const [skipped, setSkipped] = useState<ImportResult['skipped']>([])
  const [reading, setReading] = useState(false)
  const [running, setRunning] = useState(false)
  // Сколько страниц сейчас ждут из-за ограничения сервера.
  const [waiting, setWaiting] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const stop = useRef(false)
  const [canPickFolder] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches)

  // Уход со страницы обрывает загрузку, браузер должен переспросить.
  useEffect(() => {
    if (!running) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [running])

  useEffect(
    () => () => {
      stop.current = true
    },
    [],
  )

  function patch(id: string, change: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...change } : r)))
  }

  async function handleSelect(list: FileList | null) {
    const selected = Array.from(list ?? [])
    if (selected.length === 0) return
    setReading(true)
    setMessage(null)
    try {
      const batch = await readBatch(selected)
      setSkipped(batch.skipped)
      setRows(
        batch.chapters.slice(0, MAX_BATCH_CHAPTERS).map((c) => ({
          id: crypto.randomUUID(),
          label: c.label,
          number: c.number === null ? '' : String(c.number),
          files: c.files,
          done: false,
          progress: null,
          error: null,
        })),
      )
      if (batch.chapters.length === 0) setMessage(t('creator.bulk.nothing'))
      else if (batch.chapters.length > MAX_BATCH_CHAPTERS) setMessage(t('creator.bulk.tooMany', { max: MAX_BATCH_CHAPTERS }))
    } finally {
      setReading(false)
    }
  }

  /** Что мешает загрузить строку: нет номера, такая глава уже есть или номер повторяется. */
  function problem(row: Row): 'noNumber' | 'exists' | 'duplicate' | null {
    const number = Number(row.number)
    if (!row.number || !(number > 0)) return 'noNumber'
    if (existingNumbers.includes(number)) return 'exists'
    if (rows.some((other) => other.id !== row.id && !other.done && Number(other.number) === number)) return 'duplicate'
    return null
  }

  const queue = rows.filter((r) => !r.done && problem(r) !== 'exists')
  const blocked = queue.some((r) => problem(r) !== null)

  async function uploadPage(file: File): Promise<string> {
    let failures = 0
    for (;;) {
      if (stop.current) throw new Error(t('creator.bulk.stopped'))
      try {
        const result = await uploadFile(token!, file, 'pages')
        return result.url
      } catch (err) {
        if (err instanceof UploadError && err.status === 429) {
          setWaiting((n) => n + 1)
          await sleep(WAIT_MS)
          setWaiting((n) => n - 1)
        } else if (++failures > RETRIES) {
          throw err
        } else {
          await sleep(2000)
        }
      }
    }
  }

  async function uploadChapter(row: Row) {
    const files: File[] = []
    for (const source of row.files) {
      const file = await source.load().catch(() => null)
      // Главу с дырой не публикуем.
      if (!file) throw new Error(t('creator.bulk.badPage', { name: source.name }))
      files.push(file)
    }
    const prepared = await importPages(files)
    if (prepared.skipped.length) throw new Error(t('creator.bulk.badPage', { name: prepared.skipped[0].name }))

    const urls: string[] = new Array(prepared.pages.length)
    let next = 0
    let done = 0
    let failed = false
    patch(row.id, { progress: { done: 0, total: urls.length }, error: null })
    async function worker() {
      while (next < urls.length && !failed) {
        const index = next++
        try {
          urls[index] = await uploadPage(prepared.pages[index])
        } catch (err) {
          failed = true
          throw err
        }
        patch(row.id, { progress: { done: ++done, total: urls.length } })
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    await addChapter(token!, mangaId, { number: Number(row.number), title: undefined, pages: urls })
  }

  async function start() {
    if (!token || blocked || queue.length === 0) return
    stop.current = false
    setRunning(true)
    setMessage(null)
    for (const row of queue) {
      if (stop.current) break
      try {
        await uploadChapter(row)
        patch(row.id, { done: true, progress: null })
        onUploaded()
      } catch (err) {
        // Дальше не идём: автор должен увидеть, что случилось, и запустить снова.
        patch(row.id, { progress: null, error: err instanceof Error ? err.message : t('creator.genericError') })
        break
      }
    }
    setRunning(false)
  }

  if (!open) {
    return (
      <button type="button" className={styles.openButton} onClick={() => setOpen(true)}>
        <Layers size={16} />
        {t('creator.bulk.button')}
      </button>
    )
  }

  return (
    <section className={styles.panel}>
      <div className={styles.head}>
        <h3>{t('creator.bulk.button')}</h3>
        {!running && (
          <button
            type="button"
            className={styles.close}
            aria-label={t('creator.bulk.close') ?? ''}
            onClick={() => {
              setOpen(false)
              setRows([])
              setSkipped([])
              setMessage(null)
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
      <p className={styles.note}>{t('creator.bulk.intro')}</p>
      <p className={styles.note}>{published ? t('creator.bulk.publishedNow') : t('creator.bulk.draftNote')}</p>

      {!running && (
        <div className={styles.pickers}>
          <label className={styles.picker}>
            {t('creator.bulk.pickFiles')}
            <input
              type="file"
              multiple
              accept={[...ARCHIVE_EXTENSIONS, ...IMAGE_TYPES].join(',')}
              onChange={(e) => {
                handleSelect(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
          {canPickFolder && (
            <label className={styles.picker}>
              {t('creator.bulk.pickFolder')}
              <input
                type="file"
                multiple
                {...{ webkitdirectory: '' }}
                onChange={(e) => {
                  handleSelect(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
          )}
        </div>
      )}

      {reading && <p className={styles.note}>{t('creator.bulk.reading')}</p>}
      {message && <p className={styles.warn}>{message}</p>}
      {skipped.length > 0 && (
        <p className={styles.note}>
          {t('creator.bulk.skipped', { count: skipped.length })} {skipped.slice(0, 3).map((s) => s.name).join(', ')}
        </p>
      )}

      {rows.length > 0 && (
        <ul className={styles.list}>
          {rows.map((row) => {
            const issue = row.done ? null : problem(row)
            return (
              <li key={row.id} className={styles.row}>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  className={styles.number}
                  value={row.number}
                  disabled={running || row.done}
                  aria-label={t('creator.detail.chapterNumber') ?? ''}
                  onChange={(e) => patch(row.id, { number: e.target.value })}
                />
                <span className={styles.label}>{row.label}</span>
                <span className={styles.count}>{t('creator.detail.pageCount', { count: row.files.length })}</span>
                <span className={row.done ? styles.ok : !row.progress && (row.error || (issue && issue !== 'exists')) ? styles.warn : styles.note} role="status">
                  {row.done
                    ? t('creator.bulk.done')
                    : row.progress
                      ? t('creator.bulk.progress', row.progress)
                      : (row.error ?? (issue ? t(`creator.bulk.${issue}`) : ''))}
                </span>
                {!running && !row.done && (
                  <button type="button" className={styles.close} aria-label={t('creator.bulk.remove') ?? ''} onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}>
                    <X size={14} />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {waiting > 0 && <p className={styles.warn}>{t('creator.bulk.waiting')}</p>}

      {running ? (
        <button type="button" className={styles.picker} onClick={() => (stop.current = true)}>
          {t('creator.bulk.stop')}
        </button>
      ) : (
        queue.length > 0 && (
          <button type="button" className={styles.start} onClick={start} disabled={blocked}>
            {t('creator.bulk.start', { count: queue.length })}
          </button>
        )
      )}
    </section>
  )
}
