import { useEffect, useRef, useState } from 'react'
import { fetchSiteMeta, titleFromUrl } from '../capture/siteMeta'

const DEBOUNCE_MS = 300
type Fields = { title: string; desc: string }
type Key = keyof Fields

/**
 * New-link helper: when `url` becomes a valid web address, fill an empty title with a readable fallback
 * at once, then (after a short pause) look the page up and fill the title and description the user has
 * not typed into. `touch(k)` marks a field as the user's. Aborts on URL change and unmount.
 * Returns true while a lookup is running.
 */
export function useSiteLookup<T extends Fields>(url: string, enabled: boolean, value: T, setValue: (f: (p: T) => T) => void) {
  const now = useRef<Fields>(value)
  const touched = useRef<Partial<Record<Key, boolean>>>({})
  const auto = useRef<Partial<Fields>>({}) // what we filled in: still replaceable until the user edits it
  const [busy, setBusy] = useState('')
  useEffect(() => void (now.current = value))

  const free = (k: Key) => !touched.current[k] && (!now.current[k] || now.current[k] === auto.current[k])
  const put = (k: Key, v: string | undefined) => {
    if (!v || !free(k) || now.current[k] === v) return
    auto.current[k] = v
    now.current = { ...now.current, [k]: v }
    setValue((p) => ({ ...p, [k]: v }))
  }

  useEffect(() => {
    const fallback = enabled ? titleFromUrl(url) : ''
    if (!fallback) return
    put('title', fallback)
    if (!free('title') && !free('desc')) return
    const ac = new AbortController()
    const timer = setTimeout(async () => {
      setBusy(url)
      const meta = await fetchSiteMeta(url, ac.signal)
      if (ac.signal.aborted) return
      put('title', meta?.title)
      put('desc', meta?.description)
      setBusy('')
    }, DEBOUNCE_MS)
    return () => (clearTimeout(timer), ac.abort())
    // put/free only touch refs and the stable setter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, enabled])

  return { loading: busy !== '' && busy === url, touch: (k: Key) => void (touched.current[k] = true) }
}
