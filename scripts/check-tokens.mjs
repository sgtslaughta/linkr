// Browser check (P1-127): Spacing, Row height, Icon size and Border width change every view.
// Usage: node scripts/check-tokens.mjs <base url> [--shots dir]
// Needs a running build. For each view surface, in all 4 themes, sets each token to its slider's min and max
// (inline on <html>, as the Appearance panel does) and compares a representative computed style per view.
// Prints one FAIL line per token/view pair that doesn't move; --shots also saves min/max screenshots.
import { mkdirSync } from 'node:fs'
import { launch, stableContext, surfaceState } from './lib/pw.mjs'

const args = process.argv.slice(2)
const base = args[0]?.replace(/\/+$/, '') // a trailing slash would make the page path //
if (!base || base.startsWith('--')) {
  console.error('usage: check-tokens.mjs <base url> [--shots dir]')
  process.exit(2)
}
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : undefined

// token -> [min, max] (the Appearance panel's slider ranges)
const TOKENS = { '--space': ['4px', '16px'], '--row-h': ['32px', '80px'], '--icon-size': ['12px', '32px'], '--border-w': ['0px', '3px'] }
// surface -> what to measure per token: [selector, css property]
const VIEWS = {
  'cards-list': { '--space': ['.tile', 'padding-left'], '--icon-size': ['.tile-h .fav', 'width'], '--border-w': ['.tile', 'border-left-width'] },
  // table rows: TableView adds the Row height difference in JS (it windows on the height): see shapeTokens.test.tsx
  'view-table': { '--space': ['.dt-row .dt-name', 'padding-left'], '--icon-size': ['.dt-t .fav', 'width'], '--border-w': ['.dt-row td', 'border-bottom-width'] },
  'view-start': { '--space': ['.start-link', 'column-gap'], '--row-h': ['.start-link', 'height'], '--icon-size': ['.start-link .fav', 'width'], '--border-w': ['.start-h', 'border-bottom-width'] },
  'view-miller': { '--space': ['.miller-item', 'padding-left'], '--row-h': ['.miller-item', 'height'], '--icon-size': ['.miller-link .fav', 'width', '.miller-item'], '--border-w': ['.miller-col', 'border-right-width'] },
  sidebar: { '--space': ['.nav-item', 'column-gap'], '--row-h': ['.nav-item', 'height'], '--icon-size': ['.nav-item > svg', 'width'], '--border-w': ['.nav', 'border-right-width'] },
  'detail-link': { '--space': ['.detail', 'padding-left'], '--border-w': ['.detail', 'border-left-width'] },
}
// the sidebar shows on every library surface: measure it on the cards one
const surfaceOf = (v) => (v === 'sidebar' ? 'cards-list' : v)
// --row-h and --border-w also reach the views through --row-d / --border-d (apply.ts): set both, as applyTheme does
const set = (name, v, theme) => {
  const ty = theme === 'terminal-yellow'
  if (name === '--row-h') return { [name]: v, '--row-d': `${Number.parseFloat(v) - (ty ? 64 : 48)}px` }
  if (name === '--border-w') return { [name]: v, '--border-d': `${Number.parseFloat(v) - (ty ? 1.5 : 1)}px` }
  return { [name]: v }
}
// Index Grid draws card lines as inset shadows (border: 0)
const PROBE = { 'index-grid': { 'cards-list': { '--border-w': [".tile:not([aria-selected='true'])", 'box-shadow'] } } }

const browser = await launch()
let bad = 0
for (const theme of ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']) {
  const ctx = await stableContext(browser, '1440x900')
  for (const [view, probes] of Object.entries(VIEWS)) {
    const page = await ctx.newPage()
    await page.goto(`${base}/?demo=1&theme=${theme}&mode=light&surface=${surfaceOf(view)}`)
    if (await surfaceState(page)) {
      console.log(`FAIL ${theme} ${view}: surface did not load`)
      bad++
      continue
    }
    for (const [token, [sel, prop, open]] of Object.entries({ ...probes, ...PROBE[theme]?.[view] })) {
      if (open) await page.click(open) // a group's links show once it is chosen
      const out = []
      for (const [i, v] of TOKENS[token].entries()) {
        const vars = set(token, v, theme)
        out.push(await page.evaluate(([vars, sel, prop]) => {
          const root = document.documentElement
          const was = Object.fromEntries(Object.keys(vars).map((k) => [k, root.style.getPropertyValue(k)]))
          for (const [k, x] of Object.entries(vars)) root.style.setProperty(k, x)
          const el = document.querySelector(sel)
          const r = el ? getComputedStyle(el).getPropertyValue(prop) : 'missing'
          window.__restore = was
          return r
        }, [vars, sel, prop]))
        if (shots) {
          mkdirSync(`${shots}/${theme}/${view}`, { recursive: true })
          await page.screenshot({ path: `${shots}/${theme}/${view}/${token.slice(2)}-${i ? 'max' : 'min'}.png` })
        }
        await page.evaluate(() => { for (const [k, x] of Object.entries(window.__restore)) document.documentElement.style.setProperty(k, x) })
      }
      const ok = out[0] !== out[1] && !out.includes('missing')
      if (!ok) bad++
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${theme} ${view} ${token}: ${sel} ${prop} ${out.join(' -> ')}`)
    }
    await page.close()
  }
  await ctx.close()
}
await browser.close()
console.log(bad ? `${bad} failing` : 'all tokens move every view')
process.exit(bad ? 1 : 0)
