import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../sample'
import { LinkIcon } from '../icons/LinkIcon'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { Shell } from './Shell'
import { useDropState } from './useExternalDrop'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
    useDropState.setState({ hint: '', file: null })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const navRow = (name: string) => within(nav()).getByRole('treeitem', { name: new RegExp(`^${name},`) })
const groupNamed = (name: string) => useLibrary.getState().collection.groups.find((g) => g.name === name)!
const uris = (list: string) => ({ types: ['text/uri-list'], getData: (t: string) => (t === 'text/uri-list' ? list : ''), files: [] })
const toastText = () => useToasts.getState().items.map((t) => t.message).join('\n')

test('dragging a url over a group highlights it and says where it goes', () => {
  render(<Shell />)
  fireEvent.dragOver(navRow('Games'), { dataTransfer: uris('https://new.example') })
  expect(navRow('Games')).toHaveClass('drop-ext')
  expect(screen.getByText('Drop to add to Games')).toBeInTheDocument()
  fireEvent.dragLeave(navRow('Games'), { dataTransfer: uris('') })
  expect(navRow('Games')).not.toHaveClass('drop-ext')
})

test('dropping a url on a group adds it there as one undo step', async () => {
  render(<Shell />)
  fireEvent.drop(navRow('Games'), { dataTransfer: uris('https://new.example') })
  await screen.findAllByText('Added 1 link to Games')
  const added = groupNamed('Games').links.at(-1)!
  expect(added).toMatchObject({ url: 'https://new.example', title: 'https://new.example' })
  expect(added.source).toMatch(/^drop-/)
  act(() => useLibrary.getState().undo())
  expect(groupNamed('Games').links).toHaveLength(1)
})

test('dropping a saved url adds nothing and says so', async () => {
  render(<Shell />)
  fireEvent.drop(navRow('Games'), { dataTransfer: uris('https://itch.io/') })
  await screen.findAllByText('Nothing added to Games · 1 link already saved')
  expect(groupNamed('Games').links).toHaveLength(1)
})

test('dropping a url on the list adds it to the group shown', async () => {
  act(() => useLibrary.getState().select({ groupId: groupNamed('Games').id, linkId: null }))
  render(<Shell />)
  fireEvent.drop(screen.getByRole('main'), { dataTransfer: uris('https://list.example') })
  await screen.findAllByText('Added 1 link to Games')
  expect(groupNamed('Games').links.some((l) => l.url === 'https://list.example')).toBe(true)
})

test('dropping a bookmarks file opens Import with the group preselected', async () => {
  render(<Shell />)
  const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><A HREF="https://z.example/">Z</A></DL>'
  const file = new File([html], 'b.html', { type: 'text/html' })
  fireEvent.drop(navRow('Games'), { dataTransfer: { types: ['Files'], getData: () => '', files: [file] } })
  const dlg = await screen.findByRole('dialog', { name: 'Import bookmarks' })
  expect(within(dlg).getByRole('combobox', { name: 'Put into' })).toHaveDisplayValue('Games')
})

test('read-only libraries refuse drops', async () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE), true))
  render(<Shell />)
  fireEvent.drop(navRow('Games'), { dataTransfer: uris('https://new.example') })
  await screen.findAllByText("The sample can't be changed. Choose Get started to add your own links.")
  expect(groupNamed('Games').links).toHaveLength(1)
})

const paste = (text: string, target: EventTarget = document.body) =>
  act(() => {
    const e = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'clipboardData', { value: { getData: () => text } })
    target.dispatchEvent(e)
  })

test('pasting a url outside text fields adds it to the selected group', () => {
  act(() => useLibrary.getState().select({ groupId: groupNamed('Dev').id, linkId: null }))
  render(<Shell />)
  paste('https://p.example')
  expect(groupNamed('Dev').links.some((l) => l.url === 'https://p.example')).toBe(true)
  expect(toastText()).toContain('Added 1 link to Dev')
})

test('pasting into the search box adds nothing', () => {
  act(() => useLibrary.getState().select({ groupId: groupNamed('Dev').id, linkId: null }))
  render(<Shell />)
  paste('https://p.example', document.getElementById('search')!)
  expect(groupNamed('Dev').links.some((l) => l.url === 'https://p.example')).toBe(false)
})

test('pasting while a dialog is open adds nothing', () => {
  act(() => useLibrary.getState().select({ groupId: groupNamed('Dev').id, linkId: null }))
  render(<Shell />)
  act(() => useDropState.setState({ file: { name: 'b.html', text: '', groupId: groupNamed('Dev').id } }))
  expect(screen.getByRole('dialog', { name: 'Import bookmarks' })).toBeInTheDocument()
  paste('https://p.example')
  expect(groupNamed('Dev').links.some((l) => l.url === 'https://p.example')).toBe(false)
})

test('pasting during a search asks for a group', () => {
  render(<Shell />)
  fireEvent.change(document.getElementById('search')!, { target: { value: 'rust' } })
  paste('https://p.example')
  expect(toastText()).toContain('Open a group to paste links into it.')
})

test('a file dropped in CodeMirror is left to it; elsewhere it never replaces the app', () => {
  render(<Shell />)
  const cm = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cm-editor' }))
  const files = () => ({ dataTransfer: { types: ['Files'], getData: () => '', files: [new File(['x'], 'a.yaml')] } })
  expect(fireEvent.drop(cm, files())).toBe(true)
  expect(fireEvent.drop(document.getElementById('search')!, files())).toBe(false)
  cm.remove()
})

test('dropping several files says which one is imported', async () => {
  render(<Shell />)
  const f = (n: string) => new File(['<!DOCTYPE NETSCAPE-Bookmark-file-1>'], n, { type: 'text/html' })
  fireEvent.drop(navRow('Games'), { dataTransfer: { types: ['Files'], getData: () => '', files: [f('a.html'), f('b.html')] } })
  await screen.findByRole('dialog', { name: 'Import bookmarks' })
  expect(toastText()).toContain('Only a.html was imported.')
})

test('favicons are not draggable', () => {
  const { container } = render(<LinkIcon link={{ id: 'l', title: 'X', url: 'https://x.example/', icon: 'https://x.example/i.png', added: '', updated: '' }} />)
  expect(container.querySelector('img')).toHaveAttribute('draggable', 'false')
})
