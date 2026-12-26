/** Ссылка из пользовательских данных безопасна для href, только если это http(s). Остальное (javascript:, data:) не рисуем. */
export function isHttpUrl(url: string | null | undefined): url is string {
  return !!url && /^https?:\/\//i.test(url.trim())
}
