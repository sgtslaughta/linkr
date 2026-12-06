import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { flattenLinks } from '../search/filter'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const box = () => screen.getByRole('searchbox')
const heading = () => screen.getByRole('heading', { level: 1 })
const titles = () => within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.querySelector('.title')?.textContent)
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
  expect(screen.getByText(`${devTitles.length} links`, { selector: '[role=status]' })).toBeInTheDocument()
  const chip = screen.getByRole('button', { name: 'Remove filter tag:dev' })
  expect(chip).toHaveTextContent('tag:dev')
  expect(chip).toHaveAttribute('title')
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
  expect(screen.getByRole('button', { name: 'Remove filter added:soon' })).toHaveAttribute('title', expect.stringContaining('Unrecognized date'))
})

test('no match shows the empty state with a next step', async () => {
  const user = setup()
  await user.type(box(), 'zzzzqq')
  expect(await screen.findByText('No links match')).toBeInTheDocument()
  expect(screen.getByText(/Try fewer filters or check the spelling/)).toBeInTheDocument()
})

async function saveDevLinks(user: ReturnType<typeof userEvent.setup>) {
  await user.type(box(), 'tag:dev')
  const save = screen.getByRole('button', { name: 'Save search' })
  expect(save).toHaveAttribute('title', 'Keep this search in Smart collections')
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
