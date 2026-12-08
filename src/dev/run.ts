import { loadLogoIndex, loadSet, wantedSets } from '../icons/sets'
import { tick } from './dom'
import { SURFACES } from './surfaces'
import type { Surface } from './types'

/** The obvious failure: a red banner (theme tokens only), so a broken setup never looks like a real screen. */
function banner(message: string): void {
  const el = document.createElement('div')
  el.setAttribute('role', 'alert')
  el.style.cssText = 'position:fixed;inset:0 0 auto 0;z-index:2147483647;padding:12px 16px;background:var(--bad);color:var(--bg);font:600 14px var(--sans)'
  el.textContent = `Surface setup failed: ${message}`
  document.body.append(el)
}

/** Late icons land before the shot (P3-049): the host -> logo index, then every set a drawn glyph asked for. */
async function iconsLanded(): Promise<void> {
  await loadLogoIndex()
  await tick(50) // a render: auto icons now draw logos, whose glyphs ask for their set
  await Promise.all(wantedSets().map(loadSet))
}

/**
 * ?demo=1&surface=<id>: drive the demo into one screen, then flag it for the screenshot tool with
 * body[data-surface-ready] = "ok", or "failed:<message>". Only reached with ?demo=1 (App), never on a real library.
 */
export async function runSurface(id: string, table: Record<string, Surface> = SURFACES): Promise<void> {
  const body = document.body
  delete body.dataset.surfaceReady
  try {
    const s = table[id]
    if (!s) throw new Error(`unknown surface "${id}"`)
    await s.setup()
    await iconsLanded()
    await document.fonts?.ready
    await tick(80)
    body.dataset.surfaceReady = 'ok'
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    banner(message)
    body.dataset.surfaceReady = `failed:${message}`
  }
}
