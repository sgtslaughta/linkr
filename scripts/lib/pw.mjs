// Shared by the screenshot and walkthrough scripts: playwright-core and a headless Chromium found on this machine.
// Neither is a repo dependency. Override with PLAYWRIGHT_CORE (the package dir) and CHROMIUM_PATH (the binary).
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const CORE = process.env.PLAYWRIGHT_CORE ?? '/home/user/code/selkies/tests/node_modules/playwright-core'
const CHROME = process.env.CHROMIUM_PATH ?? join(homedir(), '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell')

export async function launch() {
  if (!existsSync(join(CORE, 'index.mjs'))) throw new Error(`playwright-core not found at ${CORE}: set PLAYWRIGHT_CORE to its package directory`)
  if (!existsSync(CHROME)) throw new Error(`Chromium not found at ${CHROME}: set CHROMIUM_PATH to a headless chrome binary`)
  const { chromium } = await import(pathToFileURL(join(CORE, 'index.mjs')).href)
  return chromium.launch({ executablePath: CHROME })
}

export const SIZES = { desktop: '1440x900', mobile: '390x844' }
export const parseSize = (s) => {
  const [width, height] = s.split('x').map(Number)
  if (!(width > 0 && height > 0)) throw new Error(`bad viewport "${s}", expected WxH`)
  return { width, height }
}

/** A context for stable frames: no service worker, no animation. `extra`: more context options;
 *  `motion: true` allows motion (reducedMotion 'no-preference'), for checks that must see transitions run. */
export const stableContext = (browser, size, { motion = false, ...extra } = {}) =>
  browser.newContext({ viewport: parseSize(size), reducedMotion: motion ? 'no-preference' : 'reduce', serviceWorkers: 'block', ...extra })

/** Wait for the surface setup (src/dev/run.ts) to finish; returns '' when ok, else the failure text. */
export async function surfaceState(page, timeout = 25000) {
  const h = await page.waitForFunction(() => document.body.dataset.surfaceReady, null, { timeout })
  const v = await h.jsonValue()
  return v === 'ok' ? '' : v
}
