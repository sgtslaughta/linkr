// Record one scripted walkthrough of the demo app as an animated GIF, to try a script out.
// Usage: node scripts/walkthrough.mjs <name> [--base http://localhost:4173] [--theme catalog-number] [--mode light]
//   reads scripts/walkthroughs/<name>.json (step format: scripts/lib/record.mjs), writes .impeccable/walkthroughs/<name>.gif
//   (gitignored). The help docs' GIFs are made by `npm run help:media` (scripts/help-media.mjs) instead.
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, stableContext } from './lib/pw.mjs'
import { record } from './lib/record.mjs'
import { caption, encodeGif } from './lib/image.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const name = args[0]
if (!name || name.startsWith('--')) {
  console.error('usage: walkthrough.mjs <name> [--base url] [--theme id] [--mode light|dark]')
  process.exit(2)
}
const spec = JSON.parse(readFileSync(`scripts/walkthroughs/${name}.json`, 'utf8'))
const out = '.impeccable/walkthroughs'
const dir = join(out, `.frames-${name}`)
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
if (!process.env.KEEP_FRAMES) process.on('exit', () => rmSync(dir, { recursive: true, force: true }))

const browser = await launch()
let frames
let bands
try {
  const page = await (await stableContext(browser, spec.viewport ?? '880x560', { bypassCSP: true, permissions: ['clipboard-read', 'clipboard-write'] })).newPage()
  ;({ frames, bands } = await record(page, spec, { base: opt('--base', 'http://localhost:4173'), dir, theme: opt('--theme', 'catalog-number'), mode: opt('--mode', 'light') }))
} finally {
  await browser.close()
}
const gif = join(out, `${name}.gif`)
const r = encodeGif(caption(frames, bands, dir), gif)
console.log(`${gif}: ${frames.length} frames, ${r.width}px wide, ${r.colors} colors, ${Math.round(r.kb)} KB`)
