import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'
import { useSources } from '../../storage/connect'
import { tipFor } from '../../help/tips'
import { LOCKED } from '../readOnly'
import { Shell } from '../Shell'
import { settingsCommands } from '../commands'
import { SECTIONS } from './sections'

const settingsDlg = () => screen.getByRole('dialog', { name: 'Settings' })
const selected = () => within(settingsDlg()).getByRole('tab', { selected: true })

function setup(opts: { hash?: string; readOnly?: boolean } = {}) {
  act(() => {
    useSources.setState({ ready: true, sources: [{ id: 's_x', name: 'Home', kind: 'idb' }], activeId: 's_x', sample: false })
    useLibrary.getState().load(structuredClone(SAMPLE), opts.readOnly)
    useUi.setState({ dialog: null })
  })
  if (opts.hash) history.replaceState(null, '', `/${opts.hash}`)
  const user = userEvent.setup()
  render(<Shell />)
  return user
}

beforeEach(() => localStorage.clear())
afterEach(() => history.replaceState(null, '', '/'))

test('the gear opens Settings on General; its tooltip names Ctrl+,', async () => {
  const user = setup()
  expect(tipFor('settings', {}, false)).toEqual({ label: 'Settings', shortcut: 'Ctrl+,' })
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  expect(selected()).toHaveTextContent('General')
  expect(selected()).toHaveFocus()
  expect(within(settingsDlg()).getByRole('tabpanel')).toHaveAccessibleName('General')
})

test('Ctrl+, opens Settings', async () => {
  const user = setup()
  await user.keyboard('{Control>},{/Control}')
  expect(settingsDlg()).toBeInTheDocument()
})

test('sections: arrows move selection and focus (roving tabindex); a click switches', async () => {
  const user = setup()
  act(() => useUi.getState().openDialog('settings'))
  const tabs = within(settingsDlg()).getAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(SECTIONS.map((s) => s.label))
  expect(tabs.filter((t) => t.tabIndex === 0)).toHaveLength(1)
  selected().focus()
  await user.keyboard('{ArrowDown}')
  expect(selected()).toHaveTextContent('Appearance')
  expect(selected()).toHaveFocus()
  await user.keyboard('{End}')
  expect(selected()).toHaveTextContent('Import & export')
  await user.keyboard('{ArrowDown}')
  expect(selected()).toHaveTextContent('General') // wraps
  await user.click(screen.getByRole('tab', { name: 'Types' }))
  expect(screen.getByRole('heading', { name: 'Types' })).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'General' })).toBeNull()
})

const goHash = (h: string) =>
  act(() => {
    history.replaceState(null, '', `/${h}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })

/** Settings → Storage with a half-filled Add a source wizard. */
async function midWizard(user: ReturnType<typeof setup>) {
  const panel = within(settingsDlg()).getByRole('tabpanel')
  await user.click(within(panel).getByRole('button', { name: 'Add a source' }))
  await user.click(within(panel).getByRole('button', { name: 'Continue' }))
  await user.type(within(panel).getByLabelText('GitHub token'), 'x')
}
const discard = () => screen.findByRole('dialog', { name: 'Discard this source?' })

test('#/settings/<section> opens there; Back (leaving the hash) closes it; Close drops the hash', async () => {
  setup({ hash: '#/settings/tags' })
  await waitFor(() => expect(selected()).toHaveTextContent('Tags'))
  act(() => {
    history.replaceState(null, '', '/')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  act(() => {
    history.replaceState(null, '', '/#/settings/storage')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  await waitFor(() => expect(selected()).toHaveTextContent('Storage'))
  const back = vi.spyOn(history, 'go').mockImplementation(() => goHash(''))
  await userEvent.click(within(settingsDlg()).getByRole('button', { name: 'Close' }))
  expect(back).toHaveBeenCalledWith(-1) // reached in the app: step back over its entry, no dead entry left for Back
  expect(location.hash).toBe('')
  back.mockRestore()
})

const settled = () => new Promise((r) => setTimeout(r, 30)) // jsdom delivers popstate on a later task

test('pushes inside Settings and browser Back: one Close lands back in the app (real history)', async () => {
  setup()
  act(() => history.pushState(null, '', '/#earlier'))
  act(() => history.pushState(null, '', '/#app'))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  act(() => void (location.hash = '#/settings/storage'))
  await waitFor(() => expect(selected()).toHaveTextContent('Storage'))
  act(() => void (location.hash = '#/settings/tags'))
  await waitFor(() => expect(selected()).toHaveTextContent('Tags'))
  act(() => history.back())
  await waitFor(() => expect(selected()).toHaveTextContent('Storage'))
  await userEvent.click(within(settingsDlg()).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(location.hash).toBe('#app'))
  await settled()
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
})

test('a page landed on #/settings: Close after an in-app push leaves no settings entry for Back', async () => {
  setup({ hash: '#/settings/storage' })
  await waitFor(() => expect(selected()).toHaveTextContent('Storage'))
  act(() => void (location.hash = '#/settings/tags'))
  await waitFor(() => expect(selected()).toHaveTextContent('Tags'))
  await userEvent.click(within(settingsDlg()).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(location.hash).toBe(''))
  await settled()
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  act(() => history.back())
  await settled()
  expect(location.hash.startsWith('#/settings')).toBe(false)
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
})

test('a page opened on #/settings replaces the hash on Close (nothing to go back to)', async () => {
  const user = setup({ hash: '#/settings/general' })
  await waitFor(() => expect(selected()).toHaveTextContent('General'))
  const back = vi.spyOn(history, 'go')
  await user.keyboard('{Escape}')
  expect(back).not.toHaveBeenCalled()
  expect(location.hash).toBe('')
  back.mockRestore()
})

test('a dialog opened from Settings returns focus to the Settings gear when closed', async () => {
  const user = setup()
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.click(screen.getByRole('tab', { name: 'Import & export' }))
  await user.click(screen.getByRole('button', { name: 'Export…' }))
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  await user.keyboard('{Escape}')
  expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus()
})

test('Storage: leaving mid-setup by tab asks first; Cancel keeps the input and focus on the selected tab', async () => {
  const user = setup()
  act(() => useUi.getState().openDialog('settings', 'storage'))
  await midWizard(user)
  await user.click(screen.getByRole('tab', { name: 'General' }))
  const ask = await discard()
  await user.click(within(ask).getByRole('button', { name: 'Cancel' }))
  expect(selected()).toHaveTextContent('Storage')
  expect(selected()).toHaveFocus()
  expect(screen.getByLabelText('GitHub token')).toHaveValue('x')
})

test('Storage: Back (leaving the hash) mid-setup asks first; Discard closes, and nothing stale is left', async () => {
  const user = setup()
  goHash('#/settings/storage')
  await waitFor(() => expect(selected()).toHaveTextContent('Storage'))
  await midWizard(user)
  goHash('')
  await user.click(within(await discard()).getByRole('button', { name: 'Discard' }))
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Settings' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Discard this source?' })).toBeNull()
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
})

test('Storage: a section asked for from outside (deep link) mid-setup asks first; Cancel stays', async () => {
  const user = setup()
  act(() => useUi.getState().openDialog('settings', 'storage'))
  await midWizard(user)
  goHash('#/settings/tags')
  const ask = await discard()
  await user.click(within(ask).getByRole('button', { name: 'Cancel' }))
  expect(selected()).toHaveTextContent('Storage')
  expect(selected()).toHaveFocus()
  expect(screen.getByLabelText('GitHub token')).toHaveValue('x')
})

test('Storage: closed by another path, the wizard is gone next time', async () => {
  const user = setup()
  act(() => useUi.getState().openDialog('settings', 'storage'))
  await midWizard(user)
  act(() => useUi.getState().openDialog('keyboard')) // replaced by another dialog
  act(() => useUi.getState().openDialog('settings', 'storage'))
  expect(within(settingsDlg()).getByRole('button', { name: 'Add a source' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Discard this source?' })).toBeNull()
})

test('Ctrl+, opens Settings from inside a text field', async () => {
  const user = setup()
  await user.click(document.getElementById('search')!)
  await user.keyboard('a{Control>},{/Control}')
  expect(settingsDlg()).toBeInTheDocument()
})

test('phones: list, then a section with Back focused, then Back to its tab; arrows never select out of sight', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener() {}, removeEventListener() {} }))
  const user = setup()
  act(() => useUi.getState().openDialog('settings'))
  expect(selected()).toHaveFocus()
  await user.keyboard('{ArrowDown}')
  expect(screen.getByRole('tab', { name: 'Appearance' })).toHaveFocus()
  expect(selected()).toHaveTextContent('General') // focus moved, selection did not
  await user.keyboard('{ArrowDown}{Enter}')
  expect(selected()).toHaveTextContent('Storage')
  expect(screen.getByRole('button', { name: 'All settings' })).toHaveFocus()
  expect(settingsDlg().querySelector('.stx')).toHaveClass('in')
  await user.click(screen.getByRole('button', { name: 'All settings' }))
  expect(settingsDlg().querySelector('.stx')).not.toHaveClass('in')
  expect(screen.getByRole('tab', { name: 'Storage' })).toHaveFocus()
  vi.unstubAllGlobals()
})

test('palette: "Settings: <section>" opens Settings on that section', async () => {
  const open = vi.fn()
  const cmds = settingsCommands(open)
  expect(cmds.map((c) => c.label)).toContain('Settings: Storage')
  cmds.find((c) => c.label === 'Settings: Appearance')!.run()
  expect(open).toHaveBeenCalledWith('appearance')
  const user = setup()
  await user.keyboard('{Control>}k{/Control}')
  await user.keyboard('Settings: Storage{Enter}')
  expect(selected()).toHaveTextContent('Storage')
})

test('Appearance shares state with the panel, and its button hands over to the panel', async () => {
  const user = setup()
  act(() => useUi.getState().openDialog('settings', 'appearance'))
  await user.click(within(settingsDlg()).getByRole('radio', { name: /Index Grid/ }))
  expect(useLibrary.getState().collection.settings.theme.base).toBe('index-grid')
  await user.click(screen.getByRole('button', { name: 'Open the Appearance panel' }))
  expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  const panel = screen.getByRole('dialog', { name: 'Appearance' })
  expect(within(panel).getByRole('radio', { name: /Index Grid/ })).toBeChecked()
})

test('Storage shows the source in use and opens Add a source', async () => {
  const user = setup()
  act(() => useUi.getState().openDialog('settings', 'storage'))
  const panel = within(settingsDlg()).getByRole('tabpanel')
  expect(within(panel).getByText('Home')).toBeInTheDocument()
  await user.click(within(panel).getByRole('button', { name: 'Add a source' }))
  expect(within(panel).getByRole('heading', { name: 'Add a source' })).toBeInTheDocument()
})

test('locked: sections keep the locked reason; Import says why it is off', async () => {
  const user = setup({ readOnly: true })
  act(() => useLibrary.setState({ status: 'locked' }))
  act(() => useUi.getState().openDialog('settings'))
  expect(within(settingsDlg()).getByText(LOCKED)).toBeInTheDocument()
  await user.click(screen.getByRole('tab', { name: 'Import & export' }))
  expect(screen.getByRole('button', { name: 'Import bookmarks…' })).toHaveAttribute('aria-disabled', 'true')
  await user.click(screen.getByRole('tab', { name: 'Appearance' }))
  expect(within(settingsDlg()).getByText(LOCKED)).toBeInTheDocument()
})
