import { isEncrypted } from '../crypto/crypto'
import { parseCollection } from '../model/yaml'
import type { Collection, Group, Link } from '../model/types'
import { parseNetscape } from './netscape'
import type { ImportGroup, ImportLink, ImportResult } from './types'

function link(l: Link): ImportLink {
  const out: ImportLink = { ...l }
  delete (out as { id?: unknown }).id
  return out
}
function group(g: Group): ImportGroup {
  const out: ImportGroup = { ...g, links: g.links.map(link), groups: g.groups.map(group) }
  delete (out as { id?: unknown }).id
  return out
}

export function fromCollection(c: Collection): ImportResult {
  return { root: { name: '', links: [], groups: c.groups.map(group) }, skipped: [], format: 'linkr' }
}

export function parseImportFile(name: string, text: string): ImportResult | { error: string } {
  if (isEncrypted(text)) return { error: 'This file is encrypted. Open it as a source instead.' }
  const lower = name.toLowerCase()
  if (/\.html?$/.test(lower) || /^\s*<!doctype netscape/i.test(text)) return parseNetscape(text)
  if (/\.(ya?ml|json)$/.test(lower)) {
    const r = parseCollection(text)
    if (!r.ok) return { error: 'Not a valid Linkr file: ' + r.error }
    const res = fromCollection(r.collection)
    res.skipped = r.issues
      .filter((i) => i.message === 'Unsafe URL removed' && !i.path.startsWith('trash'))
      .map((i) => ({ url: i.path, reason: 'Unsafe URL' as const }))
    return res
  }
  return { error: 'Choose a bookmarks HTML file, or a Linkr .yaml or .json file.' }
}
