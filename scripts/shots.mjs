// One screenshot job: node scripts/shots.mjs <url> --viewport 1440x900,390x844 --out <dir> [--full]
// Waits for body[data-surface-ready] (src/dev/run.ts). Writes <dir>/<WxH>.png, or <dir>/FAILED.txt and exit 1.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, stableContext, surfaceState } from './lib/pw.mjs'

const args = process.argv.slice(2)
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const url = args[0]
const sizes = (opt('--viewport') ?? '1440x900').split(',')
// surfaces that show a motion mid-flight need it on (the default is no animation)
const MOTION = /surface=title-flap\b/.test(url ?? '') ? { reducedMotion: 'no-preference' } : {}
const out = opt('--out') ?? '.impeccable/shots/one'
if (!url || url.startsWith('--')) {
  console.error('usage: shots.mjs <url> [--viewport WxH[,WxH]] [--out dir] [--full]')
  process.exit(2)
}

mkdirSync(out, { recursive: true })
rmSync(join(out, 'FAILED.txt'), { force: true })
const browser = await launch()
let failed = ''
try {
  for (const size of sizes) {
    const ctx = await stableContext(browser, size, MOTION)
    const page = await ctx.newPage()
    try {
      await page.goto(url)
      const bad = await surfaceState(page)
      if (bad) failed ||= `${size}: ${bad}`
      else await page.screenshot({ path: join(out, `${size}.png`), fullPage: args.includes('--full') })
    } catch (e) {
      failed ||= `${size}: ${String(e.message).split('\n')[0]}`
    }
    await ctx.close()
  }
} finally {
  await browser.close()
}
if (failed) {
  writeFileSync(join(out, 'FAILED.txt'), failed + '\n')
  console.error(failed)
  process.exit(1)
}
