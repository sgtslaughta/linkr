// Browser check (review I1): the table's windowing row height (--dt-h, TableView) is the height every row is
// drawn at, at each Shape slider's extremes and in spacious density, in all 4 themes; End shows the last row whole.
// Usage: node scripts/check-table-rows.mjs <base url>
// Needs a running build. Drives the real Appearance sliders (the JS path), on the windowed table-10k surface.
import { launch, stableContext, surfaceState } from './lib/pw.mjs'

const base = process.argv[2]?.replace(/\/+$/, '') // a trailing slash would make the page path //
if (!base || base.startsWith('--')) {
  console.error('usage: check-table-rows.mjs <base url>')
  process.exit(2)
}
const CASES = [
  ['defaults'],
  ['spacious', { density: 'Spacious' }],
  ['row min', { slider: ['Row height', '32'] }],
  ['row max', { slider: ['Row height', '80'] }],
  ['icon min', { slider: ['Icon size', '12'] }],
  ['icon max', { slider: ['Icon size', '32'] }],
  ['border min', { slider: ['Border width', '0'] }],
  ['border max', { slider: ['Border width', '3'] }],
  ['spacious icon max', { density: 'Spacious', slider: ['Icon size', '32'] }],
]

const browser = await launch()
let bad = 0
for (const theme of ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']) {
  const ctx = await stableContext(browser, '1440x900')
  for (const [name, c = {}] of CASES) {
    const page = await ctx.newPage()
    await page.goto(`${base}/?demo=1&theme=${theme}&mode=light&surface=table-10k`)
    if (await surfaceState(page)) {
      console.log(`FAIL ${theme} ${name}: surface did not load`)
      bad++
      await page.close()
      continue
    }
    if (c.density) await page.getByRole('radio', { name: c.density }).click()
    if (c.slider) {
      await page.getByRole('button', { name: 'Appearance' }).click()
      const panel = page.getByRole('dialog', { name: 'Appearance' })
      await panel.locator('summary', { hasText: 'Shape' }).click()
      await panel.getByRole('slider', { name: new RegExp(`^${c.slider[0]}`) }).fill(c.slider[1])
      await page.keyboard.press('Escape')
    }
    await page.waitForTimeout(300)
    const rows = await page.evaluate(() => {
      const grid = document.querySelector('[role=grid]')
      const h = Number.parseFloat(grid.style.getPropertyValue('--dt-h'))
      const drawn = [...document.querySelectorAll('.dt-row')].map((r) => r.getBoundingClientRect().height)
      return { h, off: drawn.filter((d) => Math.abs(d - h) > 0.5) }
    })
    // End: the last row (the active descendant) lands whole inside the scroller, under the sticky header
    await page.locator('.dt-row').first().click()
    await page.keyboard.press('End')
    await page.waitForTimeout(400)
    const end = await page.evaluate(() => {
      const grid = document.querySelector('[role=grid]')
      const row = document.getElementById(grid.getAttribute('aria-activedescendant') ?? '')
      const wrap = document.querySelector('.dt-wrap').getBoundingClientRect()
      const head = document.querySelector('.dt thead').getBoundingClientRect()
      if (!row) return 'no active row'
      const r = row.getBoundingClientRect()
      return r.top >= head.bottom - 0.5 && r.bottom <= wrap.bottom + 0.5 ? '' : `row ${r.top.toFixed(1)}-${r.bottom.toFixed(1)}, view ${head.bottom.toFixed(1)}-${wrap.bottom.toFixed(1)}`
    })
    const ok = !rows.off.length && !end
    if (!ok) bad++
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${theme} ${name}: --dt-h ${rows.h}px${rows.off.length ? `, rows drawn ${[...new Set(rows.off)].join('/')}px` : ''}${end ? `, End: ${end}` : ''}`)
    await page.close()
  }
  await ctx.close()
}
await browser.close()
console.log(bad ? `${bad} failing` : 'table rows match --dt-h; End shows the last row whole')
process.exit(bad ? 1 : 0)
