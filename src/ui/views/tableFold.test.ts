import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'

const css = readFileSync('src/ui/theme/table.css', 'utf8')

// I6: at 1280 px with the detail panel open the list is ~712 px and the Title column got 44 px.
// The fixed columns (table.css) plus the container folds must always leave the title room.
const SEL = 60 // selection column
const PAD = 64 // the list's inline padding around the table
const widths = Object.fromEntries([...css.matchAll(/\.dt-c-([a-z]+)\s*\{\s*width:\s*(?:var\(--w,\s*)?(\d+)px/g)].map((m) => [m[1], +m[2]]))
widths.added = widths.updated = Number(/\.dt-c-added,\s*\.dt-c-updated\s*\{\s*width:\s*var\(--w,\s*(\d+)px/.exec(css)![1])
const folds = [...css.matchAll(/@container \(max-width: (\d+)px\) \{\s*\.dt :is\(([^)]*)\)/g)].map((m) => ({ max: +m[1], cols: [...m[2].matchAll(/\.dt-c-([a-z]+)/g)].map((c) => c[1]) }))

test('the Title column keeps at least 180 px from a 600 px list up', () => {
  expect(folds.length).toBeGreaterThan(2)
  const cols = ['short', 'domain', 'type', 'tags', 'added', 'updated']
  for (let w = 600; w <= 1400; w += 8) {
    const shown = cols.filter((c) => !folds.some((f) => w <= f.max && f.cols.includes(c)))
    const title = w - PAD - SEL - shown.reduce((n, c) => n + widths[c], 0)
    expect(title, `list ${w}px shows ${shown.join(', ')}`).toBeGreaterThanOrEqual(180)
  }
})
