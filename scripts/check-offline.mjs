// Airgap guard: fails if runtime source names an external host (CDNs, web fonts, icon services).
// The only exception is the opt-in iconService branch in src/icons/resolve.ts, marked `offline-ok`.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const HOSTS = /fonts\.googleapis|gstatic|unpkg|jsdelivr|cdnjs|\bcdn\.|icons\.duckduckgo|google\.com\/s2/i
const ALLOW_FILE = join('src', 'icons', 'resolve.ts')
const RUNTIME = /\.(ts|tsx|js|mjs|css|html|json)$/
const TEST = /\.test\.|test-setup|fixtures/

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* files(p)
    else if (RUNTIME.test(p) && !TEST.test(p)) yield p
  }
}

const bad = []
for (const f of [...files('src'), 'index.html', 'vite.config.ts']) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (HOSTS.test(line) && !(f === ALLOW_FILE && line.includes('offline-ok'))) bad.push(`${f}:${i + 1}: ${line.trim()}`)
  })
}
if (bad.length) {
  console.error('External hosts in runtime code (Linkr must work airgapped):\n' + bad.join('\n'))
  process.exit(1)
}
console.log('check:offline: no external hosts')
