// Plays a walkthrough spec (scripts/walkthroughs/<name>.json) in a Playwright page and keeps a frame each time
// the screen changes, with a drawn pointer that glides to each control. Each frame remembers the caption showing
// (0: the title; n: the n-th `say`); the caption bands are drawn in the page at the end, and scripts/lib/image.mjs
// puts each under its frames. The captions are the numbered steps of the help topic: src/help/media.test.ts keeps
// the two equal.
//
// A walkthrough is { "title": "Add a link", "viewport": "880x560", "pointer"?: false, "steps": [...] } (pointer false: a
// keyboard-only walkthrough, no pointer drawn). Any step may carry
// "say": "Choose Local." (shown from that step on). A step is one of:
//   { "url": "/?demo=1" }                                    open a page (relative to base; theme/mode are added)
//   { "surface": "cards-list" }                              open a surface (scripts/surfaces.txt) and wait for it
//   { "click": { "role": "button", "name": "Add link", "scope": "dialog", "exact": true, "button": "right" } }   click a control
//   { "hover": { ...same as click } }                        move the pointer onto a control
//   { "type": { "label": "URL", "text": "https://example.org" } }   type into a field, key by key (no label: the focused one)
//   { "select": { "label": "Theme", "option": "Index Grid" } }      pick an option of a <select>
//   { "choose": { "click": { ... }, "file": "scripts/walkthroughs/fixtures/x.html" } }  click, then pick a file
//   { "key": "Control+k" }                                   press a key
//   { "wait": 500 }                                          hold still for ms
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { surfaceState } from './pw.mjs'

const TICK = 100 // ms between frames while holding still
const GLIDE = 6 // frames for the pointer to reach a control
/** Requests that would reach a real storage API: a walkthrough must stop before any of them. */
const STORAGE_API = /api\.github\.com|\/api\/v4\/|amazonaws\.com/

/** The overlay: pointer and click ring, in a manual popover so it stays above modal dialogs. */
function overlay() {
  let root = document.getElementById('wt-overlay')
  if (!root) {
    root = document.createElement('div')
    root.id = 'wt-overlay'
    root.setAttribute('popover', 'manual')
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.id = 'wt-cursor'
    svg.setAttribute('viewBox', '0 0 14 21')
    svg.setAttribute('width', '18')
    svg.setAttribute('height', '27')
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', 'M1 1v16l4.2-4 3 7 2.6-1.1-3-6.9H13z')
    path.setAttribute('fill', '#111')
    path.setAttribute('stroke', '#fff')
    path.setAttribute('stroke-width', '1.2')
    path.setAttribute('stroke-linejoin', 'round')
    svg.append(path)
    const ring = document.createElement('div')
    ring.id = 'wt-ring'
    root.append(ring, svg)
    document.body.append(root)
  }
  if (root.matches(':popover-open')) root.hidePopover()
  root.showPopover()
}

export const CSS = `
*{caret-color:transparent!important}
#lr-tooltip{display:none!important}
#wt-overlay{position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;pointer-events:none;overflow:visible}
#wt-cursor{position:absolute;left:0;top:0;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))}
#wt-ring{position:absolute;left:0;top:0;width:28px;height:28px;margin:-14px 0 0 -14px;border:3px solid #d0021b;border-radius:50%;opacity:0}`

/**
 * Play `spec` in `page` and return its frames ({ file, at: ms, say: caption index }) and caption bands (PNG files,
 * title first). `base` is the app origin; theme and mode are added to every url and surface step that has none. Throws on a failed step or when a storage API was called.
 */
export async function record(page, spec, { base, dir, theme, mode }) {
  const frames = []
  const external = []
  let said = 0
  await page.context().route((u) => u.origin !== new URL(base).origin, (r) => (external.push(r.request().url()), r.abort()))
  let last = null
  const t0 = Date.now()
  const frame = async () => {
    const buf = await page.screenshot()
    if (last && buf.equals(last) && frames.at(-1).say === said) return
    last = buf
    const file = join(dir, `f${String(frames.length).padStart(4, '0')}.png`)
    writeFileSync(file, buf)
    frames.push({ file, at: Date.now() - t0, say: said })
  }
  const hold = async (ms) => {
    for (let left = ms; left > 0; left -= TICK) {
      await page.waitForTimeout(Math.min(TICK, left))
      await frame()
    }
  }
  const top = () => page.evaluate(overlay)
  const set = (id, props) => page.evaluate(([i, p]) => Object.assign(document.getElementById(i).style, p), [id, props])
  let at = { x: page.viewportSize().width * 0.72, y: page.viewportSize().height * 0.9 } // a quiet spot to start from
  const glide = async (to) => {
    const from = at
    for (let k = 1; k <= GLIDE; k++) {
      const t = k / GLIDE
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      await set('wt-cursor', { transform: `translate(${from.x + (to.x - from.x) * e}px, ${from.y + (to.y - from.y) * e}px)` })
      await frame()
    }
    at = to
  }
  const locate = ({ role, name, scope, exact, label }) => {
    const root = scope ? page.getByRole(scope).last() : page
    return (label ? root.getByLabel(label, { exact: !!exact }) : root.getByRole(role, { name, exact: !!exact })).first()
  }
  const reach = async (loc) => {
    await loc.scrollIntoViewIfNeeded({ timeout: 5000 })
    await top()
    const b = await loc.boundingBox()
    await glide({ x: b.x + Math.min(b.width / 2, 40), y: b.y + b.height / 2 })
  }
  const press = async (loc, act) => {
    await reach(loc)
    await act()
    await top()
    await set('wt-ring', { transform: `translate(${at.x}px, ${at.y}px)`, opacity: '1' })
    await frame()
    await set('wt-ring', { opacity: '0' })
  }
  const params = (u) => {
    const url = new URL(u, base)
    if (theme && !url.searchParams.has('theme')) url.searchParams.set('theme', theme)
    if (mode && !url.searchParams.has('mode')) url.searchParams.set('mode', mode)
    return url.href
  }

  for (const [i, step] of spec.steps.entries()) {
    try {
      if (step.say) said++
      if (step.url || step.surface) {
        await page.goto(params(step.url ?? `/?demo=1&surface=${step.surface}`))
        if (step.surface) {
          const bad = await surfaceState(page)
          if (bad) throw new Error(bad)
        }
        await page.waitForLoadState('networkidle')
        await page.addStyleTag({ content: CSS })
        await top()
        await set('wt-cursor', { transform: `translate(${at.x}px, ${at.y}px)`, display: spec.pointer === false ? 'none' : '' })
        await frame()
      } else if (step.click) {
        const loc = locate(step.click)
        await press(loc, () => loc.click({ timeout: 5000, button: step.click.button ?? 'left' }))
      } else if (step.hover) {
        const loc = locate(step.hover)
        await reach(loc)
        await loc.hover({ timeout: 5000 })
        await frame()
      } else if (step.choose) {
        const loc = locate(step.choose.click)
        await press(loc, async () => {
          const [chooser] = await Promise.all([page.waitForEvent('filechooser'), loc.click({ timeout: 5000 })])
          await chooser.setFiles(step.choose.file)
        })
      } else if (step.select) {
        const loc = locate({ label: step.select.label, scope: step.select.scope, exact: step.select.exact })
        await press(loc, () => loc.selectOption({ label: step.select.option }))
      } else if (step.type) {
        const { text } = step.type
        if (step.type.label) {
          const field = locate({ label: step.type.label, scope: step.type.scope, exact: step.type.exact })
          await press(field, () => field.click({ timeout: 5000 }))
          await field.fill('') // replace what the form pre-filled
        }
        for (const [k, ch] of [...text].entries()) {
          await page.keyboard.type(ch)
          await page.waitForTimeout(40)
          if (k % 3 === 2 || k === text.length - 1) await frame() // every third key: the GIF stays small
        }
      } else if (step.key) {
        await page.keyboard.press(step.key)
        await page.waitForTimeout(80)
        await top()
        await frame()
      } else if (step.wait) {
        await hold(step.wait)
      } else if (!step.say) throw new Error('unknown step')
      if (step.say && step.wait === undefined) await hold(900) // time to read the new caption
    } catch (e) {
      throw new Error(`step ${i + 1} ${JSON.stringify(step)}: ${String(e.message).split('\n')[0]}`)
    }
  }
  await hold(1500) // rest on the end state
  const hit = external.find((u) => STORAGE_API.test(u))
  if (hit) throw new Error(`the walkthrough reached a storage API (${hit}): stop before the request`)
  return { frames, bands: await bands(page, [spec.title ?? '', ...spec.steps.flatMap((s) => s.say ?? [])], dir) }
}

/**
 * Draw each caption as a dark band the width of the page, in the page itself (its fonts, with glyph fallback
 * for ⌘ and ⋯): captions[0] is the title, captions[n] reads "n/N text". Returns the band PNGs, by caption index.
 */
async function bands(page, captions, dir) {
  const files = []
  for (const [n, text] of captions.entries()) {
    const wide = await page.evaluate(
      ([step, t]) => {
        const band = Object.assign(document.createElement('div'), { id: 'wt-band' })
        Object.assign(band.style, { position: 'absolute', left: '0', top: '0', width: '100vw', height: '44px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: '12px', padding: '0 16px', background: '#141414', color: '#fff', font: '600 16px/1 system-ui, sans-serif', whiteSpace: 'nowrap', overflow: 'hidden' })
        if (step) band.append(Object.assign(document.createElement('b'), { textContent: step, style: 'color:#ffd84d' }))
        band.append(t)
        document.getElementById('wt-overlay').append(band)
        return band.scrollWidth > band.clientWidth
      },
      [n ? `${n}/${captions.length - 1}` : '', text],
    )
    if (wide) throw new Error(`caption ${n} is too long for one line: "${text}"`)
    const file = join(dir, `band${n}.png`)
    await page.locator('#wt-band').screenshot({ path: file })
    await page.evaluate(() => document.getElementById('wt-band').remove())
    files.push(file)
  }
  return files
}
