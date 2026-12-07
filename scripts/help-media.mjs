// Build the help docs' screenshots and walkthrough GIFs: `npm run help:media [-- --no-build] [--only id,id]`
// Reads scripts/help-media.json, builds the app, serves it on its own preview port, renders every entry into
// public/help/ (committed), optimizes it, removes files no entry makes, and writes src/help/media.ts (sizes for
// HelpBody). Prints each file's size and the total; fails over the budget. Rebuild afterwards to bundle the media.
//   { "id", "kind": "png" | "gif", "surface" (png) or "walkthrough", "theme"?, "mode"?, "viewport"?, "crop"?, "width"?, "blur"? }
//   A PNG from a walkthrough is its end state, without the pointer. theme "": leave the app its own theme.
//   crop (png): a CSS selector (shoot that element, e.g. "dialog[open]": the text stays at its own size) or
//   { x, y, width, height }. width: scale a PNG down to it. A GIF crops in its walkthrough ("crop": record.mjs).
// A GIF also gets <id>.poster.png, its first frame: shown instead of the animation under prefers-reduced-motion.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, stableContext, surfaceState } from './lib/pw.mjs'
import { CSS, record } from './lib/record.mjs'
import { caption, encodeGif, kb, optimizePng, size } from './lib/image.mjs'

const BUDGET_KB = 6 * 1024
const PORT = 5587
const OUT = 'public/help'
const MEDIA_TS = 'src/help/media.ts'
const args = process.argv.slice(2)
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null
const { defaults, media } = JSON.parse(readFileSync('scripts/help-media.json', 'utf8'))
const files = (m) => (m.kind === 'gif' ? [`${m.id}.gif`, `${m.id}.poster.png`] : [`${m.id}.png`])

if (!args.includes('--no-build')) execFileSync('npm', ['run', 'build'], { stdio: 'inherit' })
const served = `http://localhost:${PORT}`
// the address the media show: no port (go-links shows it), and *.localhost is a secure context like localhost
const base = 'http://linkr.localhost'
// --bypass-lock: another preview of this checkout (on its own port) may be running
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'ignore', 'inherit'] })
const stop = () => server.exitCode === null && server.kill()
process.on('exit', stop)
for (let t = 0; ; t++) {
  if (server.exitCode !== null || t > 100) throw new Error(`preview did not start on ${served}`)
  await new Promise((r) => setTimeout(r, 200))
  try {
    if ((await fetch(served, { signal: AbortSignal.timeout(2000) })).ok) break
  } catch {
    // not up yet
  }
}

mkdirSync(OUT, { recursive: true })
const tmp = join('.impeccable/walkthroughs', '.frames-help')
const browser = await launch()
try {
  for (const m of media) {
    if (only && !only.includes(m.id)) continue
    const spec = m.walkthrough && JSON.parse(readFileSync(`scripts/walkthroughs/${m.walkthrough}.json`, 'utf8'))
    // a walkthrough records at its own viewport (GIFs: 1440 wide, so the top bar shows its labels) unless the entry names one
    const o = { ...defaults, viewport: spec?.viewport ?? defaults.viewport, ...m }
    const ctx = await stableContext(browser, o.viewport, { bypassCSP: true, permissions: ['clipboard-read', 'clipboard-write'] })
    // every shot runs airgapped: the shown origin is served by the preview, anything else is aborted
    await ctx.route(() => true, (r) => r.abort())
    await ctx.route((u) => u.origin === base, async (r) => r.fulfill({ response: await r.fetch({ url: served + r.request().url().slice(base.length) }) }))
    const page = await ctx.newPage()
    try {
      rmSync(tmp, { recursive: true, force: true })
      mkdirSync(tmp, { recursive: true })
      if (m.kind === 'gif') {
        const { frames, bands } = await record(page, spec, { base, dir: tmp, theme: o.theme, mode: o.mode })
        const shown = caption(frames, bands, tmp)
        const r = encodeGif(shown, join(OUT, `${m.id}.gif`))
        const poster = join(OUT, `${m.id}.poster.png`)
        copyFileSync(shown[0].file, poster)
        optimizePng(poster, r.width)
        console.log(`${m.id}.gif: ${frames.length} frames, ${r.width}px, ${r.colors} colors`)
      } else {
        if (spec) await record(page, { ...spec, pointer: false }, { base, dir: tmp, theme: o.theme, mode: o.mode })
        else {
          await page.goto(`${base}/?demo=1&surface=${m.surface}&theme=${o.theme}&mode=${o.mode}`)
          const bad = await surfaceState(page)
          if (bad) throw new Error(bad)
        }
        await page.addStyleTag({ content: CSS })
        if (o.blur !== false) await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
        await page.waitForTimeout(150)
        const file = join(OUT, `${m.id}.png`)
        if (typeof o.crop === 'string') await page.locator(o.crop).last().screenshot({ path: file })
        else await page.screenshot({ path: file, clip: o.crop })
        optimizePng(file, o.width)
        console.log(`${m.id}.png`)
      }
    } catch (e) {
      throw new Error(`${m.id}: ${e.message}`)
    } finally {
      await ctx.unrouteAll({ behavior: 'ignoreErrors' }) // late requests (lazy images) must not fail the run
      await ctx.close()
    }
  }
} finally {
  await browser.close()
  rmSync(tmp, { recursive: true, force: true })
  stop()
}

// Remove what no entry makes, then describe what is left.
const wanted = new Set(media.flatMap(files))
for (const f of readdirSync(OUT)) if (!wanted.has(f)) rmSync(join(OUT, f))
const rows = media.map((m) => {
  const [file, poster] = files(m)
  const [width, height] = size(join(OUT, file))
  return `  '${file}': { width: ${width}, height: ${height}${poster ? `, poster: '${poster}'` : ''} },`
})
writeFileSync(
  MEDIA_TS,
  `// Generated by \`npm run help:media\` (scripts/help-media.mjs) from scripts/help-media.json. Do not edit.
import type { HelpMediaInfo } from './types'

/** Every help image in public/help, by file name: its pixel size, and the still poster of a GIF. */
export const HELP_MEDIA: Record<string, HelpMediaInfo> = {
${rows.join('\n')}
}
`,
)
let total = 0
for (const f of [...wanted].sort()) {
  const k = kb(join(OUT, f))
  total += k
  console.log(`${String(Math.round(k)).padStart(5)} KB  ${f}`)
}
console.log(`${wanted.size} files, ${(total / 1024).toFixed(2)} MB total (budget ${BUDGET_KB / 1024} MB). Now run npm run build.`)
if (total > BUDGET_KB) {
  console.error('Over the help media budget: shorten walkthroughs or crop screenshots')
  process.exit(1)
}
