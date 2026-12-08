import { navigate } from '../app/route'
import { emptyCollection } from '../model/types'
import { NEED_PASSPHRASE } from '../storage/sources'
import { setProbe } from '../storage/unsaved'
import { seedConflicts } from '../storage/sync'
import { goTo, startTour } from '../ui/tour/tourStore'
import { openPalette } from '../ui/usePalette'
import { showUpdate } from '../ui/updateNotice'
import { BOTH, G, L, def, edit, fakeSource, fresh, lib, show } from './state'
import { dialog, press, type as typeInto, until } from './dom'

const sources = async (kind?: RegExp) => {
  await press('Sources')
  if (!kind) return
  await press('Add a source')
  await press(kind)
  await press('Continue')
}

const status = (s: Parameters<typeof fakeSource>[0], message = '') => () => fakeSource(s, message)

/** Open all links of Dev; `ask` makes more links than the limit, `block` makes the browser refuse the tabs. */
async function openAll(limit: number, block: boolean) {
  edit((d) => void (d.settings.openTabsConfirmAbove = limit))
  if (block) window.open = () => null
  show(G.dev)
  await press(/^Open all/)
}

/** A route page: wait for its content, so the shot is not taken mid-switch. */
const page = (hash: string, ready: string) => async () => {
  navigate(hash)
  await until(`page ${hash}`, () => document.querySelector(ready))
}
const help = (topic: string) => page(`#/help${topic && '/' + topic}`, '.help-page, .help-panel')

export const sync = [
  def('sources', BOTH, async () => (fakeSource(), await sources())),
  def('source-github', BOTH, () => sources(/GitHub repo file/)),
  def('source-gitlab', BOTH, () => sources(/GitLab repo file/)),
  // a locked library has nothing decoded yet: an empty, read-only store behind the dialog, as openSource leaves it (P2-040)
  def('passphrase', BOTH, async () => (lib().load(emptyCollection(), true), fakeSource('locked', NEED_PASSPHRASE, { encrypted: true }), void (await dialog()))),
  def('conflict', BOTH, async () => {
    fakeSource('saved')
    seedConflicts([
      { key: `${L.rustStd}.title`, id: L.rustStd, kind: 'field', field: 'title', mine: 'Rust std docs', theirs: 'Rust standard library' },
      { key: `${L.github}.tags`, id: L.github, kind: 'field', field: 'tags', mine: ['dev/rust'], theirs: ['dev/rust', 'work'] },
      { key: `${L.rustStd}.del`, id: L.rustStd, kind: 'delete-edit', mine: { title: 'Rust std docs' }, theirs: null },
    ])
    lib().setStatus('conflict', '3 conflicts')
    await dialog()
  }),
  def('status-saving', BOTH, status('saving')),
  def('status-offline', BOTH, status('offline', 'Network unreachable')),
  def('status-error', BOTH, () => {
    // a failed save: edits the source doesn't hold yet (the banner says "Couldn't save" only then)
    setProbe(() => ({ ready: true, canWrite: true, dirty: true, download: false, draftLost: false, keepCache: false, locked: false }))
    fakeSource('error', 'The source refused the write')
  }),
  def('read-only', BOTH, () => (fakeSource('saved'), lib().load(fresh(), true))),
  def('popup-guide', BOTH, async () => (await openAll(200, true), void (await dialog()))),
  def('open-tabs-confirm', BOTH, async () => (await openAll(1, false), void (await dialog()))),
  def('update-available', BOTH, () => void showUpdate(() => {})),
  def('setup-page', BOTH, page('#/setup', '#setup-save')),
  def('go-miss', BOTH, () => openPalette('zzzz')),
  def('add-page', BOTH, async () => {
    fakeSource('saved')
    navigate('#/add?url=https%3A%2F%2Fexample.com%2Farticle&title=An%20article%20worth%20keeping')
    await dialog()
  }),
  // the bookmarklet sends desc and icon too: the Save this page form
  def('add-page-bookmarklet', BOTH, async () => {
    fakeSource('saved')
    navigate(`#/add?url=https%3A%2F%2Fexample.com%2Farticle&title=An%20article%20worth%20keeping&desc=A%20short%20description%20from%20the%20page&icon=https%3A%2F%2Fexample.com%2Ffavicon.png`)
    await dialog()
  }),
  def('tour-start', BOTH, async () => (startTour(), void (await until('the tour card', () => document.querySelector('[data-tour-card]'))))),
  def('tour-mid', BOTH, async () => (startTour(), goTo(4), void (await until('tour step 5', () => /5 of 10/.test(document.querySelector('[data-tour-card]')?.textContent ?? ''))))),
  def('help-index', BOTH, help('')),
  def('help-yaml-schema', BOTH, help('yaml-schema')),
  def('help-github', BOTH, help('storage-github')),
  def('help-gitlab', BOTH, help('storage-gitlab')),
  // the side nav beside a topic: in the panel over the library, and on the full page
  def('help-panel', BOTH, help('views')),
  def('help-page', BOTH, page('#/help/storage-github?page', '.help-layout .help-nav')),
  def('help-search', BOTH, async () => (await help('views')(), await typeInto('Search help', 'token'))),
]
