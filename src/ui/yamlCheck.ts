import { parse } from 'yaml'
import { parseCollection } from '../model/yaml'
import type { Collection } from '../model/types'

export const NOT_MAPPING = 'The file needs a top-level "groups:" list'
export const IDS_LATER = 'New items get ids when you leave the editor'

// Issues where the parser dropped a whole item: applying would delete it from the library.
const DROPS = ['Unsafe URL removed', 'Invalid link removed', 'Invalid group removed', 'Invalid trash entry removed']
const ID = /^(Missing id|Duplicate id)/

/** The editor's promise while an edit can't apply: nothing was changed. */
export const STILL_SAFE = 'Your library still uses the last valid version.'

const HINTS: [RegExp, string][] = [
  [/tabs are not allowed/i, 'Use spaces to indent, not tabs'],
  [/keys must be unique/i, 'The same key appears twice in one item'],
  [/without - indicator/i, 'A list item is missing its leading "- "'],
  [/end with a [\]}]|missing closing|flow (sequence|map)/i, 'A bracket [ ] or { } is not closed'],
  [/quote|quoted/i, 'A quote is not closed'],
  [/indent/i, 'Check the indentation: items in a list line up, nested keys get 2 more spaces'],
  [/implicit key|single line/i, 'A key and its value must be on one line, with ": " between them'],
]

/** A parser message, for people: what is wrong and where; the raw text stays as the detail. Other errors pass through. */
export function explainYaml(raw: string): { summary: string; line: number | null; detail: string | null } {
  const at = /at line (\d+), column \d+/.exec(raw)
  if (!at) return { summary: raw, line: null, detail: null }
  const line = Number(at[1])
  const hint = HINTS.find(([re]) => re.test(raw))?.[1] ?? 'This line can\'t be read as YAML'
  return { summary: `Line ${line}: ${hint}`, line, detail: raw.trim() }
}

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
