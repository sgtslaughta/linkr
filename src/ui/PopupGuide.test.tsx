import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useOpenTabs } from './PopupGuide'

function Harness() {
  const [openAll, el] = useOpenTabs(['http://a'], 0)
  return (
    <>
      <button onClick={openAll}>go</button>
      {el}
    </>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

test('one link reads singular', async () => {
  vi.spyOn(window, 'open').mockImplementation(() => ({}) as Window)
  render(<Harness />)
  await userEvent.setup().click(screen.getByRole('button', { name: 'go' }))
  expect(screen.getByRole('dialog', { name: 'Open 1 link in a new tab?' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Open 1 tab' })).toBeInTheDocument()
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

test("Don't ask again says where to undo it; above 50 tabs it asks anyway and offers no opt-out", async () => {
  vi.spyOn(window, 'open').mockImplementation(() => ({}) as Window)
  const user = userEvent.setup()
  const { unmount } = render(<Many n={3} />)
  await user.click(screen.getByRole('button', { name: 'go' }))
  expect(screen.getByRole('checkbox', { name: /Don't ask again/ })).toHaveAccessibleDescription(/Settings → This device/)
  expect(screen.getByText('Turn it back on in Settings → This device')).toBeVisible() // seen, not only announced
  await user.click(screen.getByRole('checkbox', { name: /Don't ask again/ }))
  await user.click(screen.getByRole('button', { name: 'Open 3 tabs' }))
  unmount()
  render(<Many n={51} />)
  await user.click(screen.getByRole('button', { name: 'go' }))
  expect(screen.getByRole('dialog', { name: 'Open 51 links in new tabs?' })).toBeInTheDocument()
  expect(screen.queryByRole('checkbox')).toBeNull()
})

test('blocked pop-ups: Try again reopens the blocked tabs; touch screens get short copy', async () => {
  const open = vi.spyOn(window, 'open').mockImplementation(() => null)
  const user = userEvent.setup()
  render(<Many n={2} />)
  await user.click(screen.getByRole('button', { name: 'go' }))
  await user.click(screen.getByRole('button', { name: 'Open 2 tabs' }))
  const guide = screen.getByRole('dialog', { name: 'Pop-ups blocked' })
  expect(guide).toHaveTextContent(/Phone or tablet/)
  // P2-081: the browser's own Done, not Linkr's Done below
  expect(guide).toHaveTextContent('then the browser’s Done')
  open.mockClear()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(open).toHaveBeenCalledTimes(2)
})
