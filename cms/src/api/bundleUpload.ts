/** A bundle picked for upload: a .zip, or files with their folder paths. */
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

