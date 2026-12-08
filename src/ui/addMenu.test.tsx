import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { TopBar } from './TopBar'
import { SAMPLE } from '../sample'
import { BLOCKED, useLibrary } from '../store/library'
import { LOCKED, READ_ONLY } from './readOnly'

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

const mk = () => ({ onAddLink: vi.fn(), onAddGroup: vi.fn(), onImport: vi.fn() })
const bar = (f: ReturnType<typeof mk>) => (
  <TopBar
    query="" onQuery={() => {}} navOpen={false} onToggleNav={() => {}} onAddLink={f.onAddLink} onAddGroup={f.onAddGroup}
    yamlOpen={false} onToggleYaml={() => {}} onSources={() => {}} onAppearance={() => {}} onStatus={() => {}}
    menu={{ onImport: f.onImport, onExport() {}, onDuplicates() {}, onTrash() {} }}
  />
)

test('the ▾ beside Add opens add link, add group and import; the main part still adds a link', async () => {
  const f = mk()
  render(bar(f))
  await userEvent.click(screen.getByRole('button', { name: 'Add link' }))
  expect(f.onAddLink).toHaveBeenCalledTimes(1)
  const more = screen.getByRole('button', { name: 'More ways to add' })
  expect(more.closest('[data-tour="add"]')).not.toBeNull()
  await userEvent.click(more)
  const names = screen.getAllByRole('menuitem').map((i) => i.textContent)
  expect(names).toEqual(['Add link…', 'Add group…', 'Import bookmarks…', 'Save to Linkr bookmarklet…'])
  await userEvent.click(screen.getByRole('menuitem', { name: /Import bookmarks/ }))
  expect(f.onImport).toHaveBeenCalledTimes(1)
})

test('a read-only library disables Import with the shared reason', async () => {
  act(() => useLibrary.setState({ readOnly: true }))
  const f = mk()
  render(bar(f))
  await userEvent.click(screen.getByRole('button', { name: 'More ways to add' }))
  const imp = screen.getByRole('menuitem', { name: /Import bookmarks/ })
  expect(imp).toHaveAttribute('aria-disabled', 'true')
  expect(imp).toHaveAccessibleDescription(READ_ONLY)
  await userEvent.click(imp)
  expect(f.onImport).not.toHaveBeenCalled()
})

test('a locked library shows the locked wording on Import', async () => {
  act(() => {
    useLibrary.getState().setStatus('locked')
    useLibrary.setState({ readOnly: true })
  })
  render(bar(mk()))
  await userEvent.click(screen.getByRole('button', { name: 'More ways to add' }))
  expect(screen.getByRole('menuitem', { name: /Import bookmarks/ })).toHaveAccessibleDescription(LOCKED)
})

test('while the library is still opening, Add link and Add group say so', async () => {
  act(() => useLibrary.setState({ loading: true }))
  render(bar(mk()))
  await userEvent.click(screen.getByRole('button', { name: 'More ways to add' }))
  for (const n of [/^Add link/, /^Add group/]) {
    const i = screen.getByRole('menuitem', { name: n })
    expect(i).toHaveAttribute('aria-disabled', 'true')
    expect(i).toHaveAccessibleDescription(BLOCKED)
  }
})
