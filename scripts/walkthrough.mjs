// @ts-nocheck (a dev script, run by hand; page code runs in the browser)
// Record a scripted walkthrough of the demo app as a small animated GIF (for the help docs).
// Usage: node scripts/walkthrough.mjs <name> [--base http://localhost:4173]
//   reads scripts/walkthroughs/<name>.json, writes .impeccable/walkthroughs/<name>.gif (gitignored).
// Needs ImageMagick (magick or convert) and the browser from scripts/lib/pw.mjs. See scripts/walkthroughs/add-link.json.
//
// A walkthrough is { "viewport": "960x600", "steps": [...] }. A step is one of:
//   { "url": "/?demo=1&theme=index-grid" }                 open a page (relative to --base)
//   { "surface": "cards-list" }                             open a surface (scripts/surfaces.txt) and wait for it
//   { "click": { "role": "button", "name": "Add link", "scope": "dialog" } }   click by role and name (scope: a role to look inside)
//   { "type": { "label": "URL", "text": "https://example.org" } }   type into a field, key by key
//   { "key": "Enter" }                                      press a key
//   { "wait": 500 }                                         hold still for ms
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, parseSize, stableContext, surfaceState } from './lib/pw.mjs'

const MAX_W = 720 // output width cap, px
const MAX_FPS = 12
const MAX_KB = 600
const TICK = 100 // ms between frames while holding still (10 fps)
const MIN_CS = Math.ceil(100 / MAX_FPS) // GIF delays are centiseconds: 9 cs = 11 fps at most

const args = process.argv.slice(2)
const name = args[0]
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:4173'
if (!name || name.startsWith('--')) {
  console.error('usage: walkthrough.mjs <name> [--base url]')
  process.exit(2)
}
const spec = JSON.parse(readFileSync(`scripts/walkthroughs/${name}.json`, 'utf8'))
const size = spec.viewport ?? '960x600'
parseSize(size)

const tool = ['magick', 'convert'].find((t) => {
  try {
    execFileSync(t, ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})
if (!tool) throw new Error('ImageMagick (magick or convert) is needed to build the GIF')

const out = '.impeccable/walkthroughs'
const tmp = join(out, `.frames-${name}`)
rmSync(tmp, { recursive: true, force: true })
mkdirSync(tmp, { recursive: true })

const browser = await launch()
const ctx = await stableContext(browser, size)
const page = await ctx.newPage()
const frames = [] // { file, at }
let last = null
const t0 = Date.now()
/** Keep a frame, unless the screen has not changed since the last one (it just stays longer). */
const frame = async () => {
  const buf = await page.screenshot()
  if (last && buf.equals(last)) return
  last = buf
  const file = join(tmp, `f${String(frames.length).padStart(4, '0')}.png`)
  writeFileSync(file, buf)
  frames.push({ file, at: Date.now() - t0 })
}
const hold = async (ms) => {
  for (let left = ms; left > 0; left -= TICK) {
    await page.waitForTimeout(Math.min(TICK, left))
    await frame()
  }
}
const scope = (s) => (s ? page.getByRole(s).last() : page)

try {
  for (const [i, step] of spec.steps.entries()) {
    const what = `step ${i + 1} ${JSON.stringify(step)}`
    try {
      if (step.url || step.surface) {
        const url = step.url ? new URL(step.url, base).href : `${base}/?demo=1&surface=${step.surface}`
        await page.goto(url)
        if (step.surface) {
          const bad = await surfaceState(page)
          if (bad) throw new Error(bad)
        }
        await page.waitForLoadState('networkidle')
        await page.addStyleTag({ content: '*{caret-color:transparent!important}' }) // a blinking caret would make every frame differ
        await frame()
      } else if (step.click) {
        const { role, name: n, scope: s, exact } = step.click
        await scope(s).getByRole(role, { name: n, exact: !!exact }).first().click({ timeout: 5000 })
        await frame()
      } else if (step.type) {
        const { label, text, scope: s } = step.type
        const field = scope(s).getByLabel(label, { exact: false }).first()
        await field.click({ timeout: 5000 })
        await field.fill('') // replace what the form pre-filled
        for (const [k, ch] of [...text].entries()) {
          await page.keyboard.type(ch)
          await page.waitForTimeout(45)
          if (k % 3 === 2 || k === text.length - 1) await frame() // every third key: the GIF stays small
        }
      } else if (step.key) {
        await page.keyboard.press(step.key)
        await page.waitForTimeout(60)
        await frame()
      } else if (step.wait) {
        await hold(step.wait)
      } else throw new Error('unknown step')
    } catch (e) {
      throw new Error(`${what}: ${String(e.message).split('\n')[0]}`)
    }
  }
  await hold(1200) // rest on the end state
} finally {
  await browser.close()
}

// Each frame shows until the next one; the last holds 1.5 s. Delays are whole centiseconds, never faster than MAX_FPS.
const cs = frames.map((f, i) => Math.max(MIN_CS, Math.round(((frames[i + 1]?.at ?? f.at + 1500) - f.at) / 10)))
const gif = join(out, `${name}.gif`)
const build = (width, colors) => {
  const seq = frames.flatMap((f, i) => ['-delay', String(cs[i]), f.file])
  execFileSync(tool, [...seq, '-resize', `${width}x>`, '-dither', 'None', '-colors', String(colors), '-layers', 'OptimizePlus', '-layers', 'OptimizeTransparency', '-loop', '0', gif])
  return statSync(gif).size / 1024
}
let kb = 0
for (const [w, c] of [[MAX_W, 96], [MAX_W, 64], [640, 48], [560, 32], [480, 32]]) {
  kb = build(w, c)
  if (kb <= MAX_KB) {
    console.log(`${gif}: ${frames.length} frames, ${w}px wide, ${c} colors, ${Math.round(kb)} KB`)
    break
  }
}
rmSync(tmp, { recursive: true, force: true })
if (kb > MAX_KB) {
  console.error(`${gif} is ${Math.round(kb)} KB, over the ${MAX_KB} KB target: shorten the walkthrough or use a quieter page`)
  process.exit(1)
}
