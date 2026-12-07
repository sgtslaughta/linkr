import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BLOCKED } from '../store/library'
import { READ_ONLY_IMPORT, READ_ONLY_NEWER } from '../ui/readOnly'
import { READ_ONLY } from '../ui/TopBar'
import { LIBRARY_READ_ONLY, SAMPLE_READ_ONLY, readOnlyWhy } from '../ui/useExternalDrop'
import { UNSAFE } from '../ui/views/MillerItem'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx$/.test(p) && !/\.test\./.test(p) ? [p] : []
  })
}

/** The string literals inside each `<Tooltip label=…>` / `<Tip … label=…>` attribute. */
function labels(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/<(?:Tooltip|Tip)\b[^>]*?\blabel=("[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\})/g)) {
    for (const s of m[1].matchAll(/"([^"]+)"|'((?:[^'\\]|\\.)*)'|`([^`$]*)`/g)) out.push(s[1] ?? s[2] ?? s[3])
  }
  return out
}

describe('tooltip copy in components', () => {
  it('every literal label is ≤ 60 chars, with no trailing period', () => {
    const bad = files('src').flatMap((f) =>
      labels(readFileSync(f, 'utf8'))
        .filter((l) => l.length > 60 || /\.$/.test(l))
        .map((l) => `${f}: ${l}`),
    )
    expect(bad).toEqual([])
  })

  it('disabled-reason constants and the generated reason follow the same rules', () => {
    const reasons = [BLOCKED, READ_ONLY, READ_ONLY_IMPORT, READ_ONLY_NEWER, LIBRARY_READ_ONLY, SAMPLE_READ_ONLY, UNSAFE, readOnlyWhy()]
    expect(reasons.filter((l) => l.length > 60 || /\.$/.test(l))).toEqual([])
  })
})
