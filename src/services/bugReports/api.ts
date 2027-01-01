import { API_BASE } from '../../config/api'

export interface BugReportInput {
  text: string
  contact: string
  page: string
  website: string
}

/** Возвращает код ответа; 0, если до сервера не достучались. */
export async function sendBugReport(input: BugReportInput, token: string | null): Promise<number> {
  try {
    const res = await fetch(`${API_BASE}/bug-reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(input),
    })
    return res.status
  } catch {
    return 0
  }
}

/** Читалка сообщает о главе, где страница не открылась ни по одному адресу. Ответ не нужен. */
export function reportBrokenChapter(titleId: string, chapterId: string, language: string): void {
  fetch(`${API_BASE}/bug-reports/reader`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titleId, chapterId, language }),
    keepalive: true,
  }).catch(() => {})
}
