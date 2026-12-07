import { api, type BundleCode } from './client'

/** What the editor will upload when the activity is saved. */
export type PendingBundle = { kind: 'zip'; file: File } | { kind: 'files'; files: { file: File; path: string }[] } | { kind: 'code'; code: BundleCode }

/** Send the pending files to the server; called after the activity itself is saved. */
export async function uploadBundle(exerciseId: number, p: PendingBundle) {
  if (p.kind === 'code') return api(`/cms/exercises/${exerciseId}/bundle/`, { method: 'POST', body: p.code })
  const fd = new FormData()
  if (p.kind === 'zip') fd.append('zip', p.file)
  else
    p.files.forEach(({ file, path }) => {
      fd.append('files', file)
      fd.append('paths', path)
    })
  return api(`/cms/exercises/${exerciseId}/bundle/`, { method: 'POST', body: fd })
}
