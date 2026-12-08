import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@uiw/react-codemirror'
import { getIndentUnit } from '@codemirror/language'
import { YamlEditor } from './YamlEditor'
import { scalarKind } from './yamlEditorSetup'
import { explainYaml } from './yamlCheck'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

function editor() {
  const el = document.querySelector<HTMLElement>('.cm-editor')
  const view = el && EditorView.findFromDOM(el)
  if (!view) throw new Error('no editor')
  return view
}
const text = () => editor().state.doc.toString()
const setDoc = (s: string) => act(() => editor().dispatch({ changes: { from: 0, to: text().length, insert: s } }))
const key = (k: string, shiftKey = false, ctrlKey = false) =>
  act(() => void editor().contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, ctrlKey, bubbles: true, cancelable: true })))

test('indent unit is 2 spaces; Tab indents and Shift-Tab dedents the line', () => {
  render(<YamlEditor onClose={() => {}} />)
  expect(getIndentUnit(editor().state)).toBe(2)
  setDoc('a: 1\n')
  act(() => editor().dispatch({ selection: { anchor: 0 } }))
  key('Tab')
  expect(text()).toBe('  a: 1\n')
  key('Tab', true)
  expect(text()).toBe('a: 1\n')
})

test('Enter after a mapping key indents the next line', () => {
  render(<YamlEditor onClose={() => {}} />)
  setDoc('groups:')
  act(() => editor().dispatch({ selection: { anchor: 7 } }))
  key('Enter')
  expect(text()).toBe('groups:\n  ')
  setDoc('groups:\n  - links:')
  act(() => editor().dispatch({ selection: { anchor: text().length } }))
  key('Enter')
  expect(text()).toBe('groups:\n  - links:\n      ')
})

test('Enter inside a mapping keeps the sibling indent', () => {
  render(<YamlEditor onClose={() => {}} />)
  setDoc('groups:\n  - name: Dev')
  act(() => editor().dispatch({ selection: { anchor: text().length } }))
  key('Enter')
  expect(text()).toBe('groups:\n  - name: Dev\n    ')
})

test('Format re-indents with 2 spaces and keeps comments', async () => {
  render(<YamlEditor onClose={() => {}} />)
  setDoc('# my groups\ngroups:\n    - name: Dev   # dev\n      links:\n          - url: https://a.example\n')
  await userEvent.setup().click(screen.getByRole('button', { name: 'Format' }))
  expect(text()).toBe('# my groups\ngroups:\n  - name: Dev # dev\n    links:\n      - url: https://a.example\n')
  // an editor transaction: Ctrl+Z inside the editor takes it back
  key('z', false, true)
  expect(text()).not.toContain('  - name: Dev # dev')
})

test('Format on invalid YAML shows the parse error and leaves the text', async () => {
  render(<YamlEditor onClose={() => {}} />)
  setDoc('groups: [a\n')
  await userEvent.setup().click(screen.getByRole('button', { name: 'Format' }))
  expect(screen.getByRole('alert')).toBeInTheDocument()
  expect(text()).toBe('groups: [a\n')
})

test('says up front that comments are not kept in the saved file', () => {
  render(<YamlEditor onClose={() => {}} />)
  expect(screen.getByText(/Comments are not kept/)).toBeInTheDocument()
})

test('read-only says why: a locked library asks for Unlock, a plain read-only one offers Save a copy', () => {
  act(() => (useLibrary.getState().load(structuredClone(SAMPLE), true), useLibrary.getState().setStatus('locked')))
  const { unmount } = render(<YamlEditor onClose={() => {}} />)
  expect(screen.getByText('Library locked — unlock to see and edit it')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Format' })).toBeNull()
  expect(screen.queryByText(/Tab indents/)).toBeNull()
  expect(document.querySelector('.cm-editor')).toBeNull()
  unmount()
  act(() => useLibrary.getState().setStatus('idle'))
  render(<YamlEditor onClose={() => {}} />)
  expect(screen.getByText('This library is read-only. Save a copy to edit it.')).toBeInTheDocument()
  expect(screen.queryByText(/newer version/)).toBeNull()
})

test('editor content points at the keyboard hint', () => {
  render(<YamlEditor onClose={() => {}} />)
  const id = editor().contentDOM.getAttribute('aria-describedby')!
  expect(document.getElementById(id)).toHaveTextContent(/Esc, then Tab/)
})

test('plain scalars split into numbers and true/false/null', () => {
  for (const s of ['1', '-2.5', '1e3', '0x1F', '.inf']) expect(scalarKind(s), s).toBe('number')
  for (const s of ['true', 'False', 'null', '~']) expect(scalarKind(s), s).toBe('atom')
  for (const s of ['yes', 'v1.2', 'https://a.example', '1.2.3']) expect(scalarKind(s), s).toBeNull()
})

test('075/076: a parse error leads with a plain summary, says the library is safe, keeps the raw text under Details, marks the line', async () => {
  render(<YamlEditor onClose={() => {}} />)
  setDoc('groups:\n\t- name: x\n')
  const alert = await screen.findByRole('alert', {}, { timeout: 2000 })
  expect(alert.querySelector('.yaml-err-t')).toHaveTextContent('Line 2: Use spaces to indent, not tabs')
  expect(alert).toHaveTextContent('Your library still uses the last valid version.')
  const details = alert.querySelector('details')!
  expect(details.querySelector('summary')).toHaveTextContent('Details')
  expect(details).toHaveTextContent(/Tabs are not allowed as indentation/)
  // the line mark is dispatched from a passive effect after the alert renders: wait for it (flaky under load)
  await waitFor(() => expect(document.querySelectorAll('.cm-y-err')).toHaveLength(1))
})

test('075: a non-parse refusal reads as is, with no Details', () => {
  expect(explainYaml('The file needs a top-level "groups:" list')).toEqual({ summary: 'The file needs a top-level "groups:" list', line: null, detail: null })
})

test('074: opening the editor puts focus in it', async () => {
  render(<YamlEditor onClose={() => {}} />)
  await act(() => new Promise((r) => setTimeout(r, 10)))
  expect(editor().hasFocus || document.activeElement === editor().contentDOM).toBe(true)
})
