import { useEffect, useRef, useState } from 'react'
import { useTips } from './bookmarkletTips'
import { fetchSiteMeta, titleFromUrl } from '../capture/siteMeta'

const DEBOUNCE_MS = 300
type Fields = { title: string; desc: string }
type Key = keyof Fields

/**
 * New-link helper: when `url` becomes a valid web address, fill an empty title with a readable fallback
 * at once, then (after a short pause) look the page up and fill the title and description the user has
 * not typed into. `touch(k)` marks a field as the user's. Aborts on URL change and unmount.
 * `outside`: a URL that arrived from outside (bookmarklet, share target): not followed through redirects, and
 * not looked up at all when it has a query string (the user did not type it).
 * Returns `loading` while a lookup runs and `blocked` once the page could not be read (CORS, offline, no data).
 */
export function useSiteLookup<T extends Fields>(url: string, enabled: boolean, value: T, setValue: (f: (p: T) => T) => void, outside = '') {
  const now = useRef<Fields>(value)
  const touched = useRef<Partial<Record<Key, boolean>>>({})
  const auto = useRef<Partial<Fields>>({}) // what we filled in: still replaceable until the user edits it
  const [busy, setBusy] = useState('')
  const [none, setNone] = useState('') // the url the page could not be read for
  useEffect(() => {
    now.current = value
  })

  const free = (k: Key) => !touched.current[k] && (!now.current[k] || now.current[k] === auto.current[k])
  const put = (k: Key, v: string | undefined) => {
    if (!v || !free(k) || now.current[k] === v) return
    auto.current[k] = v
    now.current = { ...now.current, [k]: v }
    setValue((p) => ({ ...p, [k]: v }))
  }

  useEffect(() => {
    const fallback = enabled ? titleFromUrl(url) : ''
    if (!fallback) {
      // the URL was cleared or broke: an untouched auto title goes with it
      if (auto.current.title && now.current.title === auto.current.title && !touched.current.title) {
        auto.current.title = undefined
        now.current = { ...now.current, title: '' }
        setValue((p) => ({ ...p, title: '' }))
      }
      return
    }
    put('title', fallback)
    const external = !!outside && url === outside.trim()
    if (external && new URL(url).search) return
    if (useTips.getState().noLookup) return // the user switched page lookups off on this device
    if (!free('title') && !free('desc')) return
    const ac = new AbortController()
    const timer = setTimeout(async () => {
      setBusy(url)
      const meta = await fetchSiteMeta(url, ac.signal, { follow: !external })
      if (ac.signal.aborted) return
      put('title', meta?.title)
      put('desc', meta?.description)
      setNone(meta ? '' : url)
      setBusy('')
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      ac.abort()
      setBusy('')
    }
    // put/free only touch refs and the stable setter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, enabled])

  return {
    loading: busy !== '' && busy === url,
    blocked: none !== '' && none === url,
    touch: (k: Key) => void (touched.current[k] = true),
    /** `k` still holds what was filled in for the user (they haven't typed into it). */
    auto: (k: Key) => !touched.current[k] && !!value[k] && value[k] === auto.current[k],
  }
}
