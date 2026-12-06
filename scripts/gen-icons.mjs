// Dev-only: rasterise public/favicon.svg into the PNG fallbacks. Not part of `npm run check`.
//   node scripts/gen-icons.mjs
// Needs playwright-core (not a dependency; set PLAYWRIGHT_CORE to its dir) and a chromium headless shell
// (set CHROME to override the default path).
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const exe = process.env.CHROME ?? join(homedir(), '.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell')
const svg = readFileSync('public/favicon.svg', 'utf8')
const jobs = [
  ['favicon-light', 32, 'light', 'transparent'],
  ['favicon-dark', 32, 'dark', 'transparent'],
  // Opaque and full-bleed: iOS rounds the corners itself and paints transparency black.
  ['apple-touch-icon', 180, 'light', '#111111'],
]

const browser = await chromium.launch({ executablePath: exe })
for (const [name, px, scheme, bg] of jobs) {
  const page = await browser.newPage({ viewport: { width: px, height: px }, colorScheme: scheme })
  await page.setContent(`<style>html,body{margin:0;background:${bg}}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`)
  await page.screenshot({ path: `public/${name}.png`, omitBackground: bg === 'transparent' })
  await page.close()
}
await browser.close()
