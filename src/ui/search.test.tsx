import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { flattenLinks } from '../search/filter'
import { tipText } from './tooltip/testkit'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const box = () => screen.getByRole('searchbox', { name: 'Search' })
const heading = () => screen.getByRole('heading', { level: 1 })
const titles = () => within(screen.getByRole('grid')).getAllByRole('row').map((o) => o.querySelector('.title-link')?.textContent)
const devTitles = flattenLinks(SAMPLE)
  .filter((x) => !x.link.archived && x.link.tags?.some((t) => t === 'dev' || t.startsWith('dev/')))
  .map((x) => x.link.title)

function setup() {
  const user = userEvent.setup()
  render(<Shell />)
  return user
}

test('tag:dev lists every dev link, shows a chip, and removing it empties the box', async () => {
  const user = setup()
  await user.type(box(), 'tag:dev')
  await waitFor(() => expect(titles().sort()).toEqual([...devTitles].sort()))
  // the whole status text (the count may sit in its own span while the title motion plays)
  expect(screen.getByText((_, el) => !!el?.matches('[role=status]') && el.textContent === `${devTitles.length} links`)).toBeInTheDocument()
  // P3-036: the footer doesn't repeat the header's count
  expect(document.querySelector('.ft')!.textContent).not.toContain(`${devTitles.length} links`)
  const chip = screen.getByRole('button', { name: 'Remove filter tag:dev' })
  expect(chip.closest('.chip')).toHaveTextContent('Tag: dev') // words, not syntax; only the × removes
  expect(tipText(chip)).toBeTruthy()
  await user.click(chip)
  expect(box()).toHaveValue('')
})

test('Backspace after a committed chip removes it whole', async () => {
  const user = setup()
  await user.type(box(), 'tag:dev is:pinned ')
  await user.keyboard('{Backspace}')
  expect(box()).toHaveValue('tag:dev')
})

test('Add filter ▸ Pinned sets is:pinned', async () => {
  const user = setup()
  await user.click(box())
  await user.click(screen.getByRole('button', { name: 'Add filter' }))
  const item = screen.getByRole('menuitem', { name: 'Pinned' })
  expect(item).toHaveAttribute('title', expect.stringContaining('is:pinned'))
  await user.click(item)
  expect(box()).toHaveValue('is:pinned')
})

test('a bad date shows a specific inline error and marks the chip', async () => {
  const user = setup()
  await user.type(box(), 'added:soon')
  expect(await screen.findByText(/Unrecognized date “soon”/)).toBeInTheDocument()
  expect(tipText(screen.getByRole('button', { name: 'Remove filter added:soon' }))).toEqual(expect.stringContaining('Unrecognized date'))
})

test('P3-050: in: with no such group marks the chip; a known group does not', async () => {
  const user = setup()
  await user.type(box(), 'in:#Nope ')
  const bad = await screen.findByRole('button', { name: 'Remove filter in:#Nope' })
  expect(bad.closest('.chip')).toHaveClass('bad')
  expect(tipText(bad)).toBe('No group named “#Nope”')
  await user.clear(box())
  await user.type(box(), `in:${SAMPLE.groups[0].name.split(' ')[0]} `)
  const ok = await screen.findByRole('button', { name: /^Remove filter in:/ })
  expect(ok.closest('.chip')).not.toHaveClass('bad')
})

test('no match shows the empty state with a next step', async () => {
  const user = setup()
  await user.type(box(), 'zzzzqq')
  expect(await screen.findByRole('heading', { name: 'No links match “zzzzqq”' })).toBeInTheDocument()
  expect(document.querySelector('.empty-state-t .empty-q')).toHaveTextContent(/^zzzzqq$/) // 080: the query keeps its case under the uppercase title style
  expect(screen.getByText('Check the spelling or try fewer words.')).toBeInTheDocument()
  expect(within(screen.getByRole('main').querySelector<HTMLElement>('.empty-state')!).getByRole('button', { name: 'Help: Search operators' })).toBeInTheDocument()
})

test('Open all counts only links with a safe URL', async () => {
  act(() => useLibrary.getState().edit((d) => void d.groups[0].links.push({ id: 'l_unsafe01', url: 'javascript:alert(1)', title: 'Bad', tags: ['work'], added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z' })))
  const user = setup()
  await user.type(box(), 'tag:work')
  await waitFor(() => expect(titles()).toContain('Bad'))
  expect(screen.getByRole('button', { name: `Open all ${titles().length - 1}` })).toBeInTheDocument()
})

async function saveDevLinks(user: ReturnType<typeof userEvent.setup>) {
  await user.type(box(), 'tag:dev')
  const save = screen.getByRole('button', { name: 'Save search' })
  expect(tipText(save)).toEqual('Keep this search in Smart collections')
  await user.click(save)
  const dlg = screen.getByRole('dialog', { name: 'Save search' })
  await user.type(within(dlg).getByLabelText('Name'), 'Dev links{Enter}')
}

test('save, run and delete a smart collection with Undo', async () => {
  const user = setup()
  expect(within(nav()).getByText('No smart collections')).toBeInTheDocument()
  await saveDevLinks(user)
  const smart = useLibrary.getState().collection.settings.smart
  expect(smart).toHaveLength(1)
  expect(smart[0]).toMatchObject({ name: 'Dev links', query: 'tag:dev' })
  expect(smart[0].id).toMatch(/^s_/)
  const item = within(nav()).getByRole('button', { name: /^Dev links/ })
  await user.clear(box())
  await user.click(item)
  await waitFor(() => expect(heading()).toHaveTextContent('Dev links'))
  await waitFor(() => expect(titles().sort()).toEqual([...devTitles].sort()))

  await user.click(within(nav()).getByRole('button', { name: 'Options for Dev links' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  expect(useLibrary.getState().collection.settings.smart).toHaveLength(0)
  expect(within(nav()).queryByRole('button', { name: /^Dev links/ })).toBeNull()
  await user.click(screen.getAllByRole('button', { name: 'Undo' }).find((b) => b.closest('.toast'))!)
  expect(within(nav()).getByRole('button', { name: /^Dev links/ })).toBeInTheDocument()
})

test('rename a smart collection', async () => {
  const user = setup()
  await saveDevLinks(user)
  await user.click(within(nav()).getByRole('button', { name: 'Options for Dev links' }))
  await user.click(screen.getByRole('menuitem', { name: 'Rename…' }))
  const field = within(screen.getByRole('dialog', { name: 'Rename smart collection' })).getByLabelText('Name')
  await user.clear(field)
  await user.type(field, 'Dev{Enter}')
  expect(useLibrary.getState().collection.settings.smart[0].name).toBe('Dev')
})

test('clicking a tag in the nav searches for it', async () => {
  const user = setup()
  await user.click(within(nav()).getByRole('button', { name: /^Tag work/ }))
  expect(box()).toHaveValue('tag:work')
})

test('archived links never show for a plain text search', async () => {
  const user = setup()
  await user.type(box(), 'rust book')
  await waitFor(() => expect(titles()).toContain('The Rust Book'))
  expect(titles()).not.toContain('Old Rust book')
})

test('Open all in search mode opens every match, not just the rendered rows', async () => {
  act(() =>
    useLibrary.getState().edit((d) => {
      for (let i = 0; i < 350; i++)
        d.groups[0].links.push({ id: `l_bulk${i}`, url: `https://bulk${i}.example.com/`, title: `Bulk ${i}`, tags: ['bulk'], added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z' })
    }),
  )
  const open = vi.spyOn(window, 'open').mockImplementation(() => ({}) as Window)
  const user = setup()
  // paste = one query, one search; typing 8 keys ran 8 debounced searches over 350 links, racing findBy's 1s
  await user.click(box())
  await user.paste('tag:bulk')
  const btn = await screen.findByRole('button', { name: 'Open all 350' })
  expect(tipText(btn)).toEqual('Open all 350 matching links in new tabs (O)')
  expect(screen.getByText(/Showing the first 300 of 350 links\. Refine the search to see more\./)).toBeInTheDocument()
  await user.click(btn)
  await user.click(screen.getByRole('button', { name: 'Open 350 tabs' }))
  expect(open).toHaveBeenCalledTimes(350)
  vi.restoreAllMocks()
}, 15000) // 350 links render and open: slow under a full parallel run

test('clearing and quickly retyping never shows stale results', async () => {
  const user = setup()
  await user.type(box(), 'tag:work')
  await waitFor(() => expect(heading()).toHaveTextContent('Search: tag:work'))
  await user.clear(box())
  await user.type(box(), 'vite')
  expect(titles()).toEqual(['Vite'])
})

test('a duplicate smart collection name is flagged', async () => {
  const user = setup()
  await saveDevLinks(user)
  await user.clear(box())
  await user.type(box(), 'tag:work')
  await user.click(screen.getByRole('button', { name: 'Save search' }))
  const dlg = screen.getByRole('dialog', { name: 'Save search' })
  await user.type(within(dlg).getByLabelText('Name'), 'Dev links{Enter}')
  expect(within(dlg).getByText('A smart collection with this name exists')).toBeInTheDocument()
  expect(useLibrary.getState().collection.settings.smart).toHaveLength(1)
})

test('on a smart collection: Update collection once the query changes, Rename and Delete in its ⋯ menu (R18)', async () => {
  const user = setup()
  await saveDevLinks(user)
  expect(screen.queryByRole('button', { name: 'Save search' })).toBeNull()
  const update = screen.getByRole('button', { name: 'Update collection' })
  expect(update).toHaveAttribute('aria-disabled', 'true')
  await user.type(box(), ' is:pinned')
  expect(update).not.toHaveAttribute('aria-disabled')
  await user.click(update)
  expect(useLibrary.getState().collection.settings.smart).toEqual([expect.objectContaining({ name: 'Dev links', query: 'tag:dev is:pinned' })])
  await user.click(screen.getByRole('button', { name: 'Collection options' }))
  const items = screen.getAllByRole('menuitem').map((i) => i.textContent)
  expect(items).toEqual(expect.arrayContaining([expect.stringMatching(/^Rename/), expect.stringMatching(/^Delete/)]))
  const del = screen.getByRole('menuitem', { name: /^Delete/ })
  expect(del.title.length).toBeLessThanOrEqual(60)
  await user.click(del)
  expect(useLibrary.getState().collection.settings.smart).toHaveLength(0)
  expect(box()).toHaveFocus() // the ⋯ button is gone with the collection
})

test('Update collection stays on the collection you opened, even when the query becomes another one (M4)', async () => {
  const user = setup()
  await saveDevLinks(user)
  await user.clear(box())
  await user.type(box(), 'is:pinned')
  await user.click(screen.getByRole('button', { name: 'Save search' }))
  await user.type(within(screen.getByRole('dialog', { name: 'Save search' })).getByLabelText('Name'), 'Pinned{Enter}')
  await user.clear(box())
  await user.click(within(nav()).getByRole('button', { name: /^Dev links/ }))
  await user.tripleClick(box())
  await user.keyboard('is:pinned') // replaces the selection: the query goes straight to Pinned's text
  await user.click(screen.getByRole('button', { name: 'Update collection' }))
  expect(useLibrary.getState().collection.settings.smart.map((x) => [x.name, x.query])).toEqual([
    ['Dev links', 'is:pinned'],
    ['Pinned', 'is:pinned'],
  ])
  await user.click(within(nav()).getByRole('button', { name: /^Pinned/ }))
  expect(tipText(screen.getByRole('button', { name: 'Collection options' }))).toMatch(/Pinned$/)
})
