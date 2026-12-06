import { parse } from 'yaml'
import { parseCollection } from '../model/yaml'
import type { Collection } from '../model/types'

export const NOT_MAPPING = 'Document must be a mapping with groups'
export const IDS_LATER = 'New items get ids when you leave the editor'

// Issues where the parser dropped a whole item: applying would delete it from the library.
const DROPS = ['Unsafe URL removed', 'Invalid link removed', 'Invalid group removed', 'Invalid trash entry removed']
const ID = /^(Missing id|Duplicate id)/

export type Check =
  | { ok: true; collection: Collection; warnings: string[] }
  | { ok: false; error: string | null; warnings: string[] }

/**
 * Decide whether editor text may replace the library.
 * `final` (blur/unmount) also applies text whose new items need generated ids;
 * while typing those are held back so an item doesn't get a fresh id every 400 ms.
 */
export function checkYaml(text: string, final: boolean): Check {
  let doc: unknown
  try {
    doc = parse(text)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), warnings: [] }
  }
  if (typeof doc !== 'object' || doc === null || Array.isArray(doc) || !('groups' in doc)) {
    return { ok: false, error: NOT_MAPPING, warnings: [] }
  }
  const r = parseCollection(text)
  if (!r.ok) return { ok: false, error: r.error, warnings: [] }
  if (r.readOnly) return { ok: false, error: `Version ${r.collection.version} is newer than this app; not applied`, warnings: [] }
  const say = (i: { path: string; message: string }) => `${i.message} at ${i.path}`
  const drops = r.issues.filter((i) => DROPS.includes(i.message))
  if (drops.length) return { ok: false, error: `Not applied: ${drops.map(say).join('; ')}`, warnings: [] }
  const ids = r.issues.some((i) => ID.test(i.message))
  const warnings = r.issues.filter((i) => !ID.test(i.message)).map(say)
  if (ids && !final) return { ok: false, error: null, warnings: [IDS_LATER, ...warnings] }
  return { ok: true, collection: r.collection, warnings }
}
