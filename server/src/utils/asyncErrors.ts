/**
 * Express 4 не ловит ошибки из async-обработчиков: отклонённый Promise не
 * доходит до общего перехватчика, а Node по умолчанию на этом завершает весь
 * процесс. Достаточно было одного кривого запроса (например, нулевой байт в
 * адресе), чтобы база вернула ошибку и сервер упал для всех.
 *
 * Здесь две защиты:
 *   1. ошибка любого обработчика уходит в next(err), клиент получает 500;
 *   2. всё, что отклонилось вне запроса (фоновые задачи), пишется в журнал и
 *      не роняет сервер.
 *
 * Импортируется один раз в index.ts. При переходе на Express 5 файл не нужен.
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const Layer = require('express/lib/router/layer')

// То же, что оригинальный handle_request в express/lib/router/layer.js, плюс разбор Promise.
Layer.prototype.handle_request = function handleRequest(this: { handle: (...args: unknown[]) => unknown }, req: unknown, res: unknown, next: (err?: unknown) => void) {
  const handle = this.handle
  if (handle.length > 3) return next() // это перехватчик ошибок, не обычный обработчик
  try {
    const result = handle(req, res, next) as PromiseLike<unknown> | undefined
    if (result && typeof result.then === 'function') result.then(undefined, next)
  } catch (err) {
    next(err)
  }
}

process.on('unhandledRejection', (reason) => {
  console.error('Необработанная ошибка вне запроса:', reason)
})
