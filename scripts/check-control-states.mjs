// @ts-nocheck (a dev script: page.evaluate bodies run in the browser)
// Browser check (T1, P3-004): disabled controls don't react to the pointer. In every theme and mode, a disabled menu
// item (menu-disabled surface) keeps its colour, ground and outline when the pointer moves over it (Menu.tsx focuses
// the item under the pointer) and when pressed; keyboard focus on it still shows the ring.
// Usage: node scripts/check-control-states.mjs <base url>   (needs npm run build && npx vite preview)
// a computed specifier: tsc leaves lib/pw.mjs alone (tsconfig.node.json excludes it)
const { launch, stableContext, surfaceState } = await import(new URL('./lib/pw.mjs', import.meta.url).href)

const base = process.argv[2]?.replace(/\/+$/, '') // a trailing slash would make the page path //
if (!base) {
  console.error('usage: check-control-states.mjs <base url>')
  process.exit(2)
}
const themes = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']
const look = (p, sel) => p.$eval(sel, (e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.outlineStyle, c.boxShadow].join(' | ') })
const browser = await launch()
let bad = 0
for (const theme of themes) for (const mode of ['light', 'dark']) {
  const ctx = await stableContext(browser, '1440x900')
  const p = await ctx.newPage()
  const fail = (what, a, b) => (bad++, console.log(`FAIL ${theme} ${mode} ${what}\n  rest:  ${a}\n  after: ${b}`))
  await p.goto(`${base}/?demo=1&theme=${theme}&mode=${mode}&surface=menu-disabled`)
  const st = await surfaceState(p)
  if (st) { fail('surface', st, ''); await ctx.close(); continue }
  // a disabled item that isn't the one focused on open
  const sel = '[role=menu] .mb-i[aria-disabled=true]:not(:focus)'
  await p.$eval(sel, (e) => e.setAttribute('data-probe', ''))
  const item = '[data-probe]'
  await p.mouse.move(1, 1)
  const rest = await look(p, item)
  const box = await p.locator(item).boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 })
  await p.waitForTimeout(60)
  const hover = await look(p, item)
  if (hover !== rest) fail('disabled menu item on hover', rest, hover)
  await p.mouse.down()
  const press = await look(p, item)
  await p.mouse.move(1, 1)
  await p.mouse.up()
  if (press !== rest) fail('disabled menu item pressed', rest, press)
  // keyboard: arrow onto a disabled item; its ring shows
  await p.keyboard.press('Home')
  await p.waitForTimeout(30)
  const kb = await p.evaluate(() => { const a = document.activeElement; return a?.getAttribute('aria-disabled') === 'true' ? getComputedStyle(a).outlineStyle : 'skip' })
  if (kb === 'skip') console.log(`note ${theme} ${mode}: Home landed on an enabled item`)
  if (kb === 'none') fail('disabled menu item keyboard ring', 'outline expected', kb)
  await ctx.close()
}
await browser.close()
console.log(bad ? `${bad} failures` : 'control states ok: disabled menu items ignore the pointer, keep the keyboard ring')
process.exit(bad ? 1 : 0)
