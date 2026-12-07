import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@uiw/react-codemirror'
import { Shell } from './Shell'
import { groupMenu } from './groupMenuTest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const list = () => screen.getByRole('listbox')

async function openDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  return user
}

function editor() {
  const el = document.querySelector<HTMLElement>('.cm-editor')
  const view = el && EditorView.findFromDOM(el)
  if (!view) throw new Error('no editor')
  return view
}

function setDoc(fn: (s: string) => string) {
  const view = editor()
  const text = view.state.doc.toString()
  act(() => view.dispatch({ changes: { from: 0, to: text.length, insert: fn(text) } }))
}

test('add link via form appears in list', async () => {
  const user = await openDev()
  const before = within(list()).getAllByRole('option').length
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  const form = screen.getByRole('dialog', { name: 'Add link' })
  await user.type(within(form).getByLabelText('URL'), 'https://example.com/')
  await user.type(within(form).getByLabelText('Title'), 'Example site')
  await user.type(within(form).getByLabelText('Tags'), 'demo, web')
  await user.click(within(form).getByRole('button', { name: 'Save' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(within(list()).getAllByRole('option')).toHaveLength(before + 1)
  expect(within(list()).getByRole('option', { name: /Example site/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add link' })).toHaveFocus()
})

test('javascript: url shows an error and adds nothing', async () => {
  const user = await openDev()
  const before = within(list()).getAllByRole('option').length
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  const form = screen.getByRole('dialog', { name: 'Add link' })
  await user.type(within(form).getByLabelText('URL'), 'javascript:alert(1)')
  await user.type(within(form).getByLabelText('Title'), 'Bad')
  await user.click(within(form).getByRole('button', { name: 'Save' }))
  expect(form).toHaveTextContent('Only http, https, ftp, mailto and file links are allowed')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(within(list()).getAllByRole('option')).toHaveLength(before)
})

test('duplicate shortname is rejected', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  const form = screen.getByRole('dialog', { name: 'Add link' })
  await user.type(within(form).getByLabelText('Short name'), 'gh')
  await user.tab() // the verdict shows once the field loses focus
  expect(form).toHaveTextContent('Shortname "gh" is already used by GitHub')
})

test('editing a link updates its title', async () => {
  const user = await openDev()
  await user.keyboard('j')
  await user.click(screen.getByRole('button', { name: 'Edit link' }))
  const title = within(screen.getByRole('dialog', { name: 'Edit link' })).getByLabelText('Title')
  await user.clear(title)
  await user.type(title, 'GitHub home{Enter}')
  expect(within(list()).getByRole('option', { name: /GitHub home/ })).toBeInTheDocument()
})

test('group form renames a group', async () => {
  const user = await openDev()
  await groupMenu(user, 'Dev', /Edit group/)
  const name = within(screen.getByRole('dialog', { name: 'Edit group' })).getByLabelText('Name')
  await user.clear(name)
  await user.type(name, 'Code{Enter}')
  expect(within(nav()).getByRole('treeitem', { name: /^Code\b/ })).toBeInTheDocument()
})

test('editing YAML renames the nav item', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  setDoc((s) => s.replace('name: Dev', 'name: Code'))
  await waitFor(() => expect(within(nav()).getByRole('treeitem', { name: /^Code\b/ })).toBeInTheDocument())
})

test('invalid YAML shows an error and leaves the nav unchanged', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  setDoc((s) => s.replace('name: Dev', 'name: [Dev'))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/line/))
  expect(within(nav()).getByRole('treeitem', { name: /^Dev\b/ })).toBeInTheDocument()
})

test('Ctrl+Z after a YAML rename restores Dev, Ctrl+Y redoes', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  setDoc((s) => s.replace('name: Dev', 'name: Code'))
  await waitFor(() => expect(within(nav()).getByRole('treeitem', { name: /^Code\b/ })).toBeInTheDocument())
  list().focus()
  await user.keyboard('{Control>}z{/Control}')
  expect(within(nav()).getByRole('treeitem', { name: /^Dev\b/ })).toBeInTheDocument()
  // the editor doc follows the store in an effect, so it lags the nav by a tick
  await waitFor(() => expect(editor().state.doc.toString()).toContain('name: Dev'))
  await user.keyboard('{Control>}y{/Control}')
  await waitFor(() => expect(within(nav()).getByRole('treeitem', { name: /^Code\b/ })).toBeInTheDocument())
})

test('read-only library disables editing with a reason', async () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE), true))
  const user = await openDev()
  expect(screen.getByRole('button', { name: 'Add link' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Edit group' })).toBeNull()
  expect(screen.queryByText(/Read-only library: editing is off/)).toBeNull()
  await user.keyboard('j')
  expect(screen.getByRole('button', { name: 'Edit link' })).toBeDisabled()
})

const dev = (c =useLibrary.getState().collection) => c.groups.find((g) => g.name === 'Dev' || g.name === 'Synced')

async function openYaml() {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  return user
}

async function refused(fn: (s: string) => string, msg: RegExp) {
  await openYaml()
  const before = useLibrary.getState().collection
  setDoc(fn)
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(msg))
  expect(useLibrary.getState().collection).toBe(before)
}

test('unsafe url in YAML is refused, store unchanged', () =>
  refused((s) => s.replace('https://github.com/', 'javascript:alert(1)'), /Unsafe URL removed at groups/))

test('deleting everything is refused, store unchanged', () => refused(() => '', /Document must be a mapping with groups/))

test('a newer version is refused in the editor', () => refused((s) => s.replace(/version: \d+/, 'version: 99'), /newer/))

test('load() after blur refreshes the editor and later edits keep the synced data', async () => {
  await openYaml()
  act(() => editor().focus())
  act(() => list().focus())
  const other = structuredClone(SAMPLE)
  dev(other)!.name = 'Synced'
  act(() => useLibrary.getState().load(other))
  expect(editor().state.doc.toString()).toContain('name: Synced')
  setDoc((s) => s.replace('name: Pinned', 'name: Top'))
  await waitFor(() => expect(within(nav()).getByRole('treeitem', { name: /^Top\b/ })).toBeInTheDocument())
  expect(within(nav()).getByRole('treeitem', { name: /^Synced\b/ })).toBeInTheDocument()
})

async function refocusAfter(change: () => void, kept: RegExp) {
  await openYaml()
  act(() => editor().focus())
  act(() => list().focus())
  act(change)
  act(() => editor().focus())
  const text = editor().state.doc.toString()
  setDoc((s) => s.replace('name: Pinned', 'name: Top'))
  await waitFor(() => expect(within(nav()).getByRole('treeitem', { name: /^Top\b/ })).toBeInTheDocument())
  expect(within(nav()).getByRole('treeitem', { name: kept })).toBeInTheDocument()
  return text
}

test('refocus after load() edits the loaded text, not the old draft', async () => {
  const other = structuredClone(SAMPLE)
  dev(other)!.name = 'Synced'
  const text = await refocusAfter(() => useLibrary.getState().load(other), /^Synced\b/)
  expect(text).toContain('name: Synced')
})

test('refocus after an undo outside the editor edits the undone text', async () => {
  act(() => useLibrary.getState().edit((d) => void (d.groups.find((g) => g.name === 'Games')!.name = 'Renamed')))
  const text = await refocusAfter(() => useLibrary.getState().undo(), /^Games\b/)
  expect(text).toContain('name: Games')
  expect(text).not.toContain('name: Renamed')
})

test('new items without ids wait for blur, then apply with generated ids', async () => {
  await openYaml()
  act(() => editor().focus())
  const before = useLibrary.getState().collection
  setDoc((s) => s.replace(/id: l_00000001\n\s+url:/, 'url:'))
  await waitFor(() => expect(screen.getByText(/New items get ids when you leave the editor/).closest('[role=status]')).not.toBeNull())
  expect(useLibrary.getState().collection).toBe(before)
  act(() => list().focus())
  const gh = dev()!.links.find((l) => l.title === 'GitHub')!
  expect(gh.id).toMatch(/^l_[0-9a-z]{8}$/)
  expect(gh.id).not.toBe('l_00000001')
})
