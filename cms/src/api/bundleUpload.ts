import { api } from './client'

/** What the editor will upload when the activity is saved. */
export type PendingBundle = { kind: 'zip'; file: File } | { kind: 'files'; files: { file: File; path: string }[] }

/** The picked .zip, or the files with their folder paths, as the server reads them. */
export function bundleForm(p: PendingBundle) {
  const fd = new FormData()
  if (p.kind === 'zip') fd.append('zip', p.file)
  else
    p.files.forEach(({ file, path }) => {
      fd.append('files', file)
      fd.append('paths', path)
    })
  return fd
}

/** Send the pending files to the server; called after the activity itself is saved. */
export async function uploadBundle(exerciseId: number, p: PendingBundle) {
  return api(`/cms/exercises/${exerciseId}/bundle/`, { method: 'POST', body: bundleForm(p) })
}
