import rateLimit from 'express-rate-limit'
import { clientKey } from '../utils/clientKey.js'

/**
 * Лимит запросов на IP клиента для пишущих действий. Ключ — clientKey()
 * (CF-Connecting-IP), а не req.ip: при trust proxy=true req.ip берётся из
 * X-Forwarded-For, который клиент может подставить сам и обойти лимит.
 * Превышение — 429 с понятным текстом и code='rate_limited' (фронтенд
 * показывает текст на языке интерфейса).
 */
export function ipRateLimit(windowMs: number, limit: number, message: string) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: clientKey,
    validate: { keyGeneratorIpFallback: false },
    message: { error: message, code: 'rate_limited' },
  })
}
