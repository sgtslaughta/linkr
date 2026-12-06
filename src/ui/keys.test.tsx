import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { browserReserved } from '../keys/keymap'

const sync = vi.hoisted(() => ({ needs: false, grant: vi.fn(), save: vi.fn() }))
vi.mock('../storage/sync', async (orig) => ({
  ...(await orig<typeof import('../storage/sync')>()),
  needsFileAccess: () => sync.needs,
  grantFileAccess: sync.grant,
  saveNow: sync.save,
}))

beforeEach(() => {
  vi.clearAllMocks()
  sync.needs = false
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const list = () => screen.getByRole('listbox')
const shortcuts = () => useLibrary.getState().collection.settings.shortcuts
const selected = () => useLibrary.getState().selection.linkId
const firstId = () => within(list()).getAllByRole('option')[0].id.replace('row-', '')

async function openDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('button', { name: /^Dev\b/ }))
  return user
}

async function openHelp(user: ReturnType<typeof userEvent.setup>) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('?')
  return screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
}

const row = (dlg: HTMLElement, label: string) => within(dlg).getByRole('row', { name: new RegExp(`^${label}`) })

test('? opens the shortcut list with the current combos', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  expect(row(dlg, 'Command palette')).toHaveTextContent('Ctrl+K')
  expect(row(dlg, 'Save now')).toHaveTextContent('Ctrl+S')
  expect(dlg).toHaveTextContent('Shortcuts sync with your library file.')
})

test('j selects, e edits, Delete trashes', async () => {
  const user = await openDev()
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j')
  const id = selected()
  expect(id).toBeTruthy()
  await user.keyboard('e')
  expect(screen.getByRole('dialog', { name: /Edit link/ })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('{Delete}')
  expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent('Moved')
})

test('a combo used by another action is refused; modifiers alone keep recording', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(row(dlg, 'Next link')).getByRole('button', { name: 'Change' }))
  expect(row(dlg, 'Next link')).toHaveTextContent('Press keys… Esc to cancel')
  await user.keyboard('k')
  expect(within(dlg).getByRole('alert')).toHaveTextContent('Already used by Previous link')
  expect(shortcuts()).toEqual({})
  await user.click(within(row(dlg, 'Next link')).getByRole('button', { name: 'Change' }))
  await user.keyboard('{Shift}')
  expect(row(dlg, 'Next link')).toHaveTextContent('Press keys…')
  expect(shortcuts()).toEqual({})
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  expect(row(dlg, 'Next link')).not.toHaveTextContent('Press keys…')
})

test('rebinding next to n moves the selection with n, not j; Reset all clears', async () => {
  const user = await openDev()
  let dlg = await openHelp(user)
  await user.click(within(row(dlg, 'Next link')).getByRole('button', { name: 'Change' }))
  await user.keyboard('n')
  expect(shortcuts()).toEqual({ next: 'n' })
  await user.click(within(dlg).getByRole('button', { name: 'Close' }))
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('n')
  expect(selected()).toBe(firstId())
  await user.keyboard('j')
  expect(selected()).toBe(firstId())
  dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Reset all' }))
  expect(shortcuts()).toEqual({})
})

test('binding back to the default stores nothing; a browser combo warns but saves', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(row(dlg, 'Open group in tabs')).getByRole('button', { name: 'Change' }))
  await user.keyboard('{Control>}t{/Control}')
  expect(shortcuts()).toEqual({ openGroup: 'mod+t' })
  expect(within(dlg).getByText('Your browser may use Ctrl+T first.')).toBeInTheDocument()
  await user.click(within(row(dlg, 'Open group in tabs')).getByRole('button', { name: 'Reset' }))
  expect(shortcuts()).toEqual({})
  await user.click(within(row(dlg, 'Open group in tabs')).getByRole('button', { name: 'Change' }))
  await user.keyboard('o')
  expect(shortcuts()).toEqual({})
})

test('typing e in the search box does not edit', async () => {
  const user = await openDev()
  await user.keyboard('j')
  await user.type(screen.getByRole('searchbox'), 'e')
  expect(screen.queryByRole('dialog', { name: /Edit link/ })).toBeNull()
})

test('rebound undo works and Ctrl+Z no longer does', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(row(dlg, 'Undo')).getByRole('button', { name: 'Change' }))
  await user.keyboard('u')
  await user.click(within(dlg).getByRole('button', { name: 'Close' }))
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j{Delete}')
  const gone = within(list()).getAllByRole('option').length
  await user.keyboard('{Control>}z{/Control}')
  expect(within(list()).getAllByRole('option')).toHaveLength(gone)
  await user.keyboard('u')
  expect(within(list()).getAllByRole('option')).toHaveLength(gone + 1)
})

test('Ctrl+S saves, or asks for file access first', async () => {
  const user = await openDev()
  await user.keyboard('{Control>}s{/Control}')
  expect(sync.save).toHaveBeenCalledTimes(1)
  sync.needs = true
  await user.keyboard('{Control>}s{/Control}')
  expect(sync.grant).toHaveBeenCalledTimes(1)
})

test('palette help command opens the shortcut list', async () => {
  const user = await openDev()
  await user.keyboard('{Control>}k{/Control}')
  await user.click(screen.getByRole('option', { name: /Keyboard shortcuts/ }))
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
})

test('browserReserved knows common browser combos', () => {
  expect(browserReserved('mod+w', false)).toBe(true)
  expect(browserReserved('ctrl+tab', true)).toBe(true)
  expect(browserReserved('j', false)).toBe(false)
})
