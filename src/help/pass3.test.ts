// @vitest-environment node
// Polish pass 3, batch D: help copy and CSS (docs/polish/pass-3.md).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { HELP_TOPICS } from './topics'
import { SCHEMA_FIELDS } from './schema'

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const css = readFileSync('src/ui/theme/help.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

it('P3-021 (T10): the back link is "All topics" everywhere', () => {
  const old = ['All', 'help'].join(' ')
  const hits = walk('src').filter((f) => readFileSync(f, 'utf8').includes(old))
  expect(hits).toEqual([])
})

it('P3-022: buttons in a help figure and its lightbox use the same size as every .btn', () => {
  expect(css).toMatch(/\.help-fig \.btn,\s*\.help-lightbox \.btn\s*\{\s*font-size:\s*var\(--font-size\)/)
  expect(readFileSync('src/ui/theme/tokens.css', 'utf8')).toMatch(/--font-size:\s*13px/)
})

it('P3-024: the bookmarklet topic names the real page, Capture and go-links', () => {
  const body = HELP_TOPICS.find((t) => t.id === 'bookmarklet')!.body
  expect(body).toContain('Open Capture and go-links (Library menu)')
  expect(body).not.toContain('bookmarklet setup in Linkr')
})

it('P3-081: schema help names the Appearance panel section for `slots`', () => {
  expect(SCHEMA_FIELDS.find((f) => f.path === 'settings.theme.slots')!.desc).toMatch(/^Theme details \(`slots`\)/)
})

it('P3-075: the Keyboard shortcuts body shows a scroll shadow from tokens (local cover over scroll shade)', () => {
  const rule = /\.kh \.modal-b\s*\{([^}]*)\}/.exec(readFileSync('src/ui/theme/keys.css', 'utf8'))![1]
  expect(rule).toMatch(/\blocal\b/)
  expect(rule).toMatch(/\bscroll\b/)
  expect(rule).not.toMatch(/#[0-9a-f]{3,6}|rgba?\(/i)
})

it('P3-076: the docked help footer wraps whole buttons, never a label inside one', () => {
  expect(css).toMatch(/\.help-panel \.modal-f\s*\{[^}]*flex-wrap:\s*wrap/)
  expect(css).toMatch(/\.help-panel \.modal-f \.btn\s*\{[^}]*white-space:\s*nowrap/)
})
