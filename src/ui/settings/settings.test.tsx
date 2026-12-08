import { reloadTips } from '../bookmarkletTips'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'
import { useSources } from '../../storage/connect'
import { collectLinks } from '../../model/tree'
import { linkType } from '../../model/linkType'
import { TagList } from '../TagList'
import { LibraryMenu } from '../LibraryMenu'
import { SettingsPanel } from './SettingsPanel'
import { typeErrors } from './TypesEditor'
import type { SectionId } from './sections'

const settings = () => useLibrary.getState().collection.settings
const user = () => userEvent.setup()

function open(readOnly = false, demo = false, section?: SectionId) {
  act(() => {
    useSources.setState({ ready: true, sources: demo ? [] : [{ id: 's_x', name: 'Home', kind: 'idb' }], activeId: demo ? null : 's_x', sample: demo })
    const c = structuredClone(SAMPLE)
    c.settings.tags = {} // the sample colours its tags; start clean
    useLibrary.getState().load(c, readOnly)
    useUi.setState({ dialog: null })
  })
  render(<SettingsPanel />)
  act(() => useUi.getState().openDialog('settings', section))
}
const tab = (name: string) => user().click(screen.getByRole('tab', { name }))

beforeEach(() => (localStorage.clear(), reloadTips()))

test('Autosave switch writes settings.autosave in one undoable edit', async () => {
  open()
  const u = user()
  await u.click(screen.getByRole('switch', { name: 'Autosave' }))
  expect(settings().autosave).toBe(false)
  act(() => useLibrary.getState().undo())
  expect(settings().autosave).toBe(true)
})

test('P2-101: in the demo Autosave is off and says nothing is saved', () => {
  open(false, true)
  const sw = screen.getByRole('switch', { name: 'Autosave' })
  expect(sw).toHaveAttribute('aria-checked', 'false')
  expect(sw).not.toBeChecked()
  expect(screen.getByText('Demo library: nothing is saved. Choose Get started to keep your links')).toBeInTheDocument()
})

test('icon service and default view write settings', async () => {
  open()
  const u = user()
  await u.selectOptions(screen.getByLabelText('Icon service'), 'google')
  expect(settings().iconService).toBe('google')
  expect(screen.getByText(/None makes no icon requests/)).toBeInTheDocument()
  await u.selectOptions(screen.getByLabelText('Default view'), 'Columns')
  expect(settings().view).toBe('start')
})

test('tabs threshold: 0 is rejected and leaves the store alone; 12 is saved', async () => {
  open()
  const u = user()
  const f = screen.getByLabelText(/Ask before opening more than/)
  await u.clear(f)
  await u.type(f, '0')
  expect(screen.getByRole('alert')).toHaveTextContent('Use a number from 1 to 200')
  await u.tab()
  expect(settings().openTabsConfirmAbove).toBe(3)
  expect(f).toHaveValue('3')
  await u.clear(f)
  await u.type(f, '150')
  expect(settings().openTabsConfirmAbove).toBe(3) // nothing written while typing
  await u.keyboard('{Enter}')
  expect(settings().openTabsConfirmAbove).toBe(150)
  act(() => useLibrary.getState().undo())
  expect(settings().openTabsConfirmAbove).toBe(3) // one undo step
})

test('adding a type makes its domain detect as that type; a duplicate id is an error', async () => {
  open(false, false, 'types')
  const u = user()
  const form = () => screen.getByRole('form', { name: 'Add a type' })
  const fill = async (id: string) => {
    await u.type(within(form()).getByLabelText(/^ID/), id)
    await u.type(within(form()).getByLabelText(/^Name/), 'Games')
    await u.type(within(form()).getByLabelText('Domains'), 'itch.io')
    await u.click(within(form()).getByRole('button', { name: 'Add type' }))
  }
  await fill('games')
  expect(settings().types).toEqual([{ id: 'games', name: 'Games', domains: ['itch.io'] }])
  const l = { ...collectLinks(useLibrary.getState().collection.groups[0], true)[0], url: 'https://itch.io/x', type: undefined }
  expect(linkType(l, settings())).toBe('games')
  await fill('games')
  expect(screen.getByRole('alert')).toHaveTextContent('A type with id "games" already exists')
  expect(settings().types).toHaveLength(1)
})

test('a user type can be edited and deleted', async () => {
  open(false, false, 'types')
  act(() => useLibrary.getState().edit((d) => void d.settings.types.push({ id: 'games', name: 'Games' })))
  const u = user()
  await u.click(screen.getByRole('button', { name: 'Edit type Games' }))
  const f = screen.getByRole('form', { name: 'Edit type Games' })
  await u.clear(within(f).getByLabelText(/^Name/))
  await u.type(within(f).getByLabelText(/^Name/), 'Play')
  await u.click(within(f).getByRole('button', { name: 'Save type' }))
  expect(settings().types[0].name).toBe('Play')
  await u.click(screen.getByRole('button', { name: 'Delete type Play' }))
  await u.click(screen.getByRole('button', { name: 'Keep' }))
  expect(screen.getByRole('button', { name: 'Delete type Play' })).toHaveFocus()
  await u.click(screen.getByRole('button', { name: 'Delete type Play' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Delete Play? Links keep their type id.')
  expect(settings().types).toHaveLength(1)
  await u.click(screen.getByRole('button', { name: 'Delete type' }))
  expect(settings().types).toEqual([])
  expect(screen.getByRole('heading', { name: 'Your types' })).toHaveFocus()
  act(() => useLibrary.getState().undo())
  expect(settings().types).toHaveLength(1)
})

test('tag colour reaches the nav swatch; Reset removes it', async () => {
  open(false, false, 'tags')
  const u = user()
  await u.type(screen.getByLabelText('dev/rust'), '#E4002B')
  expect(settings().tags['dev/rust']).toBeUndefined()
  await u.tab()
  expect(settings().tags['dev/rust']).toEqual({ color: '#E4002B' })
  const { container } = render(<TagList tagCounts={[['dev/rust', 3]]} settings={settings()} tag={null} onTag={() => {}} onOpenUrls={() => {}} labelId="x" />)
  expect(container.querySelector<HTMLElement>('[data-tag="dev/rust"] .swatch')!.style.background).toBe('rgb(228, 0, 43)')
  await u.click(screen.getByRole('button', { name: 'Reset dev/rust' }))
  expect(settings().tags['dev/rust']).toBeUndefined()
})

test('a bad tag colour shows an error and is not saved', async () => {
  open(false, false, 'tags')
  const u = user()
  await u.type(screen.getByLabelText('dev/rust'), 'red')
  expect(screen.queryByRole('alert')).toBeNull() // quiet while typing
  await u.tab()
  expect(screen.getByRole('alert')).toHaveTextContent('Use a hex color like #E4002B')
  expect(settings().tags['dev/rust']).toBeUndefined()
})

test('Keyboard shortcuts hands over to the shortcuts dialog', async () => {
  open(false, false, 'shortcuts')
  await user().click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
  expect(useUi.getState().dialog?.id).toBe('keyboard')
})

test('an icon that is a URL is rejected', () => {
  expect(typeErrors({ id: 'x', name: 'X', icon: 'https://evil.example/i.png', color: '', domains: '' }, []).icon).toBe('Use an icon name or emoji')
})

test('Types: an intro, ID with its hint, required marks, the glyph picker for Icon, a color swatch', () => {
  open(false, false, 'types')
  expect(screen.getByText(/A type labels links from the same kind of site/)).toBeInTheDocument()
  const form = screen.getByRole('form', { name: 'Add a type' })
  expect(within(form).getByLabelText(/^ID/)).toBeRequired()
  expect(within(form).getByLabelText(/^Name/)).toBeRequired()
  expect(within(form).getByText(/can't be changed later/)).toBeInTheDocument()
  for (const small of form.querySelectorAll('small')) expect(small.textContent, 'short hints end without a period').not.toMatch(/\.$/)
  expect(within(form).getByRole('button', { name: /^Icon/ })).toHaveAttribute('aria-haspopup', 'dialog')
  expect(within(form).getByRole('button', { name: 'Color picker' })).toHaveAttribute('aria-haspopup', 'dialog')
})

test('P2-028/P2-102: Types fields have example placeholders, no color reads as none, the * is explained', async () => {
  open(false, false, 'types')
  const form = screen.getByRole('form', { name: 'Add a type' })
  for (const el of form.querySelectorAll<HTMLInputElement>('input')) {
    expect(el.placeholder, el.id).toBeTruthy()
    expect(el.placeholder).not.toBe(el.labels?.[0]?.textContent?.replace(' *', ''))
  }
  expect(form).toHaveTextContent('Fields marked * are required')
  const pick = within(form).getByRole('button', { name: 'Color picker' })
  expect(pick.querySelector('.cp-none')).not.toBeNull()
  await user().type(within(form).getByRole('textbox', { name: /^Color/ }), '#E4002B')
  expect(pick.querySelector('.cp-none')).toBeNull()
})

test('tab limit: its switch sits beside the number, which is off while the switch is off', async () => {
  open()
  const general = screen.getByRole('region', { name: 'General' })
  const sw = within(general).getByRole('switch', { name: 'Ask before opening many tabs' })
  const n = within(general).getByLabelText(/Ask before opening more than/)
  expect(n).toBeEnabled()
  await user().click(sw)
  expect(n).toBeDisabled()
  await tab('This device')
  expect(within(screen.getByRole('region', { name: 'This device' })).queryByRole('switch', { name: /many tabs/ })).toBeNull()
})

test('the title lookup and tab limit hints read plainly', async () => {
  open()
  expect(screen.getByText('Open all asks first when a group has more links than the number below. On or off for this device only; the number is saved in your library')).toBeInTheDocument()
  await tab('This device')
  expect(screen.getByText("When you add a link, Linkr asks its site for the page's title and description")).toBeInTheDocument()
})

test('read-only: collection settings are disabled with a reason, device settings still work', async () => {
  open(true)
  expect(screen.getByRole('switch', { name: 'Autosave' })).toBeOff()
  expect(screen.getByLabelText('Icon service')).toBeOff()
  await tab('This device')
  await user().click(screen.getByRole('switch', { name: 'Look up page titles automatically' }))
  expect(localStorage.getItem('linkr:no-auto-lookup')).toBe('1')
})

test('Library menu Settings… opens the dialog', async () => {
  act(() => useUi.setState({ dialog: null }))
  render(<LibraryMenu onImport={() => {}} onExport={() => {}} onDuplicates={() => {}} onTrash={() => {}} />)
  const u = user()
  await u.click(screen.getByRole('button', { name: 'Library' }))
  await u.click(screen.getByRole('menuitem', { name: 'Settings…' }))
  expect(useUi.getState().dialog?.id).toBe('settings')
})

test('Show preview images from other sites toggles and persists', async () => {
  open()
  await tab('This device')
  const sw = screen.getByRole('switch', { name: 'Show preview images from other sites' })
  expect(sw).toBeChecked()
  await user().click(sw)
  expect(localStorage.getItem('linkr:no-remote-previews')).toBe('1')
  expect(sw).not.toBeChecked()
  await user().click(sw)
  expect(localStorage.getItem('linkr:no-remote-previews')).toBeNull()
  expect(sw).toBeChecked()
})
