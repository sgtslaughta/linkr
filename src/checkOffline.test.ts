// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve('scripts/check-offline.mjs')
let root = ''

/** Runs the scanner on a temp tree holding `files`; returns its exit status. */
function scan(files: Record<string, string>, ...flags: string[]): number | null {
  root = mkdtempSync(join(tmpdir(), 'linkr-offline-'))
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true })
    writeFileSync(join(root, p), text)
  }
  return spawnSync(process.execPath, [SCRIPT, root, ...flags], { encoding: 'utf8' }).status
}

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('check:offline (source)', () => {
  it('passes clean code and hosts inside *.test.ts(x)', () => {
    expect(scan({ 'src/a.ts': 'export const a = "/favicon.ico"\n', 'src/a.test.tsx': 'fetch("https://unpkg.com/x")\n' })).toBe(0)
  })
  it.each([
    ['a template-string CDN host', 'src/a.ts', 'const u = `https://${v}.jsdelivr.net/x`'],
    ['a protocol-relative cdn.', 'src/a.ts', 'const u = "//cdn.example.org/x.js"'],
    ['a CSS web-font import', 'src/a.css', '@import url(https://fonts.googleapis.com/css2?family=X);'],
    ['esm.sh', 'src/a.ts', 'import("https://esm.sh/react")'],
    ['fonts.bunny.net', 'index.html', '<link href="https://fonts.bunny.net/css">'],
    ['raw.githubusercontent.com', 'src/a.ts', 'fetch("https://raw.githubusercontent.com/x")'],
    ['a host in a non-test fixtures file', 'src/import/fixtures.ts', 'const x = "https://cdnjs.cloudflare.com/x"'],
    ['the offline-ok marker outside resolve.ts', 'src/a.ts', 'const u = "https://icons.duckduckgo.com/x" // offline-ok'],
  ])('fails on %s', (_, path, text) => {
    expect(scan({ [path]: text })).toBe(1)
  })
  it('allows the marked opt-in iconService line in src/icons/resolve.ts only', () => {
    const line = 'return `https://icons.duckduckgo.com/ip3/${h}.ico` // offline-ok: opt-in iconService'
    expect(scan({ 'src/icons/resolve.ts': line })).toBe(0)
    expect(scan({ 'src/icons/resolve.ts': line.replace(' // offline-ok: opt-in iconService', '') })).toBe(1)
  })
})

describe('check:offline --dist', () => {
  it('passes local and inline resources, and host names that load nothing', () => {
    const css = '@font-face{src:url(./a.woff2)}.x{background:url("data:image/png;base64,AA")}'
    const js = 'const meta={source:"https://www.jsdelivr.com/"};import("./chunk.js")'
    expect(scan({ 'dist/a.css': css, 'dist/a.js': js, 'dist/index.html': '<script src="./a.js"></script>' }, '--dist')).toBe(0)
  })
  it.each([
    ['an external script tag', 'dist/index.html', '<script type="module" src="https://x.test/a.js"></script>'],
    ['a protocol-relative stylesheet', 'dist/index.html', '<link rel=stylesheet href=//cdn.x.test/a.css>'],
    ['a CSS @import', 'dist/a.css', '@import url(//fonts.x.test/a.css);'],
    ['a CSS url() to another origin', 'dist/a.css', '.a{background:url(https://x.test/a.png)}'],
    ['a dynamic import from a URL', 'dist/a.js', 'await import("https://esm.sh/x")'],
    ['an img tag built in JS', 'dist/a.js', 'el.innerHTML="<img src=\\"https://x.test/a.png\\">"'],
    ['a fetch to another origin', 'dist/a.js', 'fetch("https://x.test/api")'],
    ['a sendBeacon', 'dist/a.js', 'navigator.sendBeacon(`https://x.test/b`,d)'],
    ['a Worker from a URL', 'dist/a.js', 'new Worker("//x.test/w.js")'],
    ['a WebSocket', 'dist/a.js', 'new WebSocket("wss://x.test/s")'],
    ['a .src assignment', 'dist/a.js', 'e.src=`//cdn.x.test/a.js`'],
    ['a .href assignment', 'dist/a.js', 'l.href="https://x.test/a.css"'],
  ])('fails on %s', (_, path, text) => {
    expect(scan({ [path]: text }, '--dist')).toBe(1)
  })
})
