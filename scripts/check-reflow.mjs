// Browser check (WCAG 1.4.10 reflow): no surface scrolls sideways at 390px, in every theme and mode.
// Usage: node scripts/check-reflow.mjs <base url> [--only id,id] [--width 390] [--height 844]
// Needs a running build (npm run build && npx vite preview). Prints one FAIL line per overflowing surface.
import { readFileSync } from 'node:fs'
import { launch, stableContext, surfaceState } from './lib/pw.mjs'

const args = process.argv.slice(2)
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const base = args[0]?.replace(/\/+$/, '') // a trailing slash would make the page path //
if (!base || base.startsWith('--')) {
  console.error('usage: check-reflow.mjs <base url> [--only id,id] [--width 390] [--height 844]')
  process.exit(2)
}
const only = opt('--only')?.split(',')
const width = Number(opt('--width') ?? 390)
const size = `${width}x${opt('--height') ?? 844}`
// surfaces.txt marks each surface desktop and/or mobile: check only those defined for this width (phones < 768px)
const kind = width < 768 ? 'mobile' : 'desktop'
const ids = readFileSync(new URL('./surfaces.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.split(/\s+/))
  .filter(([id, vp]) => vp.split(',').includes(kind) && (!only || only.includes(id)))
  .map(([id]) => id)
const themes = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']

const browser = await launch()
let bad = 0
let n = 0
for (const theme of themes)
  for (const mode of ['light', 'dark']) {
    const ctx = await stableContext(browser, size)
    for (const id of ids) {
      const page = await ctx.newPage()
      try {
        await page.goto(`${base}/?demo=1&theme=${theme}&mode=${mode}&surface=${id}`)
        const fail = await surfaceState(page)
        const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sx: scrollX }))
        n++
        if (fail || r.sw > r.iw || r.sx !== 0) {
          bad++
          console.log('FAIL', id, `${theme}-${mode}`, JSON.stringify(r), fail)
        }
      } catch (e) {
        bad++
        console.log('FAIL', id, `${theme}-${mode}`, String(e.message).split('\n')[0])
      }
      await page.close()
    }
    await ctx.close()
  }
await browser.close()
console.log(bad ? `${bad} of ${n} overflow` : `reflow ok: ${n} surface-theme-modes at ${size}`)
process.exit(bad ? 1 : 0)
