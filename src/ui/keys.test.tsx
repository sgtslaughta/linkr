import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { browserReserved, isCommandCombo } from '../keys/keymap'
import { saveFromGesture } from './useShellKeys'
import { toast } from './kit/toast'

const PALETTE = 'Search links, groups and commands'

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
const list = () => screen.getByRole('grid')
const shortcuts = () => useLibrary.getState().collection.settings.shortcuts
const selected = () => useLibrary.getState().selection.linkId
const firstId = () => within(list()).getAllByRole('row')[0].id.replace('row-', '')

async function openDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  return user
}

async function openHelp(user: ReturnType<typeof userEvent.setup>) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('{Control>}k{/Control}')
  await user.click(screen.getByRole('option', { name: /Keyboard shortcuts/ }))
  return screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
}

const row = (dlg: HTMLElement, label: string) => within(dlg).getByRole('row', { name: new RegExp(`^${label}`) })

test('the palette opens the shortcut list with the current combos', async () => {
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
  await user.click(within(dlg).getByRole('button', { name: 'Change Next link' }))
  expect(row(dlg, 'Next link')).toHaveTextContent('Press keys… Esc to cancel')
  await user.keyboard('k')
  expect(within(dlg).getByRole('alert')).toHaveTextContent('Already used by Previous link')
  expect(shortcuts()).toEqual({})
  await user.click(within(dlg).getByRole('button', { name: 'Change Next link' }))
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
  await user.click(within(dlg).getByRole('button', { name: 'Change Next link' }))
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
  await user.click(within(screen.getByRole('dialog', { name: 'Reset all shortcuts?' })).getByRole('button', { name: 'Reset all' }))
  expect(shortcuts()).toEqual({})
})

test('binding back to the default stores nothing; a browser combo warns but saves', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Open group in tabs' }))
  await user.keyboard('{Control>}t{/Control}')
  expect(shortcuts()).toEqual({ openGroup: 'mod+t' })
  expect(within(dlg).getByRole('status', { name: 'Shortcut notes' })).toHaveTextContent('Your browser may use Ctrl+T first.')
  expect(row(dlg, 'Open group in tabs')).toHaveTextContent('Your browser may use Ctrl+T first.')
  await user.click(within(dlg).getByRole('button', { name: 'Reset Open group in tabs' }))
  expect(shortcuts()).toEqual({})
  await user.click(within(dlg).getByRole('button', { name: 'Change Open group in tabs' }))
  await user.keyboard('o')
  expect(shortcuts()).toEqual({})
})

test('typing e in the search box does not edit', async () => {
  const user = await openDev()
  await user.keyboard('j')
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'e')
  expect(screen.queryByRole('dialog', { name: /Edit link/ })).toBeNull()
})

test('rebound undo works and Ctrl+Z no longer does', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Undo' }))
  await user.keyboard('u')
  await user.click(within(dlg).getByRole('button', { name: 'Close' }))
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j{Delete}')
  const gone = within(list()).getAllByRole('row').length
  await user.keyboard('{Control>}z{/Control}')
  expect(within(list()).getAllByRole('row')).toHaveLength(gone)
  await user.keyboard('u')
  expect(within(list()).getAllByRole('row')).toHaveLength(gone + 1)
})

test('Ctrl+S saves, or asks for file access first', async () => {
  const user = await openDev()
  await user.keyboard('{Control>}s{/Control}')
  expect(sync.save).toHaveBeenCalledTimes(1)
  sync.needs = true
  await user.keyboard('{Control>}s{/Control}')
  expect(sync.grant).toHaveBeenCalledTimes(1)
})

test('palette Help command opens the help panel; the shortcuts dialog links to the help pages', async () => {
  const user = await openDev()
  await user.keyboard('{Control>}k{/Control}')
  await user.click(screen.getByRole('option', { name: /^Help/ }))
  expect(screen.getByRole('dialog', { name: 'Help' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  const dlg = await openHelp(user)
  expect(within(dlg).getByRole('link', { name: 'How Linkr works' })).toHaveAttribute('href', '#/help/how-it-works')
  expect(within(dlg).getByRole('link', { name: 'All help' })).toHaveAttribute('href', '#/help')
})

test('palette shortcuts command opens the shortcut list', async () => {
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

test('capture listens on window: a keydown on body during recording is saved', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Next link' }))
  ;(document.activeElement as HTMLElement | null)?.blur() // Safari/Firefox on Mac: the button never takes focus
  fireEvent.keyDown(document.body, { key: 'n' })
  expect(shortcuts()).toEqual({ next: 'n' })
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
})

test('palette and save refuse a bare key; a bare-key save from YAML never eats typing', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Save now' }))
  await user.keyboard('s')
  expect(within(dlg).getByRole('alert')).toHaveTextContent('Use a shortcut with Ctrl, ⌘ or Alt for this action.')
  expect(shortcuts()).toEqual({})
  await user.click(within(dlg).getByRole('button', { name: 'Close' }))
  act(() => useLibrary.setState((st) => ({ collection: { ...st.collection, settings: { ...st.collection.settings, shortcuts: { save: 's', palette: 'p' } } } })))
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'sp')
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('sp')
  expect(sync.save).not.toHaveBeenCalled()
  expect(screen.queryByRole('combobox', { name: PALETTE })).toBeNull()
})

test('Ctrl+S in a modal only blocks the browser dialog', async () => {
  const user = await openDev()
  await openHelp(user)
  const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })
  act(() => void document.body.dispatchEvent(e))
  expect(e.defaultPrevented).toBe(true)
  expect(sync.save).not.toHaveBeenCalled()
})

test('saving flushes the focused YAML editor first', () => {
  const order: string[] = []
  sync.save.mockImplementation(() => order.push('save'))
  render(<section className="yaml" onBlur={() => order.push('blur')}><textarea aria-label="src" /></section>)
  screen.getByLabelText('src').focus()
  saveFromGesture()
  expect(order).toEqual(['blur', 'save'])
  expect(screen.getByLabelText('src')).toHaveFocus()
})

test('arrow keys are taken; the Library menu opens the shortcut list', async () => {
  const user = await openDev()
  let dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Previous link' }))
  await user.keyboard('{ArrowDown}')
  expect(within(dlg).getByRole('alert')).toHaveTextContent('Already used by Next link')
  await user.click(within(dlg).getByRole('button', { name: 'Close' }))
  await user.click(screen.getByRole('button', { name: /^Library/ }))
  await user.click(screen.getByRole('menuitem', { name: /Keyboard shortcuts/ }))
  dlg = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
  expect(dlg).toBeInTheDocument()
})

test('Home / End in the link list select the first / last link', async () => {
  const user = await openDev()
  const ids = within(list()).getAllByRole('row').map((o) => o.id.replace('row-', ''))
  act(() => list().focus())
  await user.keyboard('{End}')
  expect(selected()).toBe(ids.at(-1))
  await user.keyboard('{Home}')
  expect(selected()).toBe(ids[0])
})

test('a toast raised before a modal hides while it is open', async () => {
  const user = await openDev()
  act(() => toast('Earlier'))
  await openHelp(user)
  expect(document.querySelector('.toast')).not.toBeVisible()
})

test('isCommandCombo', () => {
  expect(isCommandCombo('mod+s')).toBe(true)
  expect(isCommandCombo('f2')).toBe(true)
  expect(isCommandCombo('shift+s')).toBe(false)
})

test('Tab ends a recording; the next Enter is not captured', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Next link' }))
  ;(document.activeElement as HTMLElement | null)?.blur() // Safari/Firefox: never focused, so no blur either
  fireEvent.keyDown(document.body, { key: 'Tab' })
  expect(row(dlg, 'Next link')).not.toHaveTextContent('Press keys…')
  fireEvent.keyDown(document.body, { key: 'Enter' })
  expect(shortcuts()).toEqual({})
})

test('a click outside the row ends a recording', async () => {
  const user = await openDev()
  const dlg = await openHelp(user)
  await user.click(within(dlg).getByRole('button', { name: 'Change Next link' }))
  await user.click(within(dlg).getByRole('heading', { name: 'Keyboard shortcuts' }))
  expect(row(dlg, 'Next link')).not.toHaveTextContent('Press keys…')
})
