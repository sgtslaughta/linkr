import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FOLD_ORDER, foldedAt } from './topFold'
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

test('side panels and the sheet overlay the app: nothing reserves their width, so the bar never reflows under them', async () => {
  const fs = await import(/* @vite-ignore */ 'node:fs')
  for (const f of ['layout.css', 'appearance.css', 'forms.css']) {
    const css = fs.readFileSync(`src/ui/theme/${f}`, 'utf8')
    expect(css, f).not.toMatch(/body:has\([^)]*(theme-panel|help-panel|sheet)[^{]*\{[^}]*padding-right/)
  }
  expect(foldedAt(1600)).toEqual([])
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
  expect(names).toEqual(['Undo', 'Redo', 'Import bookmarks…', 'Save to Linkr bookmarklet…', 'Compact density', 'Comfortable density', 'Spacious density', 'YAML editor', 'Appearance…', 'Sources…', 'Get started'])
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

test('narrow: the ▾ beside Add folds away and its import and bookmarklet items sit in More after Undo / Redo', async () => {
  narrow(470)
  render(<TopBar {...props} />)
  expect(screen.queryByRole('button', { name: 'More ways to add' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  expect(items().slice(0, 2).map((i) => i.textContent)).toEqual(['Import bookmarks…', 'Save to Linkr bookmarklet…'])
})
