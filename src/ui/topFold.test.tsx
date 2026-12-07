import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DOCK, FOLD_ORDER, foldedAt } from './topFold'
import { TopBar } from './TopBar'
import { tipText } from './tooltip/testkit'

test('tools fold into More one at a time as the window narrows, in a fixed order', () => {
  expect(foldedAt(1600)).toEqual([])
  expect(foldedAt(1280)).toEqual([])
  let prev = 0
  for (const t of FOLD_ORDER) {
    // each tool folds strictly later (narrower) than the one before it, and stays folded below that
    expect(foldedAt(t.at)).toContain(t.id)
    expect(foldedAt(t.at + 1)).not.toContain(t.id)
    expect(t.at).toBeLessThan(prev || Infinity)
    prev = t.at
  }
  expect(foldedAt(320)).toEqual(FOLD_ORDER.map((t) => t.id))
})

test('Terminal Yellow folds Undo / Redo from 899px, so its search keeps room beside the full-height nav', () => {
  expect(foldedAt(899, 'terminal-yellow')).toContain('history')
  expect(foldedAt(900, 'terminal-yellow')).not.toContain('history')
  expect(foldedAt(899)).not.toContain('history')
  expect(foldedAt(899, 'catalog-number')).not.toContain('history')
})

test('a docked panel folds the tools to the room it leaves, from 1280px (P2-018)', () => {
  expect(foldedAt(1680)).toEqual([])
  expect(foldedAt(1680, undefined, DOCK.appearance)).toEqual(foldedAt(1260)) // 1680 - 420
  expect(foldedAt(1440, undefined, DOCK.help)).toEqual(foldedAt(1000))
  expect(foldedAt(1280, 'terminal-yellow', DOCK.appearance)).toContain('history') // 860: as a 860px window
  expect(foldedAt(1100, undefined, DOCK.appearance)).toEqual(foldedAt(1100)) // below 1280 the panel covers the app
})

test('the link/group sheet reserves its width as the docked panels do, so the bar is never under it (tail item 8)', async () => {
  const fs = await import(/* @vite-ignore */ 'node:fs')
  const layout = fs.readFileSync('src/ui/theme/layout.css', 'utf8')
  const block = layout.slice(layout.indexOf('@media (min-width: 1280px)'))
  expect(block).toMatch(/body:has\(\.sheet\) \{ padding-right: 440px; \}/)
  expect(DOCK.sheet).toBe(440)
  expect(foldedAt(1440, undefined, DOCK.sheet)).toEqual(foldedAt(1000))
})

const props = {
  query: '', onQuery() {}, navOpen: false, onToggleNav() {}, onAddGroup() {}, yamlOpen: false, onToggleYaml() {},
  onSources() {}, onAppearance() {}, onStatus() {}, menu: { onImport() {}, onExport() {}, onDuplicates() {}, onTrash() {} },
}

function narrow(px: number) {
  window.matchMedia = ((q: string) => {
    const max = /max-width:\s*(\d+)px/.exec(q)
    return { matches: !!max && px <= +max[1], media: q, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList
  }) as typeof window.matchMedia
}
afterEach(() => void delete (window as { matchMedia?: unknown }).matchMedia)

const items = () => [...screen.getByRole('menu', { name: 'More' }).querySelectorAll('[role^=menuitem]')]

test('wide: every tool is in the bar and there is no More menu', () => {
  narrow(1600)
  render(<TopBar {...props} />)
  expect(screen.getByRole('radiogroup', { name: 'Density' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'YAML' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
})

test('narrow: folded tools leave the bar and stay reachable in More', async () => {
  narrow(320)
  render(<TopBar {...props} />)
  expect(screen.queryByRole('radiogroup', { name: 'Density' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'YAML' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  // what keeps priority stays in the bar
  expect(screen.getByRole('button', { name: 'Add link' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Library' })).toBeInTheDocument()
  const more = screen.getByRole('button', { name: 'More' })
  expect(tipText(more)).toBeTruthy()
  await userEvent.click(more)
  const names = items().map((i) => i.querySelector('.mb-t > span')?.textContent)
  expect(names).toEqual(['Undo', 'Redo', 'Compact density', 'Comfortable density', 'Spacious density', 'YAML editor', 'Appearance…', 'Sources…', 'Get started'])
})

test('the demo chip says "Get started" on a 390px phone, and folds whole into More only below that (P2-017)', async () => {
  narrow(390)
  const { unmount } = render(<TopBar {...props} />)
  const chip = screen.getByRole('button', { name: /^Get started/ })
  expect(chip).toHaveTextContent('Get started')
  expect(chip.textContent).not.toMatch(/Start$/)
  expect(chip.querySelector('.sync-short')).toBeNull()
  unmount()
  narrow(360)
  render(<TopBar {...props} />)
  expect(screen.queryByRole('button', { name: /^Get started/ })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  expect(screen.getByRole('menuitem', { name: /Get started/ })).toBeInTheDocument()
})

test('density in More is a radio group, and the keyboard reaches every folded tool', async () => {
  narrow(700)
  const user = userEvent.setup()
  render(<TopBar {...props} />)
  await user.click(screen.getByRole('button', { name: 'More' }))
  const group = screen.getByRole('group', { name: 'Density' })
  expect(within(group).getAllByRole('menuitemradio')).toHaveLength(3)
  const seen: string[] = []
  for (let i = 0; i < items().length; i++) {
    seen.push(document.activeElement?.textContent ?? '')
    await user.keyboard('{ArrowDown}')
  }
  expect(seen).toEqual(items().map((i) => i.textContent))
})

test('mid width: only the first folds go to More, the rest stay in the bar', async () => {
  narrow(1200)
  render(<TopBar {...props} />)
  expect(screen.queryByRole('radiogroup', { name: 'Density' })).toBeNull()
  expect(screen.getByRole('button', { name: 'YAML' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  expect(items()).toHaveLength(3)
})

test('More runs the tool it holds', async () => {
  narrow(320)
  const onToggleYaml = vi.fn()
  render(<TopBar {...props} onToggleYaml={onToggleYaml} />)
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  await act(async () => void (await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'YAML editor' }))))
  expect(onToggleYaml).toHaveBeenCalled()
})
