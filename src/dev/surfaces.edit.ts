import { EditorView } from '@uiw/react-codemirror'
import { useUi } from '../store/ui'
import { openFillMissing } from '../ui/FillMissingDialog'
import { openPalette } from '../ui/usePalette'
import { BOTH, G, L, def, edit, show } from './state'
import { dialog, keyUntil, openPanelSection, press, tick, type as typeInto, until } from './dom'

const openDlg = (id: 'import' | 'export' | 'autogroup' | 'keyboard') => () => void useUi.getState().openDialog(id)
const search = (q: string) => async () => (show(G.dev), await typeInto('Search', q))
const smart = (query: string) => async () => {
  edit((d) => void d.settings.smart.push({ id: 's_demo', name: 'Smart demo', query }))
  show(G.dev)
  await typeInto('Search', query)
}

const BOOKMARKS = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><H3>Reading</H3><DL><p>
<DT><A HREF="https://github.com/">GitHub</A>
<DT><A HREF="https://news.ycombinator.com/">Hacker News</A>
<DT><A HREF="https://example.org/new">Something new</A>
</DL><p></DL><p>`

async function importFile() {
  useUi.getState().openDialog('import')
  const input = await until('the file input', () => document.querySelector<HTMLInputElement>('dialog[open] input[type=file]'))
  const file = new File([BOOKMARKS], 'bookmarks.html', { type: 'text/html' })
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await until('the duplicate choices', () => document.querySelector('input[name="imp-dup"]'))
}

async function yamlError() {
  await press(/^YAML/)
  const dom = await until('the YAML editor', () => document.querySelector<HTMLElement>('.yaml .cm-editor'))
  const view = EditorView.findFromDOM(dom)
  if (!view) throw new Error('not found: the YAML editor view')
  view.focus()
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: 'version: 1\ngroups: [oops' } })
  await until('the YAML error', () => document.querySelector('.yaml-err'))
}

/** The Move to menu for a selected link (the m key). */
export async function moveTo() {
  show(G.dev, L.rustStd)
  await keyUntil('m', 'the Move dialog', () => document.querySelector('dialog[open].move'))
}

/** Dev on screen first: `e` edits the shown group, which must be Dev and not the last one. */
async function editDev() {
  show(G.dev)
  await until('the Dev heading', () => [...document.querySelectorAll('h1')].find((h) => h.textContent?.includes('Dev')))
  const form = await keyUntil('e', 'the group form', () => document.querySelector<HTMLElement>('.sheet[role=dialog], dialog[open]'))
  await until('the form for Dev', () => form.querySelector<HTMLInputElement>('input')?.value === 'Dev')
}

export const edits = [
  def('link-add', BOTH, async () => (show(G.dev), await press('Add link'), void (await dialog()))),
  def('link-errors', BOTH, async () => {
    show(G.dev)
    await press('Add link')
    await typeInto('URL', 'htp:/not a url')
    await typeInto('Short name', 'gh') // already taken by GitHub ("Shortname" matches too)
    await typeInto('Tags', 'ok, bad tag!')
    ;(document.activeElement as HTMLElement | null)?.blur() // the tag error shows on blur
    await tick(100)
  }),
  def('group-edit', BOTH, editDev),
  def('group-appearance', BOTH, async () => {
    await editDev()
    await openPanelSection('Group appearance')
  }),
  def('yaml-editor', BOTH, async () => (await press(/^YAML/), void (await until('the YAML editor', () => document.querySelector('.yaml'))))),
  def('yaml-error', BOTH, yamlError),
  def('move-to', BOTH, moveTo),
  def('undo-toast', BOTH, async () => {
    show(G.dev, L.rustStd)
    await keyUntil('Delete', 'the Trash toast', () => [...document.querySelectorAll('.toast')].some((t) => t.textContent?.includes('to Trash')))
  }),
  def('palette', BOTH, () => openPalette('')),
  def('palette-commands', BOTH, () => openPalette('new')),
  def('search-results', BOTH, search('rust')),
  def('search-empty', BOTH, search('zzzzqq')),
  def('filter-chips', BOTH, search('tag:dev/rust type:docs')),
  def('smart-collection', BOTH, smart('tag:dev/rust type:docs')),
  def('smart-empty', BOTH, smart('tag:nothing-has-this')),
  def('keyboard-map', BOTH, openDlg('keyboard')),
  def('import', BOTH, openDlg('import')),
  def('import-dedup', BOTH, importFile),
  def('export', BOTH, openDlg('export')),
  def('autogroup', BOTH, () => (show(G.dev), openDlg('autogroup')())),
  def('autogroup-empty', BOTH, () => (show(G.pinned), openDlg('autogroup')())),
  def('fill-missing', BOTH, () => openFillMissing()),
]

