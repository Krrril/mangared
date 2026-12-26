/**
 * Раскладывает выбранные файлы по главам: глава — это папка с картинками
 * (внутри ZIP/CBZ или выбранной папки) либо отдельный архив без папок.
 */
import { IMAGE_TYPES, isArchive, isJunk, listArchive, sortByName, type ImportResult } from './pageImport'

/** Столько глав за один заход: больше неудобно проверять глазами и долго грузить. */
export const MAX_BATCH_CHAPTERS = 50

export interface BatchChapter {
  /** Имя папки или архива, как у автора на компьютере. */
  label: string
  /** null — номера в названии нет, автор впишет сам. */
  number: number | null
  files: { name: string; load: () => Promise<File | null> }[]
}

const MARKED = /(?:глава|гл\.?|chapter|chap|ch\.?|episode|ep\.?|эпизод)[\s._#№-]*(\d+(?:[.,]\d+)?)/i

/** «Том 2 глава 15.5» → 15.5; без слова «глава» берём последнее число в названии. */
export function chapterNumber(label: string): number | null {
  const name = label.replace(/\.(zip|cbz)$/i, '')
  const found = name.match(MARKED)?.[1] ?? name.match(/\d+(?:[.,]\d+)?/g)?.pop()
  if (!found) return null
  const value = Number(found.replace(',', '.'))
  return value > 0 ? value : null
}

interface Source {
  /** Архив, из которого файл; пусто для файлов из папки. */
  archive: string
  path: string
  load: () => Promise<File | null>
}

export function groupChapters(sources: Source[]): BatchChapter[] {
  const groups = new Map<string, { archive: string; dir: string; files: BatchChapter['files'] }>()
  for (const source of sources) {
    if (isJunk(source.path)) continue
    const parts = source.path.split('/')
    const name = parts.pop()!
    const dir = parts.join('/')
    const key = source.archive + '\n' + dir
    if (!groups.has(key)) groups.set(key, { archive: source.archive, dir, files: [] })
    groups.get(key)!.files.push({ name, load: source.load })
  }
  const perArchive = new Map<string, number>()
  for (const { archive } of groups.values()) perArchive.set(archive, (perArchive.get(archive) ?? 0) + 1)
  const chapters = [...groups.values()].map(({ archive, dir, files }) => {
    const folder = dir.split('/').pop() ?? ''
    const fromFolder = chapterNumber(folder)
    // Архив с одной главой: номер можно взять из его имени. Если глав несколько, имя архива общее и номером не служит.
    const alone = !!archive && perArchive.get(archive) === 1
    return {
      label: ((alone && fromFolder === null) || !folder ? archive : folder) || files[0].name,
      number: fromFolder ?? (alone ? chapterNumber(archive) : null),
      files: sortByName(files),
    }
  })
  return chapters.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.label.localeCompare(b.label, undefined, { numeric: true }))
}

export async function readBatch(selected: File[]): Promise<{ chapters: BatchChapter[]; skipped: ImportResult['skipped'] }> {
  const sources: Source[] = []
  const skipped: ImportResult['skipped'] = []
  for (const file of sortByName(selected)) {
    const path = file.webkitRelativePath || file.name
    if (isArchive(file.name)) {
      try {
        const content = await listArchive(file)
        sources.push(...content.images.map((image) => ({ archive: file.name, path: image.path, load: image.load })))
        skipped.push(...content.skipped)
      } catch {
        skipped.push({ name: file.name, reason: 'archive' })
      }
    } else if (IMAGE_TYPES.includes(file.type)) {
      sources.push({ archive: '', path, load: async () => file })
    } else if (!isJunk(path)) {
      skipped.push({ name: path, reason: 'unsupported' })
    }
  }
  return { chapters: groupChapters(sources), skipped }
}
