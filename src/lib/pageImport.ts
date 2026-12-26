/**
 * Импорт страниц из того, что выгружают программы для рисования (Clip Studio
 * Paint, Krita, ibisPaint, Procreate, Photoshop и другие): отдельные картинки,
 * архив ZIP или CBZ, длинная вебтун-лента. Всё происходит в браузере, на сервер
 * уходят уже готовые страницы обычной загрузкой.
 */

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const ARCHIVE_EXTENSIONS = ['.zip', '.cbz']
/** Столько страниц в главе принимает сервер (см. server/src/routes/originals.ts). */
export const MAX_PAGES = 300

const MAX_UPLOAD_SIZE = 10 * 1024 * 1024
const MAX_ENTRY_SIZE = 60 * 1024 * 1024
const MAX_ARCHIVE_TOTAL = 800 * 1024 * 1024

export type SkipReason = 'unsupported' | 'broken' | 'tooBig' | 'limit' | 'archive'

export interface ImportResult {
  pages: File[]
  skipped: { name: string; reason: SkipReason }[]
  /** Сколько длинных лент нарезано на страницы. */
  sliced: number
  /** Сколько слишком тяжёлых картинок пережато, чтобы пройти лимит загрузки. */
  compressed: number
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Порядок «1, 2, 10», а не «1, 10, 2». */
export function sortByName<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((a, b) => collator.compare(a.name, b.name))
}

export function isArchive(name: string) {
  return ARCHIVE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext))
}

function imageTypeByName(name: string): string | null {
  const lower = name.toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  return null
}

/** Служебные файлы архиваторов и системы: их не считаем ни страницами, ни ошибками. */
export function isJunk(path: string) {
  const parts = path.split('/')
  const base = parts[parts.length - 1]
  return parts.includes('__MACOSX') || base.startsWith('.') || base.toLowerCase() === 'thumbs.db'
}

async function inflate(data: Blob, limit: number): Promise<Blob | null> {
  const reader = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const chunks: BlobPart[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return new Blob(chunks)
    total += value.byteLength
    if (total > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value as BlobPart)
  }
}

/** Картинка внутри архива: путь с папками и распаковка по требованию. */
export interface ArchiveImage {
  path: string
  /** null — распакованный файл оказался больше разрешённого. */
  load: () => Promise<File | null>
}

/**
 * Читает оглавление ZIP/CBZ в конце файла. Сами картинки распаковываются только
 * вызовом load(), поэтому большой архив с десятками глав не ложится в память
 * целиком. ZIP64 (архивы больше 4 ГБ) и пароли не поддерживаются.
 */
export async function listArchive(file: File): Promise<{ images: ArchiveImage[]; skipped: ImportResult['skipped'] }> {
  const tailStart = Math.max(0, file.size - 65557)
  const tail = new DataView(await file.slice(tailStart).arrayBuffer())
  let end = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) {
      end = i
      break
    }
  }
  if (end < 0) throw new Error('not a zip')
  const count = tail.getUint16(end + 10, true)
  const dirSize = tail.getUint32(end + 12, true)
  const dirOffset = tail.getUint32(end + 16, true)
  if (count === 0xffff || dirOffset === 0xffffffff) throw new Error('zip64')

  const dir = new DataView(await file.slice(dirOffset, dirOffset + dirSize).arrayBuffer())
  const decoder = new TextDecoder()
  const entries: { name: string; method: number; encrypted: boolean; packed: number; size: number; offset: number }[] = []
  let at = 0
  for (let i = 0; i < count; i++) {
    if (dir.getUint32(at, true) !== 0x02014b50) throw new Error('bad zip directory')
    const nameLength = dir.getUint16(at + 28, true)
    entries.push({
      // Архиватор Windows пишет пути с обратной чертой.
      name: decoder.decode(new Uint8Array(dir.buffer, at + 46, nameLength)).replace(/\\/g, '/'),
      method: dir.getUint16(at + 10, true),
      encrypted: (dir.getUint16(at + 8, true) & 1) === 1,
      packed: dir.getUint32(at + 20, true),
      size: dir.getUint32(at + 24, true),
      offset: dir.getUint32(at + 42, true),
    })
    at += 46 + nameLength + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true)
  }

  const images: ArchiveImage[] = []
  const skipped: ImportResult['skipped'] = []
  for (const entry of sortByName(entries)) {
    if (entry.name.endsWith('/') || isJunk(entry.name)) continue
    const type = imageTypeByName(entry.name)
    if (!type) {
      skipped.push({ name: entry.name, reason: 'unsupported' })
      continue
    }
    if (entry.encrypted || (entry.method !== 0 && entry.method !== 8)) {
      skipped.push({ name: entry.name, reason: 'broken' })
      continue
    }
    if (entry.size > MAX_ENTRY_SIZE) {
      skipped.push({ name: entry.name, reason: 'tooBig' })
      continue
    }
    images.push({
      path: entry.name,
      load: async () => {
        const header = new DataView(await file.slice(entry.offset, entry.offset + 30).arrayBuffer())
        const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true)
        const packed = file.slice(start, start + entry.packed)
        const data = entry.method === 0 ? packed : await inflate(packed, MAX_ENTRY_SIZE)
        return data ? new File([data], entry.name.split('/').pop()!, { type }) : null
      },
    })
  }
  return { images, skipped }
}

/** Все картинки архива одной главой. */
export async function readArchive(file: File): Promise<Pick<ImportResult, 'pages' | 'skipped'>> {
  const { images, skipped } = await listArchive(file)
  const pages: File[] = []
  let total = 0
  for (const image of images) {
    if (pages.length >= MAX_PAGES) {
      skipped.push({ name: image.path, reason: 'limit' })
      continue
    }
    try {
      const page = await image.load()
      if (!page || total + page.size > MAX_ARCHIVE_TOTAL) {
        skipped.push({ name: image.path, reason: 'tooBig' })
        continue
      }
      total += page.size
      pages.push(page)
    } catch {
      skipped.push({ name: image.path, reason: 'broken' })
    }
  }
  return { pages, skipped }
}

/** Лента — картинка намного выше обычной страницы (у страницы манги отношение около 1,5). */
export function isLongStrip(width: number, height: number) {
  return height > width * 3 && height > 3000
}

/**
 * Где резать ленту: середина пустой полосы (однотонные строки подряд), ближайшей
 * к желаемой высоте. quiet[i] описывает строку from + i. Если пустых полос нет,
 * режем ровно по желаемой высоте.
 */
export function chooseCut(quiet: boolean[], from: number, target: number, minRun = 8): number {
  let best: number | null = null
  let runStart = -1
  for (let i = 0; i <= quiet.length; i++) {
    if (i < quiet.length && quiet[i]) {
      if (runStart < 0) runStart = i
      continue
    }
    if (runStart >= 0 && i - runStart >= minRun) {
      // Внутри широкой пустой полосы берём точку, ближайшую к цели, с отступом от краёв.
      const low = from + runStart + Math.floor(minRun / 2)
      const high = from + i - Math.ceil(minRun / 2)
      const cut = Math.min(Math.max(target, low), high)
      if (best === null || Math.abs(cut - target) < Math.abs(best - target)) best = cut
    }
    runStart = -1
  }
  return best ?? target
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/** Какие строки участка однотонные. Ширину сжимаем до 200 точек, высоту не трогаем. */
function quietRows(image: ImageBitmap, from: number, height: number): boolean[] {
  const width = Math.min(200, image.width)
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, from, image.width, height, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  const rows: boolean[] = []
  for (let y = 0; y < height; y++) {
    let min = 255
    let max = 0
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4
      const light = (data[p] * 3 + data[p + 1] * 6 + data[p + 2]) / 10
      if (light < min) min = light
      if (light > max) max = light
    }
    rows.push(max - min < 12)
  }
  return rows
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode failed'))), type, quality),
  )
}

/** Вырезает кусок картинки и кодирует его так, чтобы он прошёл лимит загрузки. */
async function renderPart(image: ImageBitmap, top: number, height: number, outWidth: number, name: string, sourceType: string) {
  const outHeight = Math.max(1, Math.round((height * outWidth) / image.width))
  const canvas = makeCanvas(outWidth, outHeight)
  const context = canvas.getContext('2d')!
  const draw = () => context.drawImage(image, 0, top, image.width, height, 0, 0, outWidth, outHeight)

  if (sourceType !== 'image/jpeg') {
    draw()
    const png = await toBlob(canvas, 'image/png')
    if (png.size <= MAX_UPLOAD_SIZE) return new File([png], `${name}.png`, { type: 'image/png' })
  }
  // JPEG не хранит прозрачность: без белой подложки прозрачные места станут чёрными.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, outWidth, outHeight)
  draw()
  let jpeg = await toBlob(canvas, 'image/jpeg', 0.92)
  if (jpeg.size > MAX_UPLOAD_SIZE) jpeg = await toBlob(canvas, 'image/jpeg', 0.8)
  return new File([jpeg], `${name}.jpg`, { type: 'image/jpeg' })
}

async function prepareImage(file: File): Promise<{ files: File[]; sliced: boolean; compressed: boolean }> {
  const image = await createImageBitmap(file)
  try {
    const { width, height } = image
    const base = file.name.replace(/\.[^.]+$/, '')

    if (isLongStrip(width, height)) {
      const target = width * 2
      const files: File[] = []
      let top = 0
      while (height - top > target * 1.4) {
        const from = top + Math.round(target * 0.6)
        const to = Math.min(height, top + Math.round(target * 1.4))
        const cut = chooseCut(quietRows(image, from, to - from), from, top + target)
        files.push(await renderPart(image, top, cut - top, width, `${base}-${String(files.length + 1).padStart(3, '0')}`, file.type))
        top = cut
      }
      files.push(await renderPart(image, top, height - top, width, `${base}-${String(files.length + 1).padStart(3, '0')}`, file.type))
      return { files, sliced: true, compressed: false }
    }

    if (file.size > MAX_UPLOAD_SIZE) {
      return { files: [await renderPart(image, 0, height, Math.min(width, 2000), base, file.type)], sliced: false, compressed: true }
    }
    return { files: [file], sliced: false, compressed: false }
  } finally {
    image.close()
  }
}

/** Всё, что выбрал автор (картинки и архивы), превращает в список готовых страниц по порядку. */
export async function importPages(selected: File[], freeSlots = MAX_PAGES): Promise<ImportResult> {
  const result: ImportResult = { pages: [], skipped: [], sliced: 0, compressed: 0 }
  const images: File[] = []

  for (const file of sortByName(selected)) {
    if (isArchive(file.name)) {
      try {
        const content = await readArchive(file)
        images.push(...content.pages)
        result.skipped.push(...content.skipped)
      } catch {
        result.skipped.push({ name: file.name, reason: 'archive' })
      }
    } else if (IMAGE_TYPES.includes(file.type)) {
      images.push(file)
    } else {
      result.skipped.push({ name: file.name, reason: 'unsupported' })
    }
  }

  for (const image of images) {
    if (image.size > MAX_ENTRY_SIZE) {
      result.skipped.push({ name: image.name, reason: 'tooBig' })
      continue
    }
    try {
      const prepared = await prepareImage(image)
      if (result.pages.length + prepared.files.length > freeSlots) {
        result.skipped.push({ name: image.name, reason: 'limit' })
        continue
      }
      result.pages.push(...prepared.files)
      if (prepared.sliced) result.sliced++
      if (prepared.compressed) result.compressed++
    } catch {
      result.skipped.push({ name: image.name, reason: 'broken' })
    }
  }
  return result
}
