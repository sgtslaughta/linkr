import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { buildCommands } from './commands'

const PALETTE = 'Search links, groups and commands'

const openSpy = vi.fn()

beforeEach(() => {
  openSpy.mockReset()
  vi.stubGlobal('open', openSpy)
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})
afterEach(() => vi.unstubAllGlobals())

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const dialog = () => screen.getByRole('dialog', { name: 'Command palette' })
const options = () => within(dialog()).getAllByRole('option')

async function openPalette(q = '') {
  const user = userEvent.setup()
  render(<Shell />)
  await user.keyboard('{Control>}k{/Control}')
  if (q) await user.keyboard(q)
  return user
}

test('Ctrl+K opens the palette with the combobox focused', async () => {
  await openPalette()
  const box = screen.getByRole('combobox', { name: PALETTE })
  expect(box).toHaveFocus()
  expect(box).toHaveAttribute('aria-expanded', 'true')
  expect(box).toHaveAttribute('placeholder', 'Search links, groups and commands')
})

test('empty query lists the commands with their shortcuts', async () => {
  await openPalette()
  expect(within(dialog()).getByRole('option', { name: /^Help/ })).toHaveTextContent('?')
  expect(within(dialog()).getByRole('option', { name: /^Save now/ })).toHaveTextContent('Ctrl+S')
  expect(within(dialog()).getByRole('option', { name: /^Undo/ })).toHaveTextContent('Ctrl+Z')
})

test('the exact-shortname link comes first and Enter opens it', async () => {
  const user = await openPalette('rs')
  expect(options()[0]).toHaveTextContent('Rust std docs')
  expect(options()[0]).toHaveTextContent(/rs$/) // as typed, not upper-cased by the theme
  await user.keyboard('{Enter}')
  expect(openSpy).toHaveBeenCalledWith('https://doc.rust-lang.org/std/', '_blank', 'noopener,noreferrer')
  expect(screen.queryByRole('combobox', { name: PALETTE })).toBeNull()
})

test('a command runs on Enter', async () => {
  const user = await openPalette('trash')
  expect(within(dialog()).getByRole('option', { name: /Open Trash/ })).toBeInTheDocument()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('heading', { level: 1, name: 'Trash' })).toBeInTheDocument()
})

test('a group runs on Enter', async () => {
  const user = await openPalette('Dev')
  const groups = within(dialog()).getByRole('group', { name: 'Groups' })
  expect(within(groups).getByRole('option', { name: /^Dev$/ })).toBeInTheDocument()
  await user.keyboard('{Enter}')
  expect(within(nav()).getByRole('treeitem', { name: /^Dev\b/ })).toHaveAttribute('aria-current', 'true')
})

test('no match explains what search covers', async () => {
  await openPalette('zzzzqq')
  expect(within(dialog()).getByRole('heading', { name: 'Nothing matches “zzzzqq”' })).toBeInTheDocument()
  expect(within(dialog()).getByText(/Search covers titles, descriptions, notes, shortnames, tags and URLs/)).toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: PALETTE })).toHaveAttribute('aria-expanded', 'false')
})

test('113: a go-link miss offers to add a link with that shortname, or to search the links', async () => {
  const user = await openPalette('zzzz')
  await user.click(within(dialog()).getByRole('button', { name: 'Add a link with shortname “zzzz”' }))
  const form = await screen.findByRole('dialog', { name: 'Save link' })
  expect(within(form).getByRole('textbox', { name: /Short ?name/i })).toHaveValue('zzzz')
})

test('113 (review): a long query is shortened in the action labels, which stay within 60 characters', async () => {
  const q = 'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq'
  await openPalette(q)
  const btns = within(dialog()).getAllByRole('button').filter((b) => /^(Add a link|Search links)/.test(b.textContent ?? ''))
  expect(btns.length).toBeGreaterThan(0)
  for (const b of btns) {
    expect(b.textContent!.length).toBeLessThanOrEqual(60)
    expect(b.textContent).toMatch(/…”$/)
  }
})

test('113: Search links for the text runs it as a search', async () => {
  const user = await openPalette('zzzz')
  await user.click(within(dialog()).getByRole('button', { name: 'Search links for “zzzz”' }))
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('zzzz')
})

test('077: commands show what they do; the typed text is marked in results', async () => {
  await openPalette('trash')
  const opt = options().find((o) => o.textContent?.startsWith('Open Trash'))!
  expect(opt.querySelector('.pal-d')).toHaveTextContent(/\w/)
  expect(opt.querySelector('mark')).toHaveTextContent(/^trash$/i)
})

test('Escape closes and returns focus to the opener', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const search = screen.getByRole('searchbox', { name: 'Search' })
  search.focus()
  await user.keyboard('{Control>}k{/Control}')
  expect(screen.getByRole('combobox', { name: PALETTE })).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('combobox', { name: PALETTE })).toBeNull()
  expect(search).toHaveFocus()
})

test('archived links are not offered', async () => {
  await openPalette('Old Rust')
  expect(within(dialog()).queryByRole('option', { name: /Old Rust book/ })).toBeNull()
})

test('arrows move the active option and wrap', async () => {
  const user = await openPalette()
  const box = screen.getByRole('combobox', { name: PALETTE })
  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
  expect(box.getAttribute('aria-activedescendant')).toBe(options()[1].id)
  expect(options()[1]).toHaveAttribute('aria-selected', 'true')
  await user.keyboard('{ArrowUp}{ArrowUp}')
  expect(box.getAttribute('aria-activedescendant')).toBe(options().at(-1)!.id)
  await user.keyboard('{End}')
  expect(box.getAttribute('aria-activedescendant')).toBe(options().at(-1)!.id)
  await user.keyboard('{Home}')
  expect(box.getAttribute('aria-activedescendant')).toBe(options()[0].id)
})

test('Enter during IME composition does nothing', async () => {
  await openPalette('rs')
  fireEvent.keyDown(screen.getByRole('combobox', { name: PALETTE }), { key: 'Enter', isComposing: true })
  expect(openSpy).not.toHaveBeenCalled()
  expect(screen.getByRole('combobox', { name: PALETTE })).toBeInTheDocument()
})

test('the result count is announced', async () => {
  await openPalette('rs')
  const live = within(dialog()).getAllByRole('status').filter((el) => /results?$/.test(el.textContent ?? ''))
  expect(live).toHaveLength(1)
})

const noop = () => {}
const ALL = { newLink: noop, newGroup: noop, importFile: noop, exportFile: noop, duplicates: noop, trash: noop, toggleYaml: noop, help: noop, shortcuts: noop, setup: noop, undo: noop, redo: noop }

test('read-only disables editing commands with a reason', () => {
  const cmds = buildCommands(ALL, { readOnly: 'Read-only library: editing is off.' })
  const add = cmds.find((c) => c.label === 'Add link')!
  expect(add.disabled).toBe(true)
  expect(add.title).toMatch(/read-only/i)
  expect(cmds.find((c) => c.label === 'Open Trash')!.disabled).toBeFalsy()
})

test('an unwired command is absent', () => {
  const labels = buildCommands({ ...ALL, help: undefined, shortcuts: undefined, setup: undefined }).map((c) => c.label)
  expect(labels).not.toContain('Keyboard shortcuts')
  expect(labels).not.toContain('Help')
  expect(labels).not.toContain('Capture and go-links')
  expect(labels).toContain('Import bookmarks…')
})

test('Add link works with no groups, as the top-bar + Link (its form picks a group or makes Inbox)', () => {
  const add = buildCommands(ALL).find((c) => c.label === 'Add link')!
  expect(add.disabled).toBe(false)
  expect(add.title).toBe('Add a link to the open group')
  // with no groups it says where the link will go (review p2T minor 2)
  const none = buildCommands(ALL, { noGroups: true }).find((c) => c.label === 'Add link')!
  expect(none).toMatchObject({ disabled: false, title: 'Add a link; with no groups yet, it goes in a new Inbox group' })
})

test('Ctrl+K inside the palette is swallowed and closes it', async () => {
  await openPalette()
  const notPrevented = fireEvent.keyDown(screen.getByRole('combobox', { name: PALETTE }), { key: 'k', ctrlKey: true })
  expect(notPrevented).toBe(false)
  expect(screen.queryByRole('combobox', { name: PALETTE })).toBeNull()
})

test('the import command opens the import dialog', async () => {
  const user = await openPalette('import')
  await user.keyboard('{Enter}')
  expect(screen.getByRole('dialog', { name: /Import/ })).toBeInTheDocument()
})
