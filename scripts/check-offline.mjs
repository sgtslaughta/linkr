// Airgap guard. Linkr must run on a network with no CDNs, web fonts or icon services.
//   node scripts/check-offline.mjs [root]         source: no external host names in runtime code
//   node scripts/check-offline.mjs [root] --dist  build output: nothing loads a resource from another origin
// Source mode only exempts *.test.ts(x) files, and lines marked `offline-ok` inside src/icons/resolve.ts
// (the opt-in iconService branch).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const HOSTS =
  /esm\.sh|skypack|jspm\.(io|dev)|bunny\.net|githubusercontent|cdnjs|unpkg|jsdelivr|gstatic|googleapis|duckduckgo\.com|google\.com\/s2|\/\/cdn\.|\bcdn\.[a-z]/i
const ALLOW_FILE = ['src', 'icons', 'resolve.ts'].join(sep)
const TEST = /\.test\.tsx?$/
const EXT = '(?:https?:)?//'
/** Resource-loading contexts that point at another origin, as they appear in built JS, CSS and HTML. */
const LOADS = [
  new RegExp(`@import\\s+(?:url\\(\\s*)?["']?${EXT}`, 'i'),
  new RegExp(`url\\(\\s*["']?${EXT}`, 'i'),
  new RegExp(`<(?:script|link|img|iframe|source|video|audio)\\b[^>]*?\\b(?:src|href|srcset)\\s*=\\s*\\\\?["']?${EXT}`, 'i'),
  new RegExp(`\\bimport\\(\\s*["'\`]${EXT}`, 'i'),
  new RegExp(`importScripts\\(\\s*["'\`]${EXT}`, 'i'),
  new RegExp(`\\b(?:fetch|sendBeacon|Worker|SharedWorker|EventSource|WebSocket)\\(\\s*["'\`](?:https?:|wss?:)?//`, 'i'),
  new RegExp(`\\.(?:src|href)\\s*=\\s*["'\`]${EXT}`, 'i'),
]

const args = process.argv.slice(2)
const dist = args.includes('--dist')
const root = args.find((a) => !a.startsWith('--')) ?? '.'

/** @param {string} dir @param {RegExp} ext @returns {Generator<string>} */
function* walk(dir, ext) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* walk(p, ext)
    else if (ext.test(p)) yield p
  }
}

const bad = []
if (dist) {
  for (const f of walk(join(root, 'dist'), /\.(js|mjs|css|html)$/)) {
    const text = readFileSync(f, 'utf8')
    for (const re of LOADS) {
      const m = re.exec(text)
      if (m) bad.push(`${relative(root, f)}: ${text.slice(m.index, m.index + 80)}`)
    }
  }
} else {
  // public: every text file (images are binary: help screenshots, icons)
  const files = [...walk(join(root, 'src'), /\.(ts|tsx|js|mjs|css|html|json)$/), ...walk(join(root, 'public'), /\.(?!(png|gif|jpe?g|webp|ico)$)[^./\\]+$/i)]
  for (const extra of ['index.html', 'vite.config.ts']) if (existsSync(join(root, extra))) files.push(join(root, extra))
  for (const f of files) {
    const rel = relative(root, f)
    if (TEST.test(rel)) continue
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (HOSTS.test(line) && !(rel === ALLOW_FILE && line.includes('offline-ok'))) bad.push(`${rel}:${i + 1}: ${line.trim()}`)
    })
  }
}
if (bad.length) {
  console.error(`External ${dist ? 'resource loads in the build' : 'hosts in runtime code'} (Linkr must work airgapped):\n${bad.join('\n')}`)
  process.exit(1)
}
console.log(`check:offline${dist ? ' --dist' : ''}: no external hosts`)
