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
