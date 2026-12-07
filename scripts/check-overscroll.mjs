// @ts-nocheck (a dev script: page.evaluate bodies run in the browser)
// Browser check: the page never scrolls past the app. On load, and after opening and closing Appearance, the link
// sheet and Help, document.scrollingElement is no taller or wider than the viewport, in all 4 themes at 1440x900 and
// 390x844, with motion on (title motions run) and reduced.
// Usage: node scripts/check-overscroll.mjs <base url>. Needs a running build. Exit 1 on any miss.
const { launch, stableContext } = await import(new URL('./lib/pw.mjs', import.meta.url).href)

const base = process.argv[2]
if (!base || base.startsWith('--')) {
  console.error('usage: check-overscroll.mjs <base url>')
  process.exit(2)
}
const THEMES = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']

/** From the bar, or from More when the tool is folded into it. */
async function tool(p, name) {
  const b = p.locator('header.top').getByRole('button', { name, exact: true })
  if (await b.isVisible()) return b.click()
  await p.locator('header.top').getByRole('button', { name: 'More' }).click()
  await p.getByRole('menuitem', { name: new RegExp(`^${name}`) }).click()
}
const STEPS = [
  ['Appearance', (p) => tool(p, 'Appearance'), 'dialog.theme-panel[open]'],
  ['sheet', (p) => p.locator('header.top').getByRole('button', { name: 'Add link' }).click(), '.sheet'],
  // a bare known topic opens the Help panel over the library (the bar's "?" hides at 390 with the search folded)
  ['Help', (p) => p.evaluate(() => (location.hash = '#/help/search-operators')), 'dialog.help-panel[open]'],
]
const over = (p) =>
  p.evaluate(() => {
    const se = document.scrollingElement
    return se.scrollHeight > innerHeight || se.scrollWidth > innerWidth ? `${se.scrollWidth}x${se.scrollHeight} in ${innerWidth}x${innerHeight}` : ''
  })

const browser = await launch()
let bad = 0
for (const motion of [true, false]) for (const theme of THEMES) for (const size of ['1440x900', '390x844']) {
  const ctx = await stableContext(browser, size, { motion })
  const p = await ctx.newPage()
  await p.goto(`${base}/?demo=1&theme=${theme}`)
  await p.waitForSelector('header.top')
  await p.waitForTimeout(900) // title motions run their course
  const fails = []
  const check = async (when) => {
    const o = await over(p)
    if (o) fails.push(`${when}: ${o}`)
  }
  await check('load')
  for (const [name, open, sel] of STEPS) {
    try {
      await open(p)
      await p.waitForSelector(sel, { timeout: 3000 })
      await p.waitForTimeout(300)
      await check(`${name} open`)
      await p.keyboard.press('Escape')
      await p.waitForSelector(sel, { state: 'detached', timeout: 3000 }).catch(() => {})
      await p.waitForTimeout(300)
      await check(`${name} closed`)
    } catch (e) {
      fails.push(`${name}: ${e.message.split('\n')[0]}`)
    }
  }
  for (const f of fails) console.log('FAIL', theme, size, motion ? 'motion' : 'reduced', f)
  bad += fails.length
  await ctx.close()
}
await browser.close()
console.log(bad ? `${bad} failures` : 'overscroll ok: the page never scrolls past the app')
process.exit(bad ? 1 : 0)
