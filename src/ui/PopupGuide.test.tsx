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
