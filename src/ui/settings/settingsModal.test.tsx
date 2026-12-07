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
  await userEvent.click(within(settingsDlg()).getByRole('button', { name: 'Close' }))
  expect(location.hash).toBe('')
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
})
