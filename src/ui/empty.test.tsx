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

test('empty library offers three starts; Load sample fills it', async () => {
  const user = userEvent.setup()
  load(emptyCollection())
  render(<Shell />)
  expect(screen.getByRole('heading', { name: 'No links yet' })).toBeInTheDocument()
  expect(screen.getByText('Add your first link, import your browser bookmarks, or explore the sample collection.')).toBeInTheDocument()
  expect(empty().getByRole('button', { name: 'Add link' })).toBeEnabled()
  expect(empty().getByRole('button', { name: 'Import bookmarks' })).toBeEnabled()
  expect(empty().getByRole('button', { name: 'Help: Getting started' })).toBeInTheDocument()
  await user.click(empty().getByRole('button', { name: 'Load sample' }))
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
  await user.click(empty().getByRole('button', { name: 'Add link' }))
  expect(await screen.findByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})

test('no search results: query in the title, Clear search empties the box', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(box(), 'zzzz')
  expect(await screen.findByRole('heading', { name: 'No links match “zzzz”' })).toBeInTheDocument()
  expect(screen.getByText('Check the spelling or remove a filter.')).toBeInTheDocument()
  expect(empty().getByRole('button', { name: 'Help: Search operators' })).toBeInTheDocument()
  await user.click(empty().getByRole('button', { name: 'Clear search' }))
  expect(box()).toHaveValue('')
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
  const busy = container.querySelector('[aria-busy="true"]')!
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
