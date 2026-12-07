import { API_BASE, api, auth } from './client'

export type Uploaded = { path: string; url: string; size: number }

/** /media/… paths are served by the API; make them playable from the CMS. */
export const mediaSrc = (v: string) => (v.startsWith('/') ? `${API_BASE}${v}` : v)

/**
 * Upload a video or image to POST /cms/uploads/ with progress (fetch can't report upload
 * progress, so this uses XHR). Returns the /media/ path to store on the item.
 */
export async function uploadMedia(file: File, kind: 'video' | 'image', onProgress: (pct: number) => void, signal?: AbortSignal): Promise<Uploaded> {
  // A cheap signed-in call first, so an expired access token is refreshed before a long upload.
  await api('/cms/me/')
  const t = auth.get()
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/api/cms/uploads/`)
    if (t) xhr.setRequestHeader('Authorization', `Bearer ${t.access}`)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((100 * e.loaded) / e.total))
    xhr.onload = () => {
      let data: unknown = null
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        // not JSON
      }
      if (xhr.status === 201) return resolve(data as Uploaded)
      const msg = (data as { file?: string[]; kind?: string[]; detail?: string } | null)
      reject(new Error(msg?.file?.[0] ?? msg?.kind?.[0] ?? msg?.detail ?? (xhr.status === 413 ? 'The file is too big for the server.' : 'Upload failed. Try again.')))
    }
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'))
    xhr.onabort = () => reject(new Error('Upload cancelled'))
    signal?.addEventListener('abort', () => xhr.abort())
    const fd = new FormData()
    fd.append('kind', kind)
    fd.append('file', file)
    xhr.send(fd)
  })
}
