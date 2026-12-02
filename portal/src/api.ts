const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export type Verified = {
  valid: boolean
  status: 'issued' | 'revoked'
  code: string
  name: string
  course: string
  issued_at: string | null
  image: string | null
}

export type Lookup = { kind: 'found'; cert: Verified } | { kind: 'missing' } | { kind: 'error' }

/** Ask the API whether a certificate ID is real. */
export async function verify(code: string, signal?: AbortSignal): Promise<Lookup> {
  try {
    const res = await fetch(`${BASE}/api/certificates/verify/${encodeURIComponent(code)}/`, { signal, headers: { Accept: 'application/json' } })
    if (res.status === 404) return { kind: 'missing' }
    if (!res.ok) return { kind: 'error' }
    return { kind: 'found', cert: (await res.json()) as Verified }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return { kind: 'error' }
  }
}

/** "cm7k3d9qx2" → "CM-7K3D-9QX2" as the user types. */
export function formatCode(raw: string) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^CM/, '').slice(0, 8)
  return s ? `CM-${s.slice(0, 4)}${s.length > 4 ? `-${s.slice(4)}` : ''}` : ''
}

export const isCode = (s: string) => /^CM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(s)
