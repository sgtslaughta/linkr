import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SaveStatus } from './SaveStatus'
import { LoadingRows } from './LoadingRows'
import { loadSample } from './EmptyViews'
import { SAMPLE } from '../sample'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { useSources } from '../storage/connect'
import { useUi } from '../store/ui'
import * as connect from '../storage/connect'
import { YamlEditor } from './YamlEditor'
import { useToasts } from './kit/toast'

const GAMES = 'g_00000006'
const DEV = 'g_00000002'

const load = (c = structuredClone(SAMPLE), groupId: string | null = null) =>
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId, linkId: null })
    useUi.setState({ dialog: null })
  })

beforeEach(() => load())

const box = () => screen.getByRole('searchbox', { name: 'Search' })
const main = () => screen.getByRole('main')
const empty = () => within(main().querySelector<HTMLElement>('.empty-state')!)

test('empty library offers three starts; Load demo links fills it', async () => {
  const user = userEvent.setup()
  load(emptyCollection())
  render(<Shell />)
  expect(screen.getByRole('heading', { name: 'No links yet' })).toBeInTheDocument()
  expect(screen.getByText('Add your first link, import your bookmarks, or load the demo links.')).toBeInTheDocument()
  expect(empty().getByRole('button', { name: 'Add link' })).not.toBeOff()
  expect(empty().getByRole('button', { name: 'Import bookmarks' })).not.toBeOff()
  expect(empty().getByRole('button', { name: 'Help: Getting started' })).toBeInTheDocument()
  await user.click(empty().getByRole('button', { name: 'Load demo links' }))
  expect(useLibrary.getState().collection.groups.map((g) => g.name)).toEqual(SAMPLE.groups.map((g) => g.name))
  expect(screen.queryByText('No links yet')).toBeNull()
})

test('Import bookmarks opens the import dialog; Add link opens the form', async () => {
  const user = userEvent.setup()
  load(emptyCollection())
  render(<Shell />)
  await user.click(empty().getByRole('button', { name: 'Add link' }))
  expect(await screen.findByRole('dialog', { name: 'Save link' })).toBeInTheDocument() // no group yet: an Inbox is made on save
  await user.keyboard('{Escape}')
  await user.click(empty().getByRole('button', { name: 'Import bookmarks' }))
  expect(useUi.getState().dialog?.id).toBe('import')
})

test('Load sample never replaces a library that has groups', () => {
  load()
  const before = useLibrary.getState().collection
  act(() => loadSample())
  expect(useLibrary.getState().collection).toBe(before)
})

test('an emptied group says so and offers Add link', async () => {
  const user = userEvent.setup()
  const c = structuredClone(SAMPLE)
  c.groups.find((g) => g.id === GAMES)!.links = []
  load(c, GAMES)
  render(<Shell />)
  expect(screen.getByRole('heading', { name: 'Games is empty' })).toBeInTheDocument()
  expect(screen.getByText('Drag links here or add one.')).toBeInTheDocument()
  // 047: the empty state carries Add link; the header doesn't repeat it, nor offer Auto-group on nothing
  expect(within(main()).getAllByRole('button', { name: /Add link/ })).toHaveLength(1)
  expect(screen.queryByRole('button', { name: 'Auto-group' })).toBeNull()
  await user.click(empty().getByRole('button', { name: 'Add link' }))
  expect(await screen.findByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})

test('a group whose links are all in subgroups is not empty: counts them and lists the subgroups', () => {
  const c = structuredClone(SAMPLE)
  const dev = c.groups.flatMap((g) => [g, ...g.groups]).find((g) => g.id === DEV)!
  dev.links = []
  const below = dev.groups.reduce((n, g) => n + g.links.length, 0)
  expect(below).toBeGreaterThan(0)
  load(c, DEV)
  render(<Shell />)
  expect(screen.queryByRole('heading', { name: /is empty/ })).toBeNull()
  expect(within(main()).getByRole('group', { name: 'Subgroups' })).toBeInTheDocument()
  expect(within(main()).getAllByRole('status')[0]).toHaveTextContent(`0 links here · ${below} in subgroups`)
  // the footer says it the same way as the header
  expect(main().querySelector('.ft')).toHaveTextContent(`0 links here · ${below} in subgroups`)
})

test('no search results: query in the title, Clear search empties the box', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(box(), 'zzzz')
  expect(await screen.findByRole('heading', { name: 'No links match “zzzz”' })).toBeInTheDocument()
  expect(screen.getByText('Check the spelling or try fewer words.')).toBeInTheDocument() // no filter in it: no filter hint
  expect(empty().getByRole('button', { name: 'Help: Search operators' })).toBeInTheDocument()
  // nothing to move through or switch: the header drops the view tools and the j/k hint
  expect(screen.queryByRole('radiogroup', { name: 'View' })).toBeNull()
  expect(main().querySelector('.ft-hint')).toBeNull()
  await user.click(empty().getByRole('button', { name: 'Clear search' }))
  expect(box()).toHaveValue('')
})

test('080: a query with a filter suggests removing it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(box(), 'tag:zzzz')
  expect(await screen.findByText('Check the spelling or remove a filter.')).toBeInTheDocument()
})

test('044: an empty library says "No groups yet" in the Groups section and offers Add group', async () => {
  const user = userEvent.setup()
  load(emptyCollection())
  render(<Shell />)
  const nav = within(screen.getByRole('navigation', { name: 'Library' }))
  expect(nav.getByText(/No groups yet/)).toBeInTheDocument()
  await user.click(nav.getByRole('button', { name: 'Add group' }))
  expect(await screen.findByRole('dialog', { name: /group/i })).toBeInTheDocument()
})

test('an empty smart collection shows its query and Edit query focuses the box', async () => {
  const user = userEvent.setup()
  const c = structuredClone(SAMPLE)
  c.settings.smart.push({ id: 'sm_1', name: 'Nothing', query: 'tag:zzzz' })
  load(c)
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('button', { name: /^Nothing/ }))
  expect(await screen.findByRole('heading', { name: 'Nothing matches this collection yet' })).toBeInTheDocument()
  expect(empty().getByText('tag:zzzz')).toBeInTheDocument()
  expect(empty().getByRole('button', { name: 'Help: Smart collections' })).toBeInTheDocument()
  await user.click(empty().getByRole('button', { name: 'Edit query' }))
  expect(box()).toHaveFocus()
})

test('archived links are counted, and Show archived lists them', async () => {
  const user = userEvent.setup()
  load(structuredClone(SAMPLE), DEV)
  render(<Shell />)
  expect(within(main()).getByText(/1 archived link hidden/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Show archived' }))
  expect(box()).toHaveValue('is:archived')
  expect(await screen.findByText('Old Rust book')).toBeInTheDocument()
})

test('two archived links say "links"', () => {
  const c = structuredClone(SAMPLE)
  c.groups.find((g) => g.id === DEV)!.links.find((l) => !l.archived)!.archived = true
  load(c, DEV)
  render(<Shell />)
  expect(within(main()).getByText(/2 archived links hidden/)).toBeInTheDocument()
})

test('a library with no tags explains how to get some', () => {
  const c = structuredClone(SAMPLE)
  for (const g of c.groups) for (const l of g.links) delete l.tags
  for (const g of c.groups[1].groups) for (const l of g.links) delete l.tags
  load(c)
  render(<Shell />)
  expect(screen.getByText('No tags yet. Add tags to links to filter by them.')).toBeInTheDocument()
})

test('an error status chip is followed by a Troubleshooting help button', () => {
  act(() => {
    useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' })
    useLibrary.getState().setStatus('error', 'Could not reach GitHub.')
  })
  render(<SaveStatus onClick={() => {}} />)
  expect(screen.getByRole('button', { name: 'Help: Troubleshooting' })).toBeInTheDocument()
  act(() => useLibrary.getState().setStatus('saved'))
  expect(screen.queryByRole('button', { name: 'Help: Troubleshooting' })).toBeNull()
  act(() => useSources.setState({ sources: [], activeId: null }))
})

test('an idle chip says it is checking the source by name', () => {
  act(() => {
    useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' })
    useLibrary.getState().setStatus('idle')
  })
  render(<SaveStatus onClick={() => {}} />)
  expect(screen.getByRole('button', { name: 'Sync: Checking Home for changes…' })).toBeInTheDocument()
  act(() => useSources.setState({ sources: [], activeId: null }))
})

test('with no cached copy the list is a busy skeleton until the library loads', () => {
  act(() => useLibrary.getState().setLoading(true))
  const { container } = render(<Shell />)
  const busy = main().querySelector('[aria-busy="true"]')!
  expect(busy).toHaveTextContent('Loading your library…')
  expect(busy.querySelectorAll('.skel-row')).toHaveLength(8)
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
})

test('the skeleton alone has a status role and hidden decoration', () => {
  const { container } = render(<LoadingRows />)
  expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
  expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(8)
})

test('while loading the header is neutral and no edit or open action is offered', () => {
  load(structuredClone(SAMPLE), DEV)
  act(() => useLibrary.getState().setLoading(true))
  render(<Shell />)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Library')
  for (const b of screen.queryAllByRole('button', { name: /Add link|Add group/ })) expect(b).toBeOff()
  expect(screen.queryByRole('button', { name: /Open all/ })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Auto-group' })).toBeNull()
  expect(screen.queryByText('Rust std docs')).toBeNull()
})

test('P3-044: while loading the header is the themed one with a placeholder count, not the plain title', () => {
  load(structuredClone(SAMPLE), DEV)
  act(() => useLibrary.getState().setLoading(true))
  render(<Shell />)
  const head = screen.getByRole('heading', { level: 1 }).closest('.mh')!
  expect(head).toHaveClass('gh')
  expect(head).toHaveAttribute('data-kind', 'library')
  expect(within(head as HTMLElement).getByRole('status')).toHaveTextContent('Loading links…')
  // no count yet: at most a skeleton bar in its place, never a numeral-size glyph (Minor 3)
  expect(head.querySelector('.gh-count')).toBeNull()
})

describe('a source that could not be opened', () => {
  const open = (onSources = () => {}) => {
    act(() => {
      useSources.setState({ sources: [{ id: 's', name: 'Work gist' } as never], activeId: 's' })
      useLibrary.getState().load(emptyCollection())
      useLibrary.getState().setOpenFailed(true)
    })
    render(<Shell onSources={onSources} />)
  }
  afterEach(() => act(() => useSources.setState({ sources: [], activeId: null })))

  test('explains, never offers an empty library to fill', () => {
    open()
    expect(screen.getByRole('heading', { name: "Couldn't open Work gist" })).toBeInTheDocument()
    expect(screen.getByText("Linkr couldn't reach your storage. Your library hasn't changed.")).toBeInTheDocument()
    expect(screen.queryByText('No links yet')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Load demo links' })).toBeNull()
    expect(empty().getByRole('button', { name: 'Help: Troubleshooting' })).toBeInTheDocument()
  })

  test('Try again reopens the source; Open Sources opens the dialog', async () => {
    const user = userEvent.setup()
    const boot = vi.spyOn(connect, 'boot').mockResolvedValue()
    const onSources = vi.fn()
    open(onSources)
    await user.click(empty().getByRole('button', { name: 'Try again' }))
    expect(boot).toHaveBeenCalled()
    await user.click(empty().getByRole('button', { name: 'Open Sources' }))
    expect(onSources).toHaveBeenCalled()
    boot.mockRestore()
  })
})

test('Start (miller): an empty column has Add link and is not a status region', async () => {
  const user = userEvent.setup()
  const c = structuredClone(SAMPLE)
  c.settings.view = 'miller'
  c.groups.find((g) => g.id === GAMES)!.links = []
  load(c, GAMES)
  render(<Shell />)
  const col = main().querySelector<HTMLElement>('.miller-empty')!
  expect(col).toHaveTextContent('Games is empty')
  expect(col.closest('[role=status]')).toBeNull()
  await user.click(within(col).getByRole('button', { name: 'Add link' }))
  expect(await screen.findByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})

describe('nothing edits a library that is not open', () => {
  const block = (what: 'loading' | 'failed') =>
    act(() => (what === 'loading' ? useLibrary.getState().setLoading(true) : useLibrary.getState().setOpenFailed(true)))

  test.each(['loading', 'failed'] as const)('%s: the store refuses edits', (what) => {
    block(what)
    act(() => useLibrary.getState().edit((d) => void d.groups.pop()))
    expect(useLibrary.getState().collection.groups).toHaveLength(SAMPLE.groups.length)
  })

  test.each(['loading', 'failed'] as const)('%s: no counts, no nav tree, no stats', (what) => {
    block(what)
    render(<Shell />)
    expect(main().textContent).not.toMatch(/\d+ links?/)
    expect(screen.queryByRole('treeitem')).toBeNull()
    expect(screen.queryByText('Pinned')).toBeNull()
    expect(document.querySelector('.detail, .stats')).toBeNull()
  })

  test('palette Add group does nothing while blocked', async () => {
    const user = userEvent.setup()
    block('loading')
    render(<Shell />)
    await user.keyboard('{Control>}k{/Control}add group')
    const opt = await screen.findAllByRole('option')
    await user.click(opt[0])
    expect(screen.queryByRole('dialog', { name: /group/i })).toBeNull()
    expect(useLibrary.getState().collection.groups).toHaveLength(SAMPLE.groups.length)
  })

  test('the YAML editor is read-only while blocked and says why', () => {
    block('failed')
    render(<YamlEditor onClose={() => {}} />)
    expect(screen.getByRole('button', { name: /Format/ })).toBeOff()
    expect(screen.getByText(/once your library has opened/i)).toBeInTheDocument()
  })

  test('the YAML editor shows one comments notice', () => {
    render(<YamlEditor onClose={() => {}} />)
    expect(screen.getAllByText(/comments/i).filter((e) => e.classList.contains('yaml-help'))).toHaveLength(1)
  })

  test('Try again toasts a plain message when boot rejects', async () => {
    const user = userEvent.setup()
    useToasts.setState({ items: [] })
    vi.spyOn(connect, 'boot').mockRejectedValue(new Error('ghp_secret_token failed'))
    act(() => {
      useSources.setState({ sources: [{ id: 's', name: 'Work gist' } as never], activeId: 's' })
      useLibrary.getState().load(emptyCollection())
      useLibrary.getState().setOpenFailed(true)
    })
    render(<Shell />)
    await user.click(empty().getByRole('button', { name: 'Try again' }))
    await vi.waitFor(() => expect(useToasts.getState().items).toHaveLength(1))
    expect(JSON.stringify(useToasts.getState().items)).not.toContain('ghp_secret')
    vi.restoreAllMocks()
    act(() => useSources.setState({ sources: [], activeId: null }))
  })
})
