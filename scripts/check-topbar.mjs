// @ts-nocheck (a dev script: page.evaluate bodies run in the browser)
// Browser check: the top bar never overflows, and every tool stays reachable, at 320-1920px in every theme and mode,
// and beside a docked Appearance or Help panel.
// Usage: PW_CORE=<path to playwright-core> CHROME=<chromium binary> node scripts/check-topbar.mjs <base url> [shot dir]
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PW_CORE ?? 'playwright-core')
const [base, shots] = process.argv.slice(2)
const themes = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']
// every tool must be a visible bar button or, once folded, an item of the More menu
const TOOLS = ['Undo', 'Redo', 'Add link', 'Add group', 'YAML', 'Appearance', 'Library', 'Sources', 'Compact', 'Comfortable', 'Spacious']

const b = await chromium.launch({ executablePath: process.env.CHROME })
let bad = 0
// the widest save states too: error and conflict keep a visible word even in compact mode
for (const status of [null, 'error', 'conflict']) for (const theme of themes) for (const mode of ['light', 'dark']) {
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } })
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=${mode}`)
  await p.waitForSelector('header.top')
  if (status)
    await p.evaluate(async (st) => {
      const lib = await import('/src/store/library.ts')
      const src = await import('/src/storage/connect.ts')
      src.useSources.setState({ sources: [{ id: 's', name: 'A long source name' }], activeId: 's' })
      lib.useLibrary.getState().setStatus(st, 'could not save to the chosen file')
    }, status)
  for (let w = 320; w <= 1920; w += 20) {
    await p.setViewportSize({ width: w, height: 800 })
    await p.waitForTimeout(40)
    const r = await p.evaluate(async (tools) => {
      const top = document.querySelector('header.top')
      const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'
      const btns = [...top.querySelectorAll('button')].filter(vis)
      const small = btns.filter((e) => e.offsetWidth < 24 || e.offsetHeight < 24).map((e) => e.getAttribute('aria-label'))
      const unnamed = btns.filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim())).length
      const names = new Set(btns.map((e) => e.getAttribute('aria-label')))
      const more = top.querySelector('button[aria-label=More]')
      if (more && vis(more)) {
        more.click()
        await new Promise((r) => setTimeout(r, 30))
        for (const i of top.querySelectorAll('[role=menu][aria-label=More] [role^=menuitem]')) if (vis(i)) names.add(i.textContent.trim())
        more.click()
      }
      const missing = tools.filter((t) => ![...names].some((n) => n && n.startsWith(t)))
      return { dw: document.documentElement.scrollWidth - innerWidth, tw: top.scrollWidth - top.clientWidth, small, unnamed, missing }
    }, TOOLS)
    if (r.dw > 0 || r.tw > 0 || r.small.length || r.unnamed || r.missing.length) {
      bad++
      console.log('FAIL', status, theme, mode, w, JSON.stringify(r))
    }
  }
  if (shots && !status)
    for (const w of [390, 800, 960, 1100, 1440]) {
      await p.setViewportSize({ width: w, height: 800 })
      await p.waitForTimeout(80)
      await p.screenshot({ path: `${shots}/${theme}-${mode}-${w}.png`, clip: { x: 0, y: 0, width: w, height: 64 } })
    }
  await p.close()
}
// Docked panels (P2-018): with Appearance or Help open at 1280/1440/1680 the bar sizes to the room left,
// so no control is clipped, overflows or sits under the panel.
const open = {
  Appearance: async (p) => {
    const btn = p.locator('header.top button[aria-label=Appearance]')
    if (await btn.isVisible()) return btn.click()
    await p.click('header.top button[aria-label=More]')
    await p.click('[role=menu][aria-label=More] [role^=menuitem]:has-text("Appearance")')
  },
  Help: (p) => p.click('header.top .help-link'),
}
for (const theme of themes) for (const mode of ['light', 'dark']) for (const [panel, show] of Object.entries(open)) for (const w of [1280, 1440, 1680]) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } })
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=${mode}`)
  await p.waitForSelector('header.top')
  await show(p)
  await p.waitForSelector('.modal:is(.theme-panel, .help-panel)[open]')
  await p.waitForTimeout(80)
  const r = await p.evaluate(() => {
    const top = document.querySelector('header.top')
    const edge = document.querySelector('.modal:is(.theme-panel, .help-panel)[open]').getBoundingClientRect().left
    const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'
    const ctl = [...top.querySelectorAll('button, label.search, .help-link')].filter(vis)
    const under = ctl.filter((e) => e.getBoundingClientRect().right > edge + 0.5).map((e) => e.getAttribute('aria-label') || e.className)
    const clipped = ctl.filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.matches('label.search')).map((e) => e.getAttribute('aria-label') || e.className)
    const search = top.querySelector('label.search').getBoundingClientRect().width
    return { tw: top.scrollWidth - top.clientWidth, under, clipped, search: Math.round(search) }
  })
  if (r.tw > 0 || r.under.length || r.clipped.length || r.search < 160) {
    bad++
    console.log('FAIL docked', panel, theme, mode, w, JSON.stringify(r))
  }
  if (shots) await p.screenshot({ path: `${shots}/docked-${panel}-${theme}-${mode}-${w}.png`, clip: { x: 0, y: 0, width: w, height: 64 } })
  await p.close()
}

// One press is enough beside a docked Appearance (P2-019): + Link opens its form in front (focused, panel closed),
// and More opens its menu. The panel closes after the click, so the bar never moves under the pointer.
for (const theme of themes) for (const w of [1280, 1440, 1559]) for (const target of ['Add link', 'More']) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } })
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=light`)
  await p.waitForSelector('header.top')
  await open.Appearance(p)
  await p.waitForSelector('.modal.theme-panel[open]')
  await p.waitForTimeout(80)
  await p.click(`header.top button[aria-label="${target}"]`)
  await p.waitForTimeout(150)
  const r = await p.evaluate((target) => {
    const panel = !!document.querySelector('.modal.theme-panel[open]')
    if (target === 'More') return { panel, menu: !!document.querySelector('[role=menu][aria-label=More]') }
    const form = [...document.querySelectorAll('[role=dialog], dialog')].find((d) => d.querySelector('h2')?.textContent === 'Add link')
    if (!form) return { panel, form: false }
    const box = form.getBoundingClientRect()
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + 80)
    return { panel, form: true, front: form.contains(hit), focused: form.contains(document.activeElement) }
  }, target)
  const ok = target === 'More' ? r.menu : r.form && r.front && r.focused && !r.panel
  if (!ok) {
    bad++
    console.log('FAIL one press', target, theme, w, JSON.stringify(r))
  }
  await p.close()
}

await b.close()
console.log(bad ? `${bad} failing widths` : 'top bar ok')
process.exit(bad ? 1 : 0)
