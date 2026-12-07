// @ts-nocheck (a dev script, run by hand; page code runs in the browser)
// node scripts/contact-sheet.mjs <pass>: writes .impeccable/shots/pass-<pass>/index.html,
// one row per surface (scripts/surfaces.txt), columns theme x mode x viewport. A missing shot or FAILED.txt shows as FAILED.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const pass = process.argv[2]
if (!pass) {
  console.error('usage: contact-sheet.mjs <pass>')
  process.exit(2)
}
const dir = `.impeccable/shots/pass-${pass}`
const THEMES = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']
const MODES = ['light', 'dark']
const SIZES = { desktop: '1440x900', mobile: '390x844' }
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const surfaces = readFileSync('scripts/surfaces.txt', 'utf8')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.trim().split(/\s+/))
  .map(([id, vp]) => ({ id, sizes: vp.split(',').map((v) => SIZES[v]) }))

const cols = THEMES.flatMap((t) => MODES.flatMap((m) => ['desktop', 'mobile'].map((v) => ({ t, m, size: SIZES[v], v }))))
let failed = 0
const cell = (id, c, own) => {
  if (!own.includes(c.size)) return '<td class="na"></td>'
  if (!existsSync(join(dir, id))) return '<td class="na" title="not run"></td>'
  const base = `${id}/${c.t}-${c.m}`
  const png = `${base}/${c.size}.png`
  if (existsSync(join(dir, png)) && !existsSync(join(dir, base, 'FAILED.txt'))) return `<td><a href="${png}"><img loading="lazy" src="${png}" alt="${esc(id)} ${c.t} ${c.m} ${c.v}"></a></td>`
  failed++
  const why = existsSync(join(dir, base, 'FAILED.txt')) ? readFileSync(join(dir, base, 'FAILED.txt'), 'utf8') : 'no screenshot'
  return `<td class="bad" title="${esc(why)}">FAILED</td>`
}

const rows = surfaces.map((s) => `<tr><th scope="row">${esc(s.id)}</th>${cols.map((c) => cell(s.id, c, s.sizes)).join('')}</tr>`).join('\n')
const head = cols.map((c) => `<th scope="col">${c.t}<br>${c.m} ${c.v}</th>`).join('')
writeFileSync(
  join(dir, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>Linkr surfaces, pass ${esc(pass)}</title>
<style>
body{font:12px system-ui,sans-serif;margin:0;background:#fff;color:#111}
table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:2px;vertical-align:top}
thead th{position:sticky;top:0;background:#eee;z-index:1}tbody th{position:sticky;left:0;background:#eee;text-align:left;min-width:9em}
img{width:200px;display:block}.bad{background:#e4002b;color:#fff;font-weight:700;text-align:center}.na{background:#f4f4f4}
</style>
<p>${surfaces.length} surfaces, ${failed} failed.</p>
<table><thead><tr><th></th>${head}</tr></thead><tbody>
${rows}
</tbody></table>
`,
)
console.log(`${join(dir, 'index.html')}: ${surfaces.length} surfaces, ${failed} FAILED cells`)
