import { useUi } from '../store/ui'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { downloadText } from '../export/download'
import { FIXTURE } from '../import/fixtures'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { KIND_LABEL, useSources } from '../storage/connect'
import { startAt } from './sources/wizardTestkit'
import { serializeCollection } from '../model/yaml'
import { emptyCollection, FORMAT_VERSION } from '../model/types'
import { ExportDialog } from './ExportDialog'
import { LibraryMenu } from './LibraryMenu'
import { Shell } from './Shell'

vi.mock('../export/download', async (orig) => ({
  ...(await orig<typeof import('../export/download')>()),
  downloadText: vi.fn(),
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-05T12:00:00Z'))
  vi.mocked(downloadText).mockClear()
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})
afterEach(() => vi.useRealTimers())

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const fileInput = () => document.querySelector<HTMLInputElement>('input[type=file]')!

async function openImport() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Library' }))
  await user.click(screen.getByRole('menuitem', { name: 'Import bookmarks…' }))
  return { user, dlg: screen.getByRole('dialog', { name: 'Import bookmarks' }) }
}

test('Library menu lists its items in order', async () => {
  const user = userEvent.setup()
  render(<LibraryMenu onImport={() => {}} onExport={() => {}} onDuplicates={() => {}} onTrash={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Library' }))
  const items = screen.getAllByRole('menuitem')
  expect(items.map((i) => i.textContent)).toEqual(['Import bookmarks…', 'Export…', 'Find duplicates…', 'Fill in missing titles & descriptions…', 'Trash', 'Capture and go-links…', 'Settings…', 'Help'])
  items.forEach((i) => expect(i).toHaveAttribute('title'))
  await user.click(screen.getByRole('menuitem', { name: 'Help' }))
  expect(useUi.getState().help.open).toBe(true)
  useUi.getState().closeHelp()
})

test('Import is disabled in a read-only library', async () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE), true))
  const user = userEvent.setup()
  render(<LibraryMenu onImport={() => {}} onExport={() => {}} onDuplicates={() => {}} onTrash={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Library' }))
  expect(screen.getByRole('menuitem', { name: 'Import bookmarks…' })).toHaveAttribute('aria-disabled', 'true')
})

test('import previews, applies as one undo step', async () => {
  act(() => useLibrary.getState().load(emptyCollection()))
  const { user, dlg } = await openImport()
  expect(within(dlg).getByText('No file chosen')).toBeInTheDocument()
  const importBtn = within(dlg).getByRole('button', { name: 'Import' })
  expect(importBtn).toBeOff()
  await user.upload(fileInput(), new File([FIXTURE], 'b.html', { type: 'text/html' }))
  const status = await within(dlg).findByRole('status', { name: 'Import preview' })
  expect(status).toHaveTextContent('2 links')
  expect(status).toHaveTextContent('2 unsafe links will be skipped')
  expect(within(dlg).getByRole('combobox', { name: 'Put into' })).toHaveDisplayValue('New group “Imported 2026-12-05”')
  await user.click(importBtn)
  expect(screen.queryByRole('dialog', { name: 'Import bookmarks' })).not.toBeInTheDocument()
  expect(within(nav()).getByRole('treeitem', { name: /^Imported 2026-12-05/ })).toBeInTheDocument()
  expect(screen.getAllByText('Imported 2 links').length).toBeGreaterThan(0)
  await user.click(within(document.querySelector<HTMLElement>('.toasts')!).getByRole('button', { name: 'Undo' }))
  expect(within(nav()).queryByRole('treeitem', { name: /^Imported 2026-12-05/ })).not.toBeInTheDocument()
})

test('duplicate options recompute the preview', async () => {
  const { user, dlg } = await openImport()
  const dup = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><A HREF="${SAMPLE.groups[0].links[0].url}">x</A></DL><p>`
  await user.upload(fileInput(), new File([dup], 'd.html', { type: 'text/html' }))
  expect(await within(dlg).findByRole('status', { name: 'Import preview' })).toHaveTextContent('1 duplicate skipped')
  // 089: the count expands to the links it means; each choice says what it does
  const list = within(dlg).getByRole('status', { name: 'Import preview' }).querySelector('details')!
  expect(list.querySelector('summary')).toHaveTextContent('1 duplicate skipped')
  expect(within(list).getByRole('listitem')).toHaveTextContent('x')
  expect(within(dlg).getByRole('radio', { name: 'Skip' })).toHaveAccessibleDescription('Keep the link you have; ignore the one in the file')
  await user.click(within(dlg).getByRole('radio', { name: 'Merge' }))
  expect(within(dlg).getByRole('status', { name: 'Import preview' })).toHaveTextContent('1 duplicate merged')
})

test('088: the empty import names every accepted file and has Cancel', async () => {
  const { user, dlg } = await openImport()
  expect(dlg).toHaveTextContent(/\.yaml or \.json/)
  await user.click(within(dlg).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog', { name: 'Import bookmarks' })).toBeNull()
})

test('invalid Linkr file shows an alert and keeps Import disabled', async () => {
  const { user, dlg } = await openImport()
  await user.upload(fileInput(), new File(['groups: [oops'], 'bad.yaml', { type: 'application/yaml' }))
  expect(await within(dlg).findByRole('alert')).toHaveTextContent('Not a valid Linkr file')
  expect(within(dlg).getByRole('button', { name: 'Import' })).toBeOff()
})

test('HTML without a bookmark list is refused with a specific reason', async () => {
  const { user, dlg } = await openImport()
  await user.upload(fileInput(), new File(['<html><body>hi</body></html>'], 'page.html', { type: 'text/html' }))
  expect(await within(dlg).findByRole('alert')).toHaveTextContent('no <DL> list found')
})

test('090: export defaults to Linkr YAML, the full backup', async () => {
  const user = userEvent.setup()
  render(<ExportDialog open onClose={() => {}} />)
  expect(screen.getByRole('radio', { name: 'Linkr YAML' })).toBeChecked()
  expect(screen.getByText(/Links and groups only; no notes, Trash or settings/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Download' }))
  expect(vi.mocked(downloadText).mock.calls[0][0]).toBe('linkr-2026-12-05.yaml')
})

test('P2-073: export has Cancel before the primary Download, as the other dialogs', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<ExportDialog open onClose={onClose} />)
  const names = screen.getAllByRole('button').map((b) => b.textContent)
  expect(names.indexOf('Cancel')).toBeGreaterThan(-1)
  expect(names.indexOf('Cancel')).toBeLessThan(names.indexOf('Download'))
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(onClose).toHaveBeenCalled()
  expect(downloadText).not.toHaveBeenCalled()
})

test('export downloads HTML and JSON', async () => {
  const user = userEvent.setup()
  render(<ExportDialog open onClose={() => {}} />)
  await user.click(screen.getByRole('radio', { name: 'Browser bookmarks (HTML)' }))
  await user.click(screen.getByRole('button', { name: 'Download' }))
  const [name, text, mime] = vi.mocked(downloadText).mock.calls[0]
  expect(name).toBe('linkr-2026-12-05.html')
  expect(text.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>')).toBe(true)
  expect(mime).toBe('text/html')
  await user.click(screen.getByRole('radio', { name: 'JSON' }))
  await user.click(screen.getByRole('button', { name: 'Download' }))
  const [jname, json, jmime] = vi.mocked(downloadText).mock.calls[1]
  expect(jname).toBe('linkr-2026-12-05.json')
  expect(JSON.parse(json).version).toBe(FORMAT_VERSION)
  expect(jmime).toBe('application/json')
})

test('export scope offers the current group for HTML only', async () => {
  const user = userEvent.setup()
  const g = SAMPLE.groups[0]
  render(<ExportDialog open onClose={() => {}} groupId={g.id} />)
  await user.click(screen.getByRole('radio', { name: 'Browser bookmarks (HTML)' }))
  await user.click(screen.getByRole('radio', { name: `Current group “${g.name}”` }))
  await user.click(screen.getByRole('button', { name: 'Download' }))
  const text = vi.mocked(downloadText).mock.calls[0][1]
  expect(text).toContain(`>${g.name}</H3>`)
  expect(text).not.toContain(`>${SAMPLE.groups[1].name}</H3>`)
  await user.click(screen.getByRole('radio', { name: 'Linkr YAML' }))
  expect(screen.queryByRole('radio', { name: /Current group/ })).not.toBeInTheDocument()
})

test('Welcome: Import bookmarks starts fresh, then opens Import', async () => {
  vi.useRealTimers()
  await clear()
  const user = userEvent.setup()
  render(<App />)
  const welcome = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  const row = within(welcome).getByRole('button', { name: /Import bookmarks/ })
  expect(row).not.toBeOff()
  expect(welcome).not.toHaveTextContent('Coming in the next update')
  await user.click(row)
  const dlg = await screen.findByRole('dialog', { name: 'Import bookmarks' })
  await user.upload(fileInput(), new File([FIXTURE], 'b.html', { type: 'text/html' }))
  expect(await within(dlg).findByRole('status', { name: 'Import preview' })).toHaveTextContent('Your new library lives in this browser.')
})

test('a file over 20 MB is refused before it is read', async () => {
  const { user, dlg } = await openImport()
  const big = new File(['x'], 'huge.html', { type: 'text/html' })
  Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 })
  const text = vi.spyOn(big, 'text')
  await user.upload(fileInput(), big)
  expect(await within(dlg).findByRole('alert')).toHaveTextContent('larger than 20 MB')
  expect(text).not.toHaveBeenCalled()
  expect(within(dlg).getByRole('button', { name: 'Import' })).toBeOff()
})

test('preview omits zero counts and separates unusable entries', async () => {
  act(() => useLibrary.getState().load(emptyCollection()))
  const { user, dlg } = await openImport()
  const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><A HREF="https://a.com">a</A><DT><A HREF="">blank</A><DT><A HREF="javascript:x">j</A></DL><p>'
  await user.upload(fileInput(), new File([html], 'b.html', { type: 'text/html' }))
  const status = await within(dlg).findByRole('status', { name: 'Import preview' })
  expect(status).toHaveTextContent('1 unsafe link will be skipped')
  expect(status).toHaveTextContent('1 entry without a usable link skipped')
  expect(status).not.toHaveTextContent('duplicate')
})

test('Welcome: opening a file over 20 MB is refused with the same message', async () => {
  vi.useRealTimers()
  await clear()
  const user = userEvent.setup()
  render(<App />)
  const welcome = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await startAt(user, welcome, 'Local', KIND_LABEL.file)
  const big = new File(['x'], 'huge.yaml', { type: 'application/yaml' })
  Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 })
  await user.upload(fileInput(), big)
  expect(await within(welcome).findByRole('alert')).toHaveTextContent('larger than 20 MB')
})

test('phone search: Escape folds the field and keeps the query', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('520px'), addEventListener() {}, removeEventListener() {} }))
  const user = userEvent.setup()
  render(<Shell />)
  const box = screen.getByRole('searchbox', { name: 'Search' })
  await user.click(box)
  await user.keyboard('rust{Escape}')
  expect(box).not.toHaveFocus()
  expect(box).toHaveValue('rust')
  vi.unstubAllGlobals()
})

function withShorts() {
  const c = emptyCollection()
  const l = (id: string, url: string, short?: string) => ({ id, url, title: id, added: '', updated: '', ...(short ? { short } : {}) })
  c.groups = [{ id: 'g1', name: 'G', added: '', updated: '', groups: [], links: [l('l1', 'https://a.com', 'aa'), l('l2', 'https://b.com', 'bb'), l('l3', 'https://x.com'), l('l4', 'https://y.com')] }]
  act(() => useLibrary.getState().load(c))
  return c
}

test('Keep both: preview counts the shortnames that clash', async () => {
  const c = withShorts()
  const { user, dlg } = await openImport()
  await user.upload(fileInput(), new File([serializeCollection(c)], 'lib.yaml', { type: 'application/yaml' }))
  const status = await within(dlg).findByRole('status', { name: 'Import preview' })
  expect(status).not.toHaveTextContent('shortname')
  await user.click(within(dlg).getByRole('radio', { name: 'Keep both' }))
  expect(status).toHaveTextContent('4 links in 1 group') // YAML has groups; "folders" only for a browser file
  expect(status).toHaveTextContent('4 duplicates added as second copies')
  expect(status).toHaveTextContent('2 shortnames already in use will be dropped')
})

test('Merge: an incoming shortname taken elsewhere is counted as dropped', async () => {
  withShorts()
  const { user, dlg } = await openImport()
  const html = '<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><A HREF="https://x.com" SHORTCUTURL="aa">x</A></DL><p>'
  await user.upload(fileInput(), new File([html], 'b.html', { type: 'text/html' }))
  const status = await within(dlg).findByRole('status', { name: 'Import preview' })
  expect(status).not.toHaveTextContent('shortname')
  await user.click(within(dlg).getByRole('radio', { name: 'Merge' }))
  expect(status).toHaveTextContent('1 duplicate merged')
  expect(status).toHaveTextContent('1 shortname already in use will be dropped')
})

test('export: encrypted source gets a warning; Trash alone still exports as YAML', async () => {
  const c = emptyCollection()
  c.trash = [{ item: { id: 'l1', url: 'https://a.com', title: 'a', added: '', updated: '' }, from: 'g1', deleted: '2026-12-01T00:00:00Z' }]
  act(() => {
    useLibrary.getState().load(c)
    useSources.setState({ sources: [{ id: 's1', name: 'Gist', kind: 'idb', encrypted: true }], activeId: 's1' })
  })
  const user = userEvent.setup()
  render(<ExportDialog open onClose={() => {}} />)
  expect(screen.getByText('Your library is encrypted; this export is not.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Download' })).not.toBeOff() // YAML by default (R10): Trash alone exports
  await user.click(screen.getByRole('radio', { name: 'Browser bookmarks (HTML)' }))
  expect(screen.getByRole('button', { name: 'Download' })).toBeOff()
  await user.click(screen.getByRole('radio', { name: 'Linkr YAML' }))
  expect(screen.getByRole('button', { name: 'Download' })).not.toBeOff()
  act(() => useSources.setState({ sources: [], activeId: null }))
})

test('minor: the preview says groups for a Linkr file and folders only for a browser bookmarks file', async () => {
  const { previewParts } = await import('./importPreview')
  const p = { s: { added: 2 }, dups: 0, folders: 3, unsafe: 0, unusable: 0 } as unknown as Parameters<typeof previewParts>[0]
  expect(previewParts(p, 'skip')[0]).toBe('2 links in 3 groups')
  expect(previewParts({ ...p, html: true }, 'skip')[0]).toBe('2 links in 3 folders')
})
