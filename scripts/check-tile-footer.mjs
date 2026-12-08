// Browser check (card footer clip): every card's footer and its action buttons sit whole inside the card, in all 4
// themes, light and dark, every density, at 1440 and 390, with and without tags, with the background grid off and on
// (grid rows are a fixed height: the text clamps, the footer never goes), and at the Shape sliders' extremes. Also: the
// title and domain lines never overlap, and the icon slot shows the favicon or the selection checkbox, never both
// (at rest, hovered, and with a card ticked).
// Usage: node scripts/check-tile-footer.mjs <base url>   (needs a running build; the cards-long surface)
import { launch, stableContext, surfaceState } from './lib/pw.mjs'

const base = process.argv[2]?.replace(/\/+$/, '')
if (!base || base.startsWith('--')) {
  console.error('usage: check-tile-footer.mjs <base url>')
  process.exit(2)
}
const THEMES = { 'catalog-number': 'none', 'index-grid': 'faint', 'construction-grid': 'visible', 'terminal-yellow': 'none' }
const WIDTHS = [1440, 390]
// token extremes (the Appearance sliders' ends), with the grid on; written where apply.ts writes them
const EXTREMES = [
  ['spacing 16', { '--space': '16px' }],
  ['icon 32', { '--icon-size': '32px' }],
  ['border 3', { '--border-w': '3px' }],
  ['cell 12', { '--grid-cell': '12px' }],
  ['cell 48', { '--grid-cell': '48px' }],
  ['all max, cell 12', { '--space': '16px', '--icon-size': '32px', '--border-w': '3px', '--grid-cell': '12px' }],
]

/** Every card shown selected (actions visible); the cards whose footer or an action button pokes out of the card.
 *  `snap`: at default tokens on grid rows, every link card is also exactly --rows cells tall (on the grid). */
const probe = (snap = false) => {
  const tiles = [...document.querySelectorAll('.tiles:not(.tiles-icon) > .tile')]
  const out = { n: tiles.length, tagged: 0, clipped: [] }
  for (const t of tiles) t.setAttribute('aria-selected', 'true')
  for (const t of tiles) {
    const box = t.getBoundingClientRect()
    const bottom = box.bottom - (Number.parseFloat(getComputedStyle(t).borderBottomWidth) || 0) + 0.5
    if (t.querySelector('.tile-f :is(.tags > *, .tile-dots)')) out.tagged++
    const parts = [t.querySelector('.tile-f'), ...t.querySelectorAll('.tile-acts .btn')].filter((e) => e && e.getClientRects().length)
    const over = Math.max(0, ...parts.map((e) => e.getBoundingClientRect().bottom - bottom))
    // a button shorter than it is drawn (squeezed by the card) counts too
    const short = [...t.querySelectorAll('.tile-acts .btn')].some((b) => b.getClientRects().length && b.getBoundingClientRect().height < Number.parseFloat(getComputedStyle(b).height) - 0.5)
    if (over > 0 || short) out.clipped.push(`${t.id} ${box.height.toFixed(0)}px tall, ${over.toFixed(1)}px cut${short ? ', button squeezed' : ''}`)
    const [ti, dom] = ['.tile-t', '.tile-dom'].map((q) => t.querySelector(q)?.getBoundingClientRect())
    if (ti && dom && ti.bottom > dom.top + 0.5 && dom.bottom > ti.top + 0.5 && ti.right > dom.left + 0.5 && dom.right > ti.left + 0.5) out.clipped.push(`${t.id} title and domain overlap`)
    const ul = t.parentElement
    if (snap && !ul.classList.contains('tiles-subs')) {
      const cs = getComputedStyle(ul)
      const want = Number(cs.getPropertyValue('--rows')) * Number.parseFloat(cs.getPropertyValue('--cell'))
      if (Math.abs(box.height - want) > 0.5) out.clipped.push(`${t.id} ${box.height.toFixed(1)}px tall, off the grid (${want}px)`)
    }
  }
  return out
}

/** Cards whose icon slot shows the favicon and the selection checkbox at once. */
const slots = () => {
  const shown = (e) => {
    if (!e?.getClientRects().length || getComputedStyle(e).visibility !== 'visible') return false
    for (let a = e; a && !a.classList.contains('tiles'); a = a.parentElement) if (getComputedStyle(a).opacity === '0') return false
    return true
  }
  const tiles = [...document.querySelectorAll('.tiles:not(.tiles-icon) > .tile')]
  return { n: tiles.length, tagged: 0, clipped: tiles.filter((t) => shown(t.querySelector('.tile-ic > .fav')) && shown(t.querySelector('.tile-sel'))).map((t) => `${t.id} favicon and checkbox both show`) }
}

const browser = await launch()
let bad = 0
const report = (label, res) => {
  const ok = res.n > 0 && !res.clipped.length
  if (!ok) bad++
  const detail = res.n ? res.clipped.slice(0, 2).join('; ') + (res.clipped.length > 2 ? ` (+${res.clipped.length - 2})` : '') : 'no cards'
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${res.n} cards, ${res.tagged} tagged${ok ? '' : `: ${detail}`}`)
}
for (const [theme, own] of Object.entries(THEMES)) {
  for (const mode of ['dark', 'light']) {
    const ctx = await stableContext(browser, '1440x900')
    for (const density of ['Compact', 'Comfortable', 'Spacious']) {
      const page = await ctx.newPage()
      await page.goto(`${base}/?demo=1&theme=${theme}&mode=${mode}&surface=cards-long`)
      const failed = await surfaceState(page)
      await page.evaluate(() => document.fonts.ready)
      if (failed) {
        console.log(`FAIL ${theme} ${mode} ${density}: surface did not load (${failed})`)
        bad++
        await page.close()
        continue
      }
      // the density control is in the desktop toolbar: pick it there, then narrow the page
      await page.getByRole('radio', { name: density }).first().check({ force: true })
      const grids = own === 'none' ? ['none', 'faint', 'visible'] : [own]
      for (const grid of grids) {
        await page.evaluate((g) => (document.documentElement.dataset.grid = g), grid)
        for (const w of WIDTHS) {
          await page.setViewportSize({ width: w, height: w > 400 ? 900 : 844 })
          await page.waitForTimeout(100)
          // grid rows (not spacious; fluid below 400px) sit on the grid at default tokens
          const snap = grid !== 'none' && density !== 'Spacious' && w > 400
          report(`${theme} ${mode} ${density} grid ${grid} ${w}${snap ? ' on-grid' : ''}`, await page.evaluate(probe, snap))
        }
      }
      // the icon slot: at rest, hovered, a card ticked (selection mode)
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.mouse.move(0, 0)
      report(`${theme} ${mode} ${density} icon slot at rest`, await page.evaluate(slots))
      await page.locator('.tiles > .tile[id]').nth(2).hover()
      report(`${theme} ${mode} ${density} icon slot hovered`, await page.evaluate(slots))
      await page.locator('.tiles > .tile[id] .tile-sel input').nth(3).check({ force: true })
      await page.mouse.move(0, 0)
      report(`${theme} ${mode} ${density} icon slot, a card ticked`, await page.evaluate(slots))
      await page.locator('.tiles > .tile[id] .tile-sel input').nth(3).uncheck({ force: true })
      if (mode === 'dark') {
        await page.evaluate(() => (document.documentElement.dataset.grid = 'visible'))
        for (const [name, vars] of EXTREMES) {
          // tokens live on <html>; the grid cell on the list (LinkList)
          const was = await page.evaluate((v) => {
            const els = [document.documentElement, ...document.querySelectorAll('[style*="--grid-cell"]')]
            const was = els.map((e) => e.style.cssText)
            for (const [k, x] of Object.entries(v)) for (const e of k === '--grid-cell' ? els.slice(1) : els.slice(0, 1)) e.style.setProperty(k, x)
            return was
          }, vars)
          for (const w of WIDTHS) {
            await page.setViewportSize({ width: w, height: 900 })
            await page.waitForTimeout(100)
            report(`${theme} ${mode} ${density} grid visible ${w} ${name}`, await page.evaluate(probe, false))
          }
          await page.evaluate((css) => [document.documentElement, ...document.querySelectorAll('[style*="--grid-cell"]')].forEach((e, i) => (e.style.cssText = css[i])), was)
        }
      }
      await page.close()
    }
    await ctx.close()
  }
}
// windowed (cards-10k: rows measured, spacers for the rest): mounted cards whole, and End lands on the last card whole
for (const theme of Object.keys(THEMES)) {
  const ctx = await stableContext(browser, '1440x900')
  for (const density of ['Compact', 'Comfortable']) {
    const page = await ctx.newPage()
    await page.goto(`${base}/?demo=1&theme=${theme}&mode=dark&surface=cards-10k`)
    const failed = await surfaceState(page)
    await page.evaluate(() => document.fonts.ready)
    if (failed) {
      console.log(`FAIL ${theme} windowed ${density}: surface did not load`)
      bad++
      await page.close()
      continue
    }
    await page.getByRole('radio', { name: density }).first().check({ force: true })
    await page.evaluate(() => (document.documentElement.dataset.grid = 'visible'))
    await page.locator('.tiles > .tile').first().click({ position: { x: 4, y: 4 } })
    await page.keyboard.press('End')
    await page.waitForTimeout(500)
    const res = await page.evaluate(probe, false)
    const end = await page.evaluate(() => {
      const sc = document.querySelector('.cards').getBoundingClientRect()
      const last = document.querySelector('.tiles > .tile[aria-rowindex="10000"]')
      if (!last) return 'last card not mounted'
      const r = last.getBoundingClientRect()
      return r.top >= sc.top - 0.5 && r.bottom <= sc.bottom + 0.5 ? '' : `last card ${r.top.toFixed(0)}-${r.bottom.toFixed(0)}, view ${sc.top.toFixed(0)}-${sc.bottom.toFixed(0)}`
    })
    if (end) res.clipped.push(`End: ${end}`)
    report(`${theme} windowed ${density} grid visible 1440`, res)
    await page.close()
  }
  await ctx.close()
}
await browser.close()
console.log(bad ? `${bad} failing` : 'every card footer and its actions sit whole inside the card')
process.exit(bad ? 1 : 0)
