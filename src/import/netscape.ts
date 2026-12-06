import { isSafeIcon } from '../icons/resolve'
import { isSafeUrl } from '../model/url'
import type { ImportGroup, ImportLink, ImportResult } from './types'

const iso = (v: string | null): string | undefined => {
  if (!v || !/^\d{1,12}$/.test(v.trim())) return undefined
  const d = new Date(Number(v) * 1000)
  return isNaN(d.getTime()) ? undefined : d.toISOString()
}

const kids = (el: Element, tag: string) => Array.from(el.children).filter((c) => c.tagName === tag)

function parseLink(dt: Element, a: Element): ImportLink | null {
  const url = (a.getAttribute('HREF') ?? '').trim()
  if (!isSafeUrl(url)) return null
  const link: ImportLink = { url, title: a.textContent?.trim() || url }
  const added = iso(a.getAttribute('ADD_DATE'))
  const updated = iso(a.getAttribute('LAST_MODIFIED'))
  const tags = (a.getAttribute('TAGS') ?? '').split(',').map((t) => t.trim()).filter(Boolean)
  const short = a.getAttribute('SHORTCUTURL')?.trim()
  // Only an inline raster icon: an ICON_URI would be a request off the (possibly airgapped) network.
  const icon = a.getAttribute('ICON')?.trim()
  const dd = dt.nextElementSibling
  const desc = dd?.tagName === 'DD' ? dd.textContent?.trim() : undefined
  if (desc) link.desc = desc
  if (tags.length) link.tags = tags
  if (short) link.short = short
  if (icon?.startsWith('data:') && isSafeIcon(icon)) link.icon = icon
  if (added) link.added = added
  if (updated) link.updated = updated
  return link
}

function walk(dl: Element, into: ImportGroup, skipped: ImportResult['skipped']): void {
  for (const dt of kids(dl, 'DT')) {
    const h3 = kids(dt, 'H3')[0]
    if (h3) {
      const g: ImportGroup = { name: h3.textContent?.trim() || 'Untitled', links: [], groups: [] }
      const added = iso(h3.getAttribute('ADD_DATE'))
      const updated = iso(h3.getAttribute('LAST_MODIFIED'))
      if (added) g.added = added
      if (updated) g.updated = updated
      const next = dt.nextElementSibling
      let sub: Element | null = dt.querySelector('dl')
      if (!sub && next?.tagName === 'DL') sub = next
      if (!sub && next?.tagName === 'DD') {
        sub = next.querySelector('dl')
        const desc = Array.from(next.childNodes)
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent)
          .join('')
          .trim()
        if (desc) g.desc = desc
      }
      if (sub) walk(sub, g, skipped)
      into.groups.push(g)
      continue
    }
    const a = kids(dt, 'A')[0]
    if (!a) continue
    const link = parseLink(dt, a)
    if (link) into.links.push(link)
    else skipped.push({ url: (a.getAttribute('HREF') ?? '').trim(), reason: 'Unsafe URL' })
  }
}

export function parseNetscape(html: string): ImportResult {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root: ImportGroup = { name: '', links: [], groups: [] }
  const skipped: ImportResult['skipped'] = []
  const dl = doc.querySelector('dl')
  if (dl) {
    const top: ImportGroup = { name: 'Unsorted', links: [], groups: [] }
    walk(dl, top, skipped)
    root.groups = top.groups
    if (top.links.length) root.groups.unshift({ name: 'Unsorted', links: top.links, groups: [] })
  }
  return { root, skipped, format: 'html' }
}
