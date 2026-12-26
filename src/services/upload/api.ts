import { API_BASE } from '../../config/api'
import i18n from '../../i18n'
import { compressImage } from './compress'

export type UploadFolder = 'covers' | 'pages' | 'avatars' | 'cards'

export interface UploadResult {
  url: string
  key: string
}

/*
  Отдельный от authorizedFetch путь — тот всегда ставит
  Content-Type: application/json, что ломает multipart/form-data.
  XMLHttpRequest, а не fetch — только у него есть событие прогресса
  загрузки (upload.onprogress), нужное для превью с прогресс-баром.
*/
/** status нужен, чтобы отличить «слишком часто» (429) от настоящей ошибки. */
export class UploadError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export async function uploadFile(
  token: string,
  file: File,
  folder: UploadFolder,
  onProgress?: (percent: number) => void,
): Promise<UploadResult> {
  const body = await compressImage(file, folder)
  return new Promise((resolve, reject) => {
    const formData = new FormData()
    formData.append('file', body)
    formData.append('folder', folder)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/upload`)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }

    xhr.onload = () => {
      let body: unknown
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        body = null
      }
      if (xhr.status >= 200 && xhr.status < 300 && body) {
        resolve(body as UploadResult)
      } else {
        const message = body && typeof body === 'object' && 'error' in body ? String((body as { error: unknown }).error) : i18n.t('errors.uploadFailed', { status: xhr.status })
        reject(new UploadError(message, xhr.status))
      }
    }
    xhr.onerror = () => reject(new Error(i18n.t('errors.uploadNetwork')))

    xhr.send(formData)
  })
}
