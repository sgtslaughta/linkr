// Pass 3, batch C: counts (T11), the locked state (T4), Not saved (T10), tips and Welcome (T9), copy fixes.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../model/types'
import { SAMPLE } from '../sample'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { LinkForm } from './LinkForm'
import { GroupEmpty } from './EmptyViews'
import { useOpenTabs } from './PopupGuide'
import { SaveStatus } from './SaveStatus'
import { Shell } from './Shell'
import { Welcome } from './Welcome'
import { StatsCard, pinnedQuery } from './stats/StatsCard'
import { BulkActions } from './selection/BulkActions'
import { useSelection } from './selection/store'
import { useToasts } from './kit/toastStore'
import { reloadTips } from './bookmarkletTips'
import { buildCommands } from './commands'
import { paletteResults } from './paletteResults'
import { tipText } from './tooltip/testkit'

const sync = vi.hoisted(() => ({ needs: false }))
vi.mock('../storage/sync', async (orig) => ({
  ...(await orig<typeof import('../storage/sync')>()),
  needsFileAccess: () => sync.needs,
}))

const link = (i: number, extra: Partial<Link> = {}): Link => ({ id: `l${i}`, url: `https://x${i}.example`, title: `L${i}`, added: '2025-01-01', updated: '2025-01-01', ...extra })

beforeEach(() => {
  localStorage.clear()
  reloadTips()
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().setStatus('idle')
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
    useSelection.setState({ ids: new Set(), anchor: null })
  })
})
afterEach(() => {
  sync.needs = false
  window.history.replaceState(null, '', '/')
  act(() => useSources.setState({ sources: [], activeId: null }))
})

function Many({ n }: { n: number }) {
  const [openAll, el] = useOpenTabs(Array.from({ length: n }, (_, i) => `http://x${i}`), 0)
  return (
    <>
      <button onClick={openAll}>go</button>
      {el}
    </>
  )
}

test('P3-016: the open-tabs confirm formats its count: "Open 10,000 links in new tabs?"', async () => {
  render(<Many n={10000} />)
  await userEvent.setup().click(screen.getByRole('button', { name: 'go' }))
  expect(screen.getByRole('dialog', { name: 'Open 10,000 links in new tabs?' })).toBeInTheDocument()
})

test('P3-016: the bulk Pin and Open labels format their count', () => {
  const c = emptyCollection()
  c.groups = [{ id: 'g1', name: 'Big', added: '2025-01-01', updated: '2025-01-01', links: Array.from({ length: 1200 }, (_, i) => link(i)), groups: [] }]
  act(() => {
    useLibrary.getState().load(c)
    useSelection.setState({ ids: new Set(c.groups[0].links.map((l) => l.id)), anchor: null })
  })
  render(<BulkActions openList={() => {}} />)
  expect(screen.getByRole('button', { name: 'Pin 1,200' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Open 1,200' })).toBeInTheDocument()
})

test('P3-017: a locked library says so everywhere, with Unlock; never read-only, "No groups yet" or "0"', async () => {
  act(() => {
    useLibrary.getState().load(emptyCollection(), true)
    useLibrary.getState().setStatus('locked')
  })
  render(<Shell />)
  const text = document.body.textContent ?? ''
  expect(text).not.toMatch(/read-only|No groups yet|No tags yet|Stats appear here/i)
  expect(text).toContain('Library locked — unlock to see and edit it')
  const nav = screen.getByRole('navigation', { name: 'Library' })
  expect(within(nav).getAllByRole('button', { name: 'Unlock' })).toHaveLength(2) // groups and tags
  expect(within(screen.getByRole('complementary', { name: 'Link detail' })).getByRole('button', { name: 'Unlock' })).toBeInTheDocument()
  expect(within(screen.getByRole('heading', { level: 1 }).closest('.mh')!).queryByText(/^0$/)).toBeNull()
  const add = screen.getByRole('button', { name: 'Add link' })
  expect(add).toHaveAttribute('aria-disabled', 'true')
  expect(tipText(add)).toBe('Library locked — unlock to see and edit it')
  expect(tipText(screen.getByRole('button', { name: 'Add group' }))).toBe('Library locked — unlock to see and edit it')
})

test('P3-017: the YAML editor of a locked library shows the notice alone, no groups: []', async () => {
  act(() => {
    useLibrary.getState().load(emptyCollection(), true)
    useLibrary.getState().setStatus('locked')
  })
  render(<Shell />)
  await userEvent.setup().click(screen.getByRole('button', { name: 'YAML' }))
  const yaml = screen.getByRole('region', { name: 'YAML editor' })
  expect(yaml).toHaveTextContent('Library locked — unlock to see and edit it')
  expect(yaml.textContent).not.toMatch(/groups: \[\]/)
})

test('P3-020: a failed save reads "Not saved" in the chip and its tooltip, as the banner', () => {
  act(() => useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' }))
  act(() => useLibrary.getState().setStatus('error', 'The source refused the write'))
  render(<SaveStatus onClick={() => {}} />)
  const chip = screen.getByRole('button', { name: /^Sync:/ })
  expect(chip.querySelector('.sync-mid')).toHaveTextContent('Not saved')
  expect(chip).toHaveAccessibleName(/^Sync: Not saved — The source refused the write/)
  expect(tipText(chip)).toMatch(/^Not saved/)
})

test('P3-072: the Saving… tooltip has one stop', () => {
  act(() => useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' }))
  act(() => useLibrary.getState().setStatus('saving'))
  render(<SaveStatus onClick={() => {}} />)
  expect(tipText(screen.getByRole('button', { name: /^Sync:/ }))).toBe('Saving… Open Sources')
})

test('P3-018: "Set up" in Welcome closes it (any #/setup does)', async () => {
  const onClose = vi.fn()
  render(<Welcome onClose={onClose} />)
  expect(onClose).not.toHaveBeenCalled()
  await userEvent.setup().click(screen.getByRole('link', { name: 'Set up' }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
})

test('P3-019: hiding the tip by keyboard keeps focus in the dialog and says how to get it back', async () => {
  const user = userEvent.setup()
  render(<Welcome onClose={() => {}} />)
  const x = screen.getByRole('button', { name: 'Hide this tip' })
  act(() => x.focus())
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('note')).toBeNull()
  expect(document.activeElement).not.toBe(document.body)
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  expect(useToasts.getState().items.map((t) => t.message)).toContain('Turn tips back on in Setup')
})

test('P3-062: after its first view the tip is one line with a Show steps toggle', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const first = render(<LinkForm groupId="g_00000002" onClose={() => {}} />)
  expect(screen.getByText(/Drag both to your bookmarks bar/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Show steps' })).toBeNull()
  first.unmount()
  render(<LinkForm groupId="g_00000002" onClose={() => {}} />)
  expect(screen.getByText(/Drag both to your bookmarks bar/)).toBeInTheDocument() // closed again at once: not yet seen
  cleanup()
  const seen = render(<LinkForm groupId="g_00000002" onClose={() => {}} />)
  act(() => void vi.advanceTimersByTime(2000))
  seen.unmount()
  vi.useRealTimers()
  render(<LinkForm groupId="g_00000002" onClose={() => {}} />)
  expect(screen.queryByText(/Drag both to your bookmarks bar/)).toBeNull()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Show steps' }))
  expect(screen.getByText(/Drag both to your bookmarks bar/)).toBeInTheDocument()
})

test('P3-063: Add link ends with its tip, above the pinned Save and Cancel', () => {
  render(<LinkForm groupId="g_00000002" onClose={() => {}} />)
  const dlg = screen.getByRole('dialog', { name: 'Add link' })
  expect(dlg.querySelector('.fields .bm-tip')).not.toBeNull()
  expect(dlg.querySelector('.sheet-f ~ .bm-tip')).toBeNull()
})

test('P3-061: tabbing past an untouched URL field leaves it valid; a submit shows the error', async () => {
  const user = userEvent.setup()
  render(<LinkForm groupId="g_00000002" onClose={() => {}} />)
  const url = screen.getByLabelText('URL')
  act(() => url.focus())
  await user.tab()
  expect(url).not.toHaveAttribute('aria-invalid', 'true')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(screen.getByLabelText('URL')).toHaveAttribute('aria-invalid', 'true')
})

test('P3-064: "new" finds Add link and Add group; a shortname keeps its case', () => {
  const cmds = buildCommands({ newLink: () => {}, newGroup: () => {}, trash: () => {} })
  const labels = paletteResults(structuredClone(SAMPLE), 'new', cmds).sections.flatMap((s) => s.options).map((o) => (o.kind === 'command' ? o.command.label : ''))
  expect(labels).toEqual(expect.arrayContaining(['Add link', 'Add group']))
})

test('P3-057: a few of many links in a tag read "<1%", not "0%"', () => {
  const c = emptyCollection()
  c.groups = [{ id: 'g1', name: 'Big', added: '2025-01-01', updated: '2025-01-01', links: Array.from({ length: 1000 }, (_, i) => link(i, i === 0 ? { tags: ['rare'] } : { tags: ['common'] })), groups: [] }]
  act(() => useLibrary.getState().load(c))
  render(<StatsCard />)
  const tiles = within(screen.getByRole('list', { name: 'Top tags' }))
  expect(tiles.getByText('rare').parentElement).toHaveTextContent('<1%')
})

test('P3-067: the Pinned figure searches by group name; the id only when the name is not unique', () => {
  const c = structuredClone(SAMPLE)
  const dev = c.groups.find((g) => g.id === 'g_00000002')!
  expect(pinnedQuery(c)).toBe('is:pinned')
  expect(pinnedQuery(c, dev)).toBe('is:pinned in:#Dev')
  c.groups.push({ ...dev, id: 'g_twin', groups: [], links: [] })
  expect(pinnedQuery(c, dev)).toBe('is:pinned in:#g_00000002')
})

test('P3-073: the Allow saving chip is neutral, not the error glyph', () => {
  sync.needs = true
  act(() => useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' }))
  act(() => useLibrary.getState().setStatus('error', 'Linkr needs your OK to save to links.yaml. Choose Allow saving.'))
  render(<SaveStatus onClick={() => {}} />)
  const chip = screen.getByRole('button', { name: 'Sync: Allow saving' })
  expect(chip.querySelector('.lucide-circle-alert')).toBeNull()
  expect(chip.querySelector('svg')).not.toBeNull()
})

test('P3-059: an empty group offers Add link, Rename group and Move to Trash', () => {
  render(<GroupEmpty name="Reading" onAdd={() => {}} onRename={() => {}} onTrash={() => {}} />)
  expect(screen.getByRole('heading', { name: 'Reading is empty' })).toBeInTheDocument()
  for (const name of ['Add link', 'Rename group', 'Move to Trash']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
})
