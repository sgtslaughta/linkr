import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const list = () => screen.getByRole('listbox')

async function openDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('button', { name: /^Dev\b/ }))
  return user
}

test('nav shows Dev', () => {
  render(<Shell />)
  expect(within(nav()).getByRole('button', { name: /^Dev\b/ })).toBeInTheDocument()
})

test('clicking Dev lists its links with catalog numbers', async () => {
  await openDev()
  const row = within(list()).getByRole('option', { name: /Rust std docs/ })
  expect(row).toHaveTextContent('LR-RS')
  expect(within(list()).getAllByRole('option')).toHaveLength(10)
})

test('clicking a row shows its detail', async () => {
  const user = await openDev()
  await user.click(within(list()).getByRole('option', { name: /Rust std docs/ }))
  const detail = screen.getByRole('complementary', { name: 'Link detail' })
  expect(detail).toHaveTextContent('doc.rust-lang.org')
  expect(detail).toHaveTextContent('LR-RS')
})

test('j/k move the selection', async () => {
  const user = await openDev()
  await user.keyboard('j')
  expect(within(list()).getByRole('option', { selected: true })).toHaveTextContent('GitHub')
  await user.keyboard('j')
  expect(within(list()).getByRole('option', { selected: true })).toHaveTextContent('Rust std docs')
  await user.keyboard('k')
  expect(within(list()).getByRole('option', { selected: true })).toHaveTextContent('GitHub')
})

test('Enter opens the selected link safely', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await openDev()
  await user.keyboard('jj{Enter}')
  expect(open).toHaveBeenCalledWith('https://doc.rust-lang.org/std/', '_blank', 'noopener,noreferrer')
  expect(screen.getByRole('listbox')).toHaveFocus()
  open.mockRestore()
})

test('archived links are hidden', async () => {
  await openDev()
  expect(within(list()).queryByText('Old Rust book')).not.toBeInTheDocument()
})

test('row open button opens the link safely', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Open Rust std docs' }))
  expect(open).toHaveBeenCalledWith('https://doc.rust-lang.org/std/', '_blank', 'noopener,noreferrer')
  open.mockRestore()
})

test('typing j in the search box leaves the selection unchanged', async () => {
  const user = await openDev()
  await user.keyboard('jjjjj') // Vite, whose description mentions JS
  await user.type(screen.getByRole('searchbox'), 'j')
  expect(useLibrary.getState().selection.linkId).toBe('l_00000005')
})

test('search clears a selection that is no longer visible', async () => {
  const user = await openDev()
  await user.keyboard('j')
  expect(useLibrary.getState().selection.linkId).toBe('l_00000001')
  await user.type(screen.getByRole('searchbox'), 'vite')
  expect(useLibrary.getState().selection.linkId).toBeNull()
})
