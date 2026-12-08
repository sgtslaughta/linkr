// Compact cards are a 2-line row (tiles.css "Compact"): the icon (the card header, where the selection checkbox
// takes its place) in column 1 spanning both lines; line 1 the title; line 2 the domain, then the tag dots and the
// actions at the right. jsdom cascades the real rules: each part's own place must outrank the shared column rule.
import { expect, test } from 'vitest'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()

test('compact: icon left over both lines; title on line 1; domain, then dots and actions, on line 2', () => {
  const css = fs.readFileSync(`${cwd}/src/ui/theme/tiles.css`, 'utf8')
  // only the plain one-line compact card rules (in file order)
  const rules = css.split('\n').filter((l) => l.startsWith(".tiles[data-density='compact'] .tile")).join('\n')
  const style = document.createElement('style')
  style.textContent = rules
  document.head.append(style)
  const tiles = document.createElement('div')
  tiles.className = 'tiles'
  tiles.dataset.density = 'compact'
  const tile = tiles.appendChild(document.createElement('div'))
  tile.className = 'tile'
  const cell = tile.appendChild(document.createElement('div'))
  cell.className = 'row-cell'
  for (const [tag, cls] of [['div', 'tile-h'], ['a', 'tile-t'], ['small', 'tile-dom'], ['div', 'tile-f']]) cell.appendChild(document.createElement(tag)).className = cls
  cell.querySelector('.tile-f')!.appendChild(document.createElement('span')).className = 'tile-acts'
  document.body.append(tiles)
  const at = (sel: string) => {
    const cs = getComputedStyle(document.querySelector(sel)!)
    return `${cs.gridColumn} @ ${cs.gridRow}`
  }
  expect(at('.tile-h')).toBe('1 @ 1 / 3')
  expect(at('.tile-t')).toBe('2 / -1 @ 1')
  expect(at('.tile-dom')).toBe('2 @ 2')
  expect(at('.tile-f')).toBe('3 @ 2')
  // the actions overlay the end of line 2 (on the card's own ground), so the domain keeps its width under them
  const acts = getComputedStyle(document.querySelector('.tile-acts')!)
  expect([getComputedStyle(document.querySelector('.tile-f')!).position, acts.position, acts.right, acts.top, acts.bottom]).toEqual(['relative', 'absolute', '0px', '0px', '0px'])
  // an opaque ground (card grounds can be see-through): --surface, with the hover or selection tint over it
  expect(rules).toMatch(/\.tile-acts \{ background: var\(--surface\); \}/)
  expect(rules).toMatch(/\.tile\[aria-selected='true'\] \.tile-acts \{ background: linear-gradient\(var\(--sel\), var\(--sel\)\) var\(--surface\); \}/)
  expect(getComputedStyle(document.querySelector('.tile-dom')!).minWidth).toBe('4ch')
  style.remove()
  tiles.remove()
})
