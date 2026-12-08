// @ts-nocheck (a dev script: page.evaluate bodies run in the browser)
// Browser check (T7, P3-014): with motion ON, focus lands inside each surface within 400ms of opening it:
// the drawer (390), the link sheet, a modal dialog (Export) and the overlaid Appearance panel (390, 1280, 1440).
// Appearance (I2): Tab and Shift+Tab never leave the panel (it covers app controls), and Esc closes it with focus
// back on its opener (the Appearance button where the bar shows it).
// Help: after focus lands, change topic twice and close; the app must still render with no page error (a concise
// effect returning scrollIntoView's Promise once blanked it, C1).
// The shots and the other checks run with reduced motion, which hides focus lost to a running transition.
// Usage: node scripts/check-focus-motion.mjs <base url>. Needs a running build. Exit 1 on any miss.
// a non-literal import: tsc (tsconfig.node.json checks scripts/) doesn't follow it into the untyped scripts/lib
const { launch, stableContext, surfaceState } = await import(new URL('./lib/pw.mjs', import.meta.url).href)

const base = process.argv[2]?.replace(/\/+$/, '') // a trailing slash would make the page path //
if (!base || base.startsWith('--')) {
  console.error('usage: check-focus-motion.mjs <base url>')
  process.exit(2)
}

/** name, viewports, how to open it, the surface focus must land in, then (optional) what to do with it */
const CASES = [
  ['drawer (click)', ['390x844'], (p) => p.getByRole('button', { name: 'Show groups' }).click(), '#nav'],
  ['drawer (Enter)', ['390x844'], async (p) => (await p.getByRole('button', { name: 'Show groups' }).focus(), p.keyboard.press('Enter')), '#nav'],
  ['link sheet', ['390x844', '1440x900'], (p) => p.locator('.top').getByRole('button', { name: 'Add link' }).click(), '.sheet'],
  ['export dialog', ['390x844', '1440x900'], async (p) => {
    await p.getByRole('button', { name: /^Library/ }).first().click()
    await p.getByRole('menuitem', { name: /^Export/ }).click()
  }, 'dialog.modal[open]'],
  ['appearance', ['390x844', '1280x800', '1440x900'], async (p) => {
    const b = p.getByRole('button', { name: 'Appearance' })
    if (await b.isVisible()) return b.click()
    await p.getByRole('button', { name: 'More', exact: true }).click()
    await p.getByRole('menuitem', { name: /^Appearance/ }).click()
  }, 'dialog.theme-panel[open]', true],
  ['help (topic twice, close)', ['390x844', '1440x900'], async (p) => {
    await p.evaluate(() => document.activeElement?.blur())
    await p.keyboard.press('?')
  }, 'dialog.help-panel[open]', false, async (p) => {
    const nav = p.getByRole('navigation', { name: 'Help topics' })
    for (const t of ['Themes', 'Custom CSS']) {
      if (!(await nav.getByRole('link', { name: t }).isVisible())) await nav.getByRole('button', { name: 'Topics' }).click()
      await nav.getByRole('link', { name: t }).click()
      await p.getByRole('heading', { level: 3, name: t }).waitFor({ timeout: 2000 })
    }
    await p.keyboard.press('Escape')
    await p.waitForTimeout(300)
    const alive = await p.evaluate(() => !document.querySelector('dialog.help-panel[open]') && !!document.querySelector('.top') && document.body.innerText.length > 50)
    if (!alive) throw new Error('the app is gone after changing help topics and closing')
  }],
]

/** Tab 60 times each way inside `sel`, then Esc: a message on the first miss, '' when it held. */
async function trapped(p, sel) {
  for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 60; i++) {
    await p.keyboard.press(key)
    if (!(await p.evaluate((s) => !!document.activeElement?.closest(s), sel))) return `${key} #${i + 1} left the panel`
  }
  const shown = await p.getByRole('button', { name: 'Appearance' }).isVisible()
  await p.keyboard.press('Escape')
  await p.waitForTimeout(100)
  const back = await p.evaluate((s) => ({ open: !!document.querySelector(s), label: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName }), sel)
  if (back.open) return 'Esc left it open'
  if (shown ? back.label !== 'Appearance' : back.label === 'BODY') return `Esc returned focus to ${back.label}`
  return ''
}

const browser = await launch()
let bad = 0
for (const [name, sizes, open, sel, trap, after] of CASES) {
  for (const size of sizes) {
    const ctx = await stableContext(browser, size, { motion: true })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]))
    await page.goto(`${base}/?demo=1&surface=cards-list`)
    const fail = await surfaceState(page)
    let msg = fail && `surface did not load: ${fail}`
    if (!msg) {
      try {
        await open(page)
        const t0 = Date.now()
        await page.waitForFunction((s) => {
          const el = document.querySelector(s)
          return !!el && el.contains(document.activeElement) && document.activeElement !== el
        }, sel, { timeout: 400 })
        msg = `ok in ${Date.now() - t0}ms`
        const miss = trap && (await trapped(page, sel))
        if (miss) msg = `FAIL ${miss}`
        if (!msg.startsWith('FAIL') && after) await after(page)
        if (errors.length) throw new Error(`page error: ${errors[0]}`)
      } catch (e) {
        const at = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}.${a.className}` : 'none' })
        const first = String(e).split('\n')[0]
        msg = /Timeout/.test(first) && !msg ? `FAIL focus on ${at} after 400ms` : `FAIL ${errors.length ? `page error: ${errors[0]} (then ${first})` : first}`
      }
    }
    if (msg.startsWith('FAIL') || fail) bad++
    console.log(`${msg.startsWith('ok') ? 'ok  ' : 'FAIL'} ${name} ${size}: ${msg}`)
    await ctx.close()
  }
}
await browser.close()
console.log(bad ? `${bad} failed` : 'all surfaces took focus with motion on')
process.exit(bad ? 1 : 0)
