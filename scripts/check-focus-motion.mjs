// @ts-nocheck (a dev script: page.evaluate bodies run in the browser)
// Browser check (T7, P3-014): with motion ON, focus lands inside each surface within 400ms of opening it:
// the drawer (390), the link sheet, a modal dialog (Export) and the docked Appearance panel (390 and 1440).
// The shots and the other checks run with reduced motion, which hides focus lost to a running transition.
// Usage: node scripts/check-focus-motion.mjs <base url>. Needs a running build. Exit 1 on any miss.
// a non-literal import: tsc (tsconfig.node.json checks scripts/) doesn't follow it into the untyped scripts/lib
const { launch, stableContext, surfaceState } = await import(new URL('./lib/pw.mjs', import.meta.url).href)

const base = process.argv[2]
if (!base || base.startsWith('--')) {
  console.error('usage: check-focus-motion.mjs <base url>')
  process.exit(2)
}

/** name, viewports, how to open it, the surface focus must land in */
const CASES = [
  ['drawer (click)', ['390x844'], (p) => p.getByRole('button', { name: 'Show groups' }).click(), '#nav'],
  ['drawer (Enter)', ['390x844'], async (p) => (await p.getByRole('button', { name: 'Show groups' }).focus(), p.keyboard.press('Enter')), '#nav'],
  ['link sheet', ['390x844', '1440x900'], (p) => p.locator('.top').getByRole('button', { name: 'Add link' }).click(), '.sheet'],
  ['export dialog', ['390x844', '1440x900'], async (p) => {
    await p.getByRole('button', { name: /^Library/ }).first().click()
    await p.getByRole('menuitem', { name: /^Export/ }).click()
  }, 'dialog.modal[open]'],
  ['appearance (docked)', ['390x844', '1440x900'], async (p) => {
    const b = p.getByRole('button', { name: 'Appearance' })
    if (await b.isVisible()) return b.click()
    await p.getByRole('button', { name: 'More' }).click()
    await p.getByRole('menuitem', { name: /^Appearance/ }).click()
  }, 'dialog.theme-panel[open]'],
]

const browser = await launch()
let bad = 0
for (const [name, sizes, open, sel] of CASES) {
  for (const size of sizes) {
    const ctx = await stableContext(browser, size, { motion: true })
    const page = await ctx.newPage()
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
      } catch (e) {
        const at = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.id ? '#' + a.id : ''}.${a.className}` : 'none' })
        msg = /Timeout/.test(String(e)) ? `FAIL focus on ${at} after 400ms` : `FAIL ${String(e).split('\n')[0]}`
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
