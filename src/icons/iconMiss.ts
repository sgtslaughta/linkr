/** Negative cache of icon requests that failed (offline target: most external favicons do), so they are not repeated. */
const KEY = 'linkr:icon-miss'
const TTL = 30 * 86_400_000
const MAX = 2000

type Misses = Record<string, number>
let seen: string | null | undefined
let parsed: Misses = Object.create(null)

/** Entries from storage (expiry is checked per lookup); stored JSON is untrusted, so anything off-shape is dropped. Re-parsed only when the raw text changes. */
function read(): Misses {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { /* storage blocked */ }
  if (raw === seen) return parsed
  seen = raw
  parsed = Object.create(null)
  try {
    const j: unknown = raw ? JSON.parse(raw) : null
    if (j && typeof j === 'object' && !Array.isArray(j)) {
      for (const [k, t] of Object.entries(j)) if (typeof t === 'number' && Number.isFinite(t) && t > 0) parsed[k] = t
    }
  } catch { /* bad JSON: start empty */ }
  return parsed
}

function write(m: Misses): void {
  const now = Date.now()
  const keep = Object.entries(m).filter(([, t]) => now - t < TTL).sort((a, b) => b[1] - a[1]).slice(0, MAX)
  try {
    if (keep.length) {
      const json = JSON.stringify(Object.fromEntries(keep))
      localStorage.setItem(KEY, json)
      seen = json // our own write: no need to parse it back
      parsed = Object.assign(Object.create(null), Object.fromEntries(keep))
    } else localStorage.removeItem(KEY)
  } catch { /* full or blocked: the miss is simply not remembered */ }
}

export const isMissed = (key: string): boolean => {
  const m = read()
  return key in m && Date.now() - m[key] < TTL
}

export function recordMiss(key: string): void {
  write({ ...read(), [key]: Date.now() })
}

/** A load succeeded: forget this key's miss. */
export function clearMiss(key: string): void {
  const m = read()
  if (!(key in m)) return
  write(Object.fromEntries(Object.entries(m).filter(([k]) => k !== key)))
}

export function clearIconMisses(): void {
  write({})
}
