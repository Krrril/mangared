/*
  Сжимаем картинку в браузере перед отправкой: читателю грузить меньше, а
  хранилище не растёт впустую. Любая ошибка или «стало не меньше» означает
  отправку исходного файла, так что хуже от этого не становится.
*/

/** Шире этого на экране не нужно. */
const MAX_WIDTH: Record<string, number> = { pages: 1600, covers: 1000, avatars: 512 }
const DEFAULT_WIDTH = 1200
/** Больше этого площадь холста не берёт Safari на телефонах: такие ленты отправляем как есть. */
const MAX_AREA = 16_000_000
const QUALITY = 0.85

async function compress(file: File, folder: string): Promise<File> {
  // WebP не трогаем: он уже сжат и может быть анимированным.
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') return file
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, (MAX_WIDTH[folder] ?? DEFAULT_WIDTH) / bitmap.width)
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    if (width * height > MAX_AREA) return file

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return file
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', QUALITY))
    // Браузер без поддержки WebP молча отдаёт PNG: тогда оставляем оригинал.
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' })
  } finally {
    bitmap.close()
  }
}

// Глава грузится десятками файлов сразу. Разом все не распаковываем: на телефоне не хватит памяти.
const LIMIT = 2
let active = 0
const waiting: (() => void)[] = []

export async function compressImage(file: File, folder: string): Promise<File> {
  while (active >= LIMIT) await new Promise<void>((resolve) => waiting.push(resolve))
  active++
  try {
    return await compress(file, folder)
  } catch {
    return file
  } finally {
    active--
    waiting.shift()?.()
  }
}
