import { addGroup, findGroup } from '../model/tree'
import { emptyCollection, type Collection, type Link } from '../model/types'
import { trashItem } from '../model/trash'
import { rememberView, type ViewId } from '../views/registry'
import { useSelection } from '../ui/selection/store'
import { useSources } from '../storage/connect'
import { requestWelcome } from '../ui/welcomeRequest'
import { moveTo } from './surfaces.edit'
import { BOTH, MOBILE, G, L, def, edit, fakeSource, fresh, lib, show } from './state'
import { find, press, reveal, tick, topBar, type as typeInto, until } from './dom'

const view = (v: ViewId) => edit((d) => rememberView(d, v))
const layout = (l: Record<string, string>) => edit((d) => void (d.settings.theme = { ...d.settings.theme, layout: l }))

/** Welcome, then Remote and a storage kind's Connect step. */
async function welcomeConnect(kind: RegExp) {
  requestWelcome()
  await press(/^Remote/)
  await press(kind)
  await press('Continue')
}

/** 10,000 links in one group: only the visible rows should render. */
function bigLibrary(v: 'table' | 'cards' = 'table'): Collection {
  const c = emptyCollection()
  const links: Link[] = Array.from({ length: 10_000 }, (_, i) => ({
    id: `l_${i.toString(36).padStart(8, '0')}`,
    url: `https://example.com/page/${i}`,
    title: `Page ${i}`,
    added: '2026-03-02T10:00:00.000Z',
    updated: '2026-03-02T10:00:00.000Z',
    tags: i % 7 === 0 ? ['dev/rust'] : undefined,
  }))
  const id = addGroup(c, null, 'Everything')
  c.groups[0].links = links
  if (v === 'cards') {
    // spacious cards show every field: a few links carry the longest of each, to see nothing is cut
    c.settings.theme = { layout: { density: 'spacious' } }
    const long = 'A long line that wraps over several lines of a card '.repeat(6)
    for (const i of [3, 3000, 9999]) Object.assign(links[i], { title: long, desc: long, notes: long, short: 'sh', pinned: true, tags: ['alpha', 'beta', 'gamma', 'delta'] })
  }
  rememberView(c, v)
  show(id)
  return c
}

export const library = [
  def('welcome', BOTH, async () => {
    requestWelcome()
    await until('Welcome', () => find(/^Local/))
  }),
  def('welcome-gist', BOTH, () => welcomeConnect(/GitHub Gist/)),
  def('welcome-url', BOTH, () => welcomeConnect(/^URL/)),
  def('welcome-open-existing', BOTH, async () => {
    requestWelcome()
    // the row's button has focus: the surface is about opening a file you already have
    const btn = await until('the open-existing button', () => document.querySelector<HTMLElement>('.welcome-open .btn'))
    reveal(btn)
    btn.focus()
  }),
  // cards-list: the default Cards view; cards-tiles: icon-style cards at spacious density
  def('cards-list', BOTH, () => show(G.dev)),
  // cards-long: every other card has a title and description longer than the card holds, some without tags (the
  // footer and its actions must stay whole: scripts/check-tile-footer.mjs)
  def('cards-long', BOTH, () => {
    edit((d) => {
      findGroup(d, G.dev)?.links.forEach((l, i) => {
        if (i % 2) return
        l.title = '21st MCP — UI Components for AI Agents, a title long enough to wrap past two lines of a card'
        l.desc = 'Connect Cursor, Claude Code, Windsurf, or any MCP client to the registry: a description long enough to clamp at every density.'
        if (i % 4) l.tags = undefined
      })
    })
    show(G.dev)
  }),
  def('cards-tiles', BOTH, () => (show(G.dev), layout({ cardStyle: 'icon', density: 'spacious' }))),
  def('view-table', BOTH, () => (show(G.dev), view('table'))),
  // view ids are swapped from their labels: `start` is labelled "Columns", `miller` is labelled "Start"
  def('view-start', BOTH, () => view('start')),
  def('view-miller', BOTH, () => view('miller')),
  def('columns-sections', BOTH, () => (show(G.dev), view('start'))),
  def('lens-domain', BOTH, async () => (show(G.dev), await typeInto('Group by', 'domain'))),
  def('lens-tag', BOTH, async () => (show(G.dev), await typeInto('Group by', 'tag'))),
  def('detail-link', BOTH, () => show(G.dev, L.rustStd)),
  // a subgroup selected: the group panel (stats of that group), not the library's
  def('detail-group', BOTH, () => show(G.rust)),
  def('empty-library', BOTH, () => lib().load(emptyCollection())),
  def('empty-group', BOTH, () => {
    const c = fresh()
    const id = addGroup(c, null, 'Reading list')
    lib().load(c)
    show(id)
  }),
  // Dev holds an archived link the list hides: the footer's Show archived is the subject
  def('archived-hidden', BOTH, async () => {
    show(G.dev)
    const btn = await until('Show archived', () => find('Show archived'))
    reveal(btn)
    btn.focus()
  }),
  def('loading', BOTH, () => {
    fakeSource('idle')
    lib().load(fresh(), true)
    useSources.setState({ sample: true })
  }),
  def('mobile-drawer', MOBILE, async () => (await press('Show groups'), void (await until('the open drawer', () => document.querySelector('.top .menu[aria-expanded=true]'))))),
  def('mobile-move-to', MOBILE, moveTo),
  def('table-10k', BOTH, async () => {
    lib().load(bigLibrary())
    await until('table rows', () => document.querySelector('tbody tr'))
  }),
  def('cards-10k', BOTH, async () => {
    lib().load(bigLibrary('cards'))
    await until('cards', () => document.querySelector('.tile'))
  }),
  // Opening a group plays the title's flap; the shot is taken mid-flight (needs motion on: scripts/shots.mjs)
  def('title-flap', BOTH, async () => {
    show(G.pinned)
    await tick(700) // a switch within RAPID_MS of the last lands still
    show(G.dev)
    await tick(60)
    // only the title's time-based animations: scroll-driven ones (nav fade) cannot be seeked
    const title = document.querySelector('.mh')?.getAnimations?.({ subtree: true }) ?? []
    for (const a of title.filter((x) => typeof DocumentTimeline === 'undefined' || x.timeline instanceof DocumentTimeline)) {
      a.pause()
      a.currentTime = 260
    }
  }),
  def('demo-chip', BOTH, () => show(G.dev)),
  def('bulk-bar', BOTH, async () => {
    show(G.dev)
    await tick(100)
    const ids = ['l_00000002', 'l_00000003', 'l_00000004']
    useSelection.setState({ ids: new Set(ids), anchor: ids[0] })
    await until('the bulk bar', () => document.querySelector('.bulk'))
  }),
  def('trash', BOTH, async () => {
    edit((d) => (trashItem(d, L.github), trashItem(d, 'g_00000005')))
    await press('Library', topBar()).then(() => press('Trash'))
  }),
  def('trash-empty', BOTH, async () => void (await press('Library', topBar()).then(() => press('Trash')))),
]
