import type { NextFunction, Request, Response } from 'express'
import type { z } from 'zod'
import { WalletError } from '../services/wallet.js'

/** WalletError превращаем в ответ с кодом, по которому фронтенд выбирает перевод. */
export function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await fn(req, res)
    } catch (err) {
      if (err instanceof WalletError) {
        res.status(err.status).json({ error: err.message, code: err.code })
        return
      }
      next(err)
    }
  }
}

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new WalletError(400, 'bad_request', 'Некорректные данные')
  return parsed.data
}
