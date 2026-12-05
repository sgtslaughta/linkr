import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@uiw/react-codemirror'
import { Shell } from './Shell'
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
  await user.click(within(nav()).getByRole('button', { name: /^Dev\b/ }))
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
  await user.click(screen.getByRole('button', { name: 'Edit group' }))
  const name = within(screen.getByRole('dialog', { name: 'Edit group' })).getByLabelText('Name')
  await user.clear(name)
  await user.type(name, 'Code{Enter}')
  expect(within(nav()).getByRole('button', { name: /^Code\b/ })).toBeInTheDocument()
})

test('editing YAML renames the nav item', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  setDoc((s) => s.replace('name: Dev', 'name: Code'))
  await waitFor(() => expect(within(nav()).getByRole('button', { name: /^Code\b/ })).toBeInTheDocument())
})

test('invalid YAML shows an error and leaves the nav unchanged', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  setDoc((s) => s.replace('name: Dev', 'name: [Dev'))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/line/))
  expect(within(nav()).getByRole('button', { name: /^Dev\b/ })).toBeInTheDocument()
})

test('Ctrl+Z after a YAML rename restores Dev, Ctrl+Y redoes', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'YAML' }))
  setDoc((s) => s.replace('name: Dev', 'name: Code'))
  await waitFor(() => expect(within(nav()).getByRole('button', { name: /^Code\b/ })).toBeInTheDocument())
  list().focus()
  await user.keyboard('{Control>}z{/Control}')
  expect(within(nav()).getByRole('button', { name: /^Dev\b/ })).toBeInTheDocument()
  expect(editor().state.doc.toString()).toContain('name: Dev')
  await user.keyboard('{Control>}y{/Control}')
  expect(within(nav()).getByRole('button', { name: /^Code\b/ })).toBeInTheDocument()
})
