// Plays a walkthrough spec (scripts/walkthroughs/<name>.json) in a Playwright page and keeps a frame each time
// the screen changes, with a drawn pointer that glides to each control. Each frame remembers the caption showing
// (0: the title; n: the n-th `say`); the caption bands are drawn in the page at the end, and scripts/lib/image.mjs
// puts each under its frames. The captions are the numbered steps of the help topic: src/help/media.test.ts keeps
// the two equal.
//
// A walkthrough is { "title": "Add a link", "viewport": "1440x900", "pointer"?: false, "clip"?: { x, y, width, height },
// "crop"?: { width, height, x?, y? }, "steps": [...] } (pointer false: a keyboard-only walkthrough, no pointer drawn;
// clip: record only that fixed part of the page; crop: record a window of that size that follows the action, so the
// UI text keeps its size in the GIF: it starts at x, y (default 0, 0), pans just enough to show each control the
// pointer goes to, and the open dialog or menu (as much as fits); "init": a script run in the page before the app,
// "mock": a module whose `mock(context)` stubs a storage endpoint in the browser, never the network). The title shows for TITLE_MS, each caption for at least SAY_MS.
// Any step may carry "quiet": true (no frames while it runs) and
// "say": "Choose Local." (shown from that step on). A step is one of:
//   { "url": "/?demo=1" }                                    open a page (relative to base; theme/mode are added)
//   { "surface": "cards-list" }                              open a surface (scripts/surfaces.txt) and wait for it
//   { "click": { "role": "button", "name": "Add link", "scope": "dialog", "exact": true, "button": "right" } }   click a control
//   { "hover": { ...same as click } }                        move the pointer onto a control
//   { "type": { "label": "URL", "text": "https://example.org", "burst"?: true } }   type into a field, key by key (no
//                                                            label: the focused one; burst: all at once, one frame)
//   { "select": { "label": "Theme", "option": "Index Grid" } }      pick an option of a <select>
//   { "choose": { "click": { ... }, "file": "scripts/walkthroughs/fixtures/x.html" } }  click, then pick a file
//   { "key": "Control+k" }                                   press a key
//   { "show": { "css": ".toast" } }                         pan the window to a box (a CSS selector or a click-style locator), then hold
//   { "wait": 500 }                                          hold still for ms
//   { "drag": { "from": { ...same as click }, "to": { ... } } }   drag one control onto another
//   { "remote": ["from", "to"] }                             another device edits the stored file (a mock's hook)
// A caption may set `code` in backticks: it is drawn in the mono code font, as the help topic shows it.
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { surfaceState } from './pw.mjs'

const TICK = 100 // ms between frames while holding still
const GLIDE = 6 // frames for the pointer to reach a control
const TITLE_MS = 1500 // the title card shows at least this long
const SAY_MS = 2500 // each caption shows at least this long
const BAND_H = 44 // caption band height at the GIF's width (image.mjs MAX_W)
const OUT_W = 720
const MARGIN = 24 // px kept around what the crop window pans to
/** The open dialog or menu the crop window keeps in view (the last one opened is on top). */
const LAYER = 'dialog[open], [role="menu"], [role="dialog"]'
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
  let saidAt = 0
  await page.context().route((u) => u.origin !== new URL(base).origin, (r) => (external.push(r.request().url()), r.abort()))
  if (spec.init) await page.addInitScript({ path: spec.init })
  if (spec.mock) await (await import(pathToFileURL(resolve(spec.mock)).href)).mock(page.context())
  let last = null
  let quiet = false
  const vp = page.viewportSize()
  // the crop window (null without spec.crop)
  let cam = spec.crop ? { x: spec.crop.x ?? 0, y: spec.crop.y ?? 0, width: spec.crop.width, height: spec.crop.height } : null
  const home = cam && { ...cam }
  const clamp = (v, max) => Math.round(Math.max(0, Math.min(v, max)))
  /**
   * Pan the window just enough to show box b (plus MARGIN). On an axis where b is bigger than the window, pan just
   * enough to stay inside b: a control near a tall dialog's foot stays in view once the pointer has gone there.
   */
  const show = (b) => {
    const axis = (pos, size, at, span, max) => {
      const lo = pos - MARGIN
      const hi = pos + size + MARGIN - span
      return clamp(lo <= hi ? Math.min(Math.max(at, lo), hi) : Math.min(Math.max(at, hi), lo), max - span)
    }
    cam = { ...cam, x: axis(b.x, b.width, cam.x, cam.width, vp.width), y: axis(b.y, b.height, cam.y, cam.height, vp.height) }
  }
  /** Keep the open dialog or menu in view (as much of it as fits); with none, the focused control (keyboard walkthroughs). */
  const follow = async () => {
    if (pin) return
    const b = await page.evaluate(([sel, keys]) => {
      const a = keys ? document.activeElement : null
      const el = [...document.querySelectorAll(sel)].filter((e) => e.id !== 'wt-overlay' && e.getClientRects().length).at(-1) ?? (a && a !== document.body ? a : null)
      const r = el?.getBoundingClientRect()
      return r && { x: r.x, y: r.y, width: r.width, height: r.height, layer: el.matches(sel) }
    }, [LAYER, spec.pointer === false])
    // a closed dialog snaps the window back to where it started (no half-way pan over the page behind it)
    if (!b?.layer && hadLayer) cam = { ...home }
    hadLayer = !!b?.layer
    seenRect = b?.layer ? [b.x, b.y, b.width, b.height].map(Math.round).join() : ''
    if (b?.layer) layerMax = { width: Math.max(layerMax.width, b.width), height: Math.max(layerMax.height, b.height) }
    if (b) show(b)
  }
  let hadLayer = false
  let seenRect = ''
  let layerMax = { width: 0, height: 0 } // the biggest dialog or menu seen: the crop must be at least this + 2 * MARGIN
  let pin = false // a `show` step: the window stays where it put it until the next step that does something
  let skipped = 0 // ms spent in quiet steps: left out of the timeline
  const t0 = Date.now()
  const now = () => Date.now() - t0 - skipped
  /** The top dialog or menu's box as text ('' with none): a shot is redone when it changed while the shot was taken. */
  const layerRect = () =>
    page.evaluate((sel) => {
      const r = [...document.querySelectorAll(sel)].filter((e) => e.id !== 'wt-overlay' && e.getClientRects().length).at(-1)?.getBoundingClientRect()
      return r ? [r.x, r.y, r.width, r.height].map(Math.round).join() : ''
    }, LAYER)
  const frame = async () => {
    if (quiet) return
    // the first frame is the title card (the GIF's poster): the window at its start, before any pan (P3-023)
    if (cam) frames.length ? await follow() : (cam = { ...home })
    let buf = await page.screenshot({ clip: cam ?? spec.clip })
    // a dialog that opened or closed while the shot was taken: the window was placed for the other state, so shoot again
    for (let k = 0; cam && frames.length && k < 6 && (await layerRect()) !== seenRect; k++) {
      await page.waitForTimeout(50) // let an opening dialog settle
      await follow()
      buf = await page.screenshot({ clip: cam })
    }
    if (last && buf.equals(last) && frames.at(-1).say === said) return
    last = buf
    const file = join(dir, `f${String(frames.length).padStart(4, '0')}.png`)
    writeFileSync(file, buf)
    frames.push({ file, at: now(), say: said })
  }
  const hold = async (ms) => {
    for (let left = ms; left > 0; left -= TICK) {
      await page.waitForTimeout(Math.min(TICK, left))
      await frame()
    }
  }
  const top = () => page.evaluate(overlay)
  const set = (id, props) => page.evaluate(([i, p]) => Object.assign(document.getElementById(i).style, p), [id, props])
  const view = cam ?? { x: 0, y: 0, ...vp }
  let at = { x: view.x + view.width * 0.72, y: view.y + view.height * 0.9 } // a quiet spot to start from
  // `held`: the mouse button is down (a drag), so the real mouse moves along
  const glide = async (to, held = false, n = GLIDE) => {
    const from = at
    for (let k = 1; k <= n; k++) {
      const t = k / n
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      const x = from.x + (to.x - from.x) * e
      const y = from.y + (to.y - from.y) * e
      if (held) await page.mouse.move(x, y, { steps: 2 })
      await set('wt-cursor', { transform: `translate(${x}px, ${y}px)` })
      await frame()
    }
    at = to
  }
  const locate = ({ role, name, scope, exact, label }) => {
    const root = !scope ? page : /^[a-z]+$/.test(scope) ? page.getByRole(scope).last() : page.locator(scope).last() // a role or a CSS selector
    return (label ? root.getByLabel(label, { exact: !!exact }) : root.getByRole(role, { name, exact: !!exact })).first()
  }
  const reach = async (loc) => {
    await loc.scrollIntoViewIfNeeded({ timeout: 5000 })
    await top()
    const b = await loc.boundingBox()
    if (cam) show(b)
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
      if (step.say) {
        // the caption showing gets its time to be read before the next one
        if (frames.length) await hold((said ? SAY_MS : TITLE_MS) - (now() - saidAt))
        said++
        saidAt = now()
      }
      quiet = !!step.quiet
      if (!step.show && step.wait === undefined) pin = false
      const q0 = Date.now()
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
        if (step.type.burst) {
          await page.keyboard.insertText(text)
          await page.waitForTimeout(300)
          await frame()
        } else for (const [k, ch] of [...text].entries()) {
          await page.keyboard.type(ch)
          await page.waitForTimeout(40)
          if (k % 3 === 2 || k === text.length - 1) await frame() // every third key: the GIF stays small
        }
      } else if (step.key) {
        await page.keyboard.press(step.key)
        await page.waitForTimeout(80)
        await top()
        await frame()
      } else if (step.drag) {
        await reach(locate(step.drag.from))
        await page.mouse.move(at.x, at.y)
        await page.mouse.down()
        const b = await locate(step.drag.to).boundingBox()
        await glide({ x: b.x + Math.min(b.width / 2, 40), y: b.y + b.height / 2 }, true, GLIDE * 2)
        await page.waitForTimeout(200)
        await frame()
        await page.mouse.up()
        await page.waitForTimeout(200)
        await frame()
      } else if (step.remote) {
        await page.evaluate(([a, b]) => window.wtRemoteEdit(a, b), step.remote)
      } else if (step.show) {
        const loc = step.show.css ? page.locator(step.show.css).last() : locate(step.show)
        await top()
        if (cam) show(await loc.boundingBox())
        pin = true
        await frame()
      } else if (step.wait) {
        await hold(step.wait)
      } else if (!step.say) throw new Error('unknown step')
      if (step.say && step.wait === undefined) await hold(600) // the result of the step settles
      if (quiet) {
        quiet = false
        skipped += Date.now() - q0
      }
    } catch (e) {
      throw new Error(`step ${i + 1} ${JSON.stringify(step)}: ${String(e.message).split('\n')[0]}`)
    }
  }
  await hold(Math.max(1500, SAY_MS - (now() - saidAt))) // rest on the end state
  const hit = external.find((u) => STORAGE_API.test(u))
  if (hit) throw new Error(`the walkthrough reached a storage API (${hit}): stop before the request`)
  const w = cam?.width ?? spec.clip?.width ?? vp.width
  if (process.env.WT_MEASURE) console.log(`layer max ${layerMax.width}x${layerMax.height}`)
  return { frames, bands: await bands(page, [spec.title ?? '', ...spec.steps.flatMap((s) => s.say ?? [])], dir, w) }
}

/**
 * Draw each caption as a dark band the width of the page, in the page itself (its fonts, with glyph fallback
 * for ⌘ and ⋯): captions[0] is the title, captions[n] reads "n/N text". Returns the band PNGs, by caption index.
 */
async function bands(page, captions, dir, width) {
  const k = Math.max(1, width / OUT_W) // drawn at the frame's width, so it reads at 16 px once scaled to the GIF
  const files = []
  for (const [n, text] of captions.entries()) {
    const wide = await page.evaluate(
      ([step, t, w, k, h]) => {
        const band = Object.assign(document.createElement('div'), { id: 'wt-band' })
        Object.assign(band.style, { position: 'absolute', left: '0', top: '0', width: `${w}px`, height: `${h}px`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: `${12 * k}px`, padding: `0 ${16 * k}px`, background: '#141414', color: '#fff', font: `600 ${16 * k}px/1 system-ui, sans-serif`, whiteSpace: 'nowrap', overflow: 'hidden' })
        if (step) band.append(Object.assign(document.createElement('b'), { textContent: step, style: 'color:#ffd84d' }))
        // `code` in the mono code font (Q1: "lr" never reads "Ir"), the rest as plain text
        const line = document.createElement('span') // one flex item: the band's gap must not split the text
        for (const [i, part] of t.split('`').entries())
          line.append(i % 2 ? Object.assign(document.createElement('code'), { textContent: part, style: 'font: 500 0.95em var(--mono-code, var(--mono, monospace)); color: #fff' }) : part)
        band.append(line)
        document.getElementById('wt-overlay').append(band)
        return band.scrollWidth > band.clientWidth
      },
      [n ? `${n}/${captions.length - 1}` : '', text, width, k, BAND_H * k],
    )
    if (wide) throw new Error(`caption ${n} is too long for one line: "${text}"`)
    const file = join(dir, `band${n}.png`)
    await page.locator('#wt-band').screenshot({ path: file })
    await page.evaluate(() => document.getElementById('wt-band').remove())
    files.push(file)
  }
  return files
}
