// @ts-nocheck (a dev script: page.evaluate bodies run in the browser)
// Browser check: the top bar never overflows, and every tool stays reachable, at 320-1920px in every theme and mode,
// and untouched (no control moves or resizes) when the Appearance or Help panel opens over the app.
// Its menus (and a card's row menu) stay 8px inside the screen on phones (320, 390). One-press checks under the
// Appearance panel close it with Esc first, so a covered target is still pressed.
// Usage: PW_CORE=<path to playwright-core> CHROME=<chromium binary> node scripts/check-topbar.mjs <base url> [shot dir]
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PW_CORE ?? 'playwright-core')
const [base, shots] = process.argv.slice(2)
const themes = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']
// every tool must be a visible bar button or, once folded, an item of the More menu
const TOOLS = ['Undo', 'Redo', 'Add link', 'Add group', 'YAML', 'Appearance', 'Library', 'Sources', 'Settings', 'Compact', 'Comfortable', 'Spacious']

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
// Overlay panels (user ruling over P2-018): opening Appearance or Help never moves or resizes a top-bar control.
const open = {
  Appearance: async (p) => {
    const btn = p.locator('header.top button[aria-label=Appearance]')
    if (await btn.isVisible()) return btn.click()
    await p.click('header.top button[aria-label=More]')
    await p.click('[role=menu][aria-label=More] [role^=menuitem]:has-text("Appearance")')
  },
  Help: (p) => p.click('header.top .help-link'),
}
const barBoxes = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('header.top :is(button, label.search, .help-link)')].map((e) => {
      const r = e.getBoundingClientRect()
      return `${e.getAttribute('aria-label') || e.className}@${Math.round(r.left)},${Math.round(r.width)}`
    }),
  )
for (const theme of themes) for (const mode of ['light', 'dark']) for (const [panel, show] of Object.entries(open)) for (const w of [1280, 1440, 1600, 1920]) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } })
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=${mode}`)
  await p.waitForSelector('header.top')
  await p.waitForTimeout(80)
  const before = await barBoxes(p)
  await show(p)
  await p.waitForSelector('.modal:is(.theme-panel, .help-panel)[open]')
  await p.waitForTimeout(80)
  const after = await barBoxes(p)
  const moved = after.filter((x, i) => x !== before[i])
  if (moved.length || after.length !== before.length) {
    bad++
    console.log('FAIL overlay', panel, theme, mode, w, JSON.stringify(moved))
  }
  if (shots) await p.screenshot({ path: `${shots}/overlay-${panel}-${theme}-${mode}-${w}.png`, clip: { x: 0, y: 0, width: w, height: 64 } })
  await p.close()
}

// One press is enough beside an open Appearance (P2-019): + Link opens its form in front (focused, panel closed),
// and More opens its menu. A target the overlaid panel covers is pressed after Esc closes the panel, as a user would.
for (const theme of themes) for (const w of [1280, 1440, 1559]) for (const target of ['Add link', 'More']) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } })
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=light`)
  await p.waitForSelector('header.top')
  await open.Appearance(p)
  await p.waitForSelector('.modal.theme-panel[open]')
  await p.waitForTimeout(80)
  const covered = await p.evaluate((target) => {
    const btn = document.querySelector(`header.top button[aria-label="${target}"]`)
    const edge = document.querySelector('.modal.theme-panel[open]').getBoundingClientRect().left
    return !btn ? null : btn.getBoundingClientRect().right > edge
  }, target)
  if (covered === null) { // not in the bar at this width (More only exists once tools fold)
    await p.close()
    continue
  }
  if (covered) {
    await p.keyboard.press('Escape')
    await p.waitForSelector('.modal.theme-panel[open]', { state: 'detached' }).catch(() => {})
  }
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

// Menus on phones (review I1): every top-bar menu and a card's row menu stay 8px inside the screen at 320 and 390.
for (const theme of themes) for (const w of [320, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: 800 } })
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=light`)
  await p.waitForSelector('header.top')
  await p.waitForTimeout(80)
  const out = []
  const edges = (what) =>
    p.evaluate(([what, w]) => {
      const m = [...document.querySelectorAll('[role=menu]')].at(-1)
      if (!m) return `${what}: no menu`
      const r = m.getBoundingClientRect()
      return r.left < 7.5 || r.right > w - 7.5 ? `${what}: ${Math.round(r.left)}-${Math.round(r.right)}` : ''
    }, [what, w])
  const menus = p.locator('header.top button[aria-haspopup=menu]:visible')
  for (let i = 0; i < (await menus.count()); i++) {
    const m = menus.nth(i)
    const label = (await m.getAttribute('aria-label')) ?? (await m.textContent()).trim()
    await m.click()
    await p.waitForTimeout(60)
    out.push(await edges(label))
    await p.keyboard.press('Escape')
    await p.waitForTimeout(40)
  }
  // a card's row menu, from the keyboard (Shift+F10 on the focused list)
  const list = p.locator('[role=grid], [role=listbox]').first()
  await list.focus()
  await p.keyboard.press('j')
  await p.keyboard.press('Shift+F10')
  await p.waitForTimeout(80)
  out.push(await edges('row menu'))
  await p.keyboard.press('Escape')
  for (const o of out.filter(Boolean)) {
    bad++
    console.log('FAIL menu edge', theme, w, o)
  }
  await p.close()
}

await b.close()
console.log(bad ? `${bad} failing widths` : 'top bar ok')
process.exit(bad ? 1 : 0)
