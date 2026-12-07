import { planImport, type DupStrategy, type ImportSummary, type ImportTarget } from '../import/apply'
import { parseImportFile } from '../import/file'
import type { ImportResult } from '../import/types'
import type { Collection } from '../model/types'
import { isSafeUrl } from '../model/url'
import { plural } from '../text/plural'

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024
export const TOO_BIG = 'This file is larger than 20 MB. Browser bookmark exports are usually under 5 MB — check you chose the right file.'

/** A calm message for an unexpected throw while reading or planning. */
export function calmError(e: unknown): string {
  if (e instanceof RangeError || (e instanceof Error && /maximum call stack/i.test(e.message))) return 'This file is nested too deeply to import.'
  return 'Linkr could not read this file. Choose another, or open it in a text editor to check it.'
}

/** Parse plus the checks the parser can't make: an HTML page that isn't a bookmarks export, an empty file. Never throws. */
export function readImportFile(name: string, text: string): ImportResult | { error: string } {
  try {
    const r = parseImportFile(name, text)
    if ('error' in r) return r
    if (r.format === 'html' && !/<dl[\s>]/i.test(text))
      return { error: 'This file isn’t a browser bookmarks export (no <DL> list found). Export bookmarks as HTML from your browser and choose that file.' }
    if (!r.root.links.length && !r.root.groups.length && !r.skipped.length) return { error: 'This file has no bookmarks in it.' }
    return r
  } catch (e) {
    return { error: calmError(e) }
  }
}

export interface Plan {
  s: ImportSummary
  /** Links already in the library, whatever the strategy does with them. */
  dups: number
  /** Their titles, for the preview's expandable list. */
  dupTitles?: string[]
  folders: number
  /** a browser bookmarks file: its groups are "folders" there */
  html?: boolean
  /** Skipped entries with a scheme Linkr refuses (javascript:, place:…). */
  unsafe: number
  /** Skipped entries with no usable address at all. */
  unusable: number
}

/** One skip pass per file/target; every strategy's numbers derive from it. Never throws. */
export function basePlan(c: Collection, r: ImportResult, dest: ImportTarget): Omit<Plan, 's'> & { skip: ImportSummary } | { error: string } {
  try {
    const skip = planImport(c, r, dest, 'skip')
    const unsafe = r.format === 'linkr' ? r.skipped.length : r.skipped.filter((x) => /^[a-z][a-z\d+.-]*:/i.test(x.url) && !isSafeUrl(x.url)).length
    return { skip, dups: skip.skipped, dupTitles: skip.dupTitles, folders: skip.groups - (dest.kind === 'new' ? 1 : 0), html: r.format === 'html', unsafe, unusable: r.skipped.length - unsafe }
  } catch (e) {
    return { error: calmError(e) }
  }
}

/** The selected strategy's own pass (exact shortname drops); skip reuses the base pass. Never throws. */
export function forStrategy(c: Collection, r: ImportResult, dest: ImportTarget, b: Omit<Plan, 's'> & { skip: ImportSummary }, st: DupStrategy): Plan | { error: string } {
  try {
    const s = st === 'skip' ? b.skip : planImport(c, r, dest, st)
    return { s, dups: b.dups, dupTitles: b.dupTitles, folders: b.folders, html: b.html, unsafe: b.unsafe, unusable: b.unusable }
  } catch (e) {
    return { error: calmError(e) }
  }
}

const dupVerb = (st: DupStrategy, n: number) => (st === 'keep' ? (n === 1 ? 'added as a second copy' : 'added as second copies') : st === 'skip' ? 'skipped' : 'merged')

/** "2 links in 3 groups" ("folders" for a browser file), the non-zero side notes, and the duplicates line (its list expands under it). */
export function previewParts(p: Plan, st: DupStrategy): [string, string[], string | null] {
  const rest: string[] = []
  const dup = p.dups ? `${plural(p.dups, 'duplicate')} ${dupVerb(st, p.dups)}` : null
  if (p.unsafe) rest.push(`${plural(p.unsafe, 'unsafe link')} will be skipped`)
  if (p.unusable) rest.push(`${plural(p.unusable, 'entry', 'entries')} without a usable link skipped`)
  if (p.s.shortsDropped) rest.push(`${plural(p.s.shortsDropped, 'shortname')} already in use will be dropped`)
  return [`${plural(p.s.added, 'link')} in ${plural(p.folders, p.html ? 'folder' : 'group')}`, rest, dup]
}
