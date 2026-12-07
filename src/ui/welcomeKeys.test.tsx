import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Welcome } from './Welcome'

const dlg = () => screen.getByRole('dialog')

test('Welcome opens on its heading; Tab runs Close, the step dots, the cards, then the footer', async () => {
  const user = userEvent.setup()
  render(<Welcome onClose={() => {}} />)
  expect(document.activeElement).toBe(within(dlg()).getByRole('heading', { name: 'Welcome to Linkr' }))
  await user.tab()
  expect(document.activeElement).toHaveAccessibleName('Close')
  const order: string[] = []
  for (let i = 0; i < 12; i++) {
    await user.tab()
    order.push(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '')
  }
  const dot = order.findIndex((n) => n.startsWith('Step 1'))
  const local = order.findIndex((n) => n.startsWith('Local'))
  expect(dot).toBeGreaterThanOrEqual(0)
  expect(local).toBeGreaterThan(dot)
})

test('Esc on an untouched wizard closes at once, even after choosing a kind (R16)', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Welcome onClose={onClose} />)
  await user.click(within(dlg()).getByRole('button', { name: /^Remote/ }))
  await user.click(within(dlg()).getByRole('radio', { name: /GitLab snippet/ }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Discard this source?' })).toBeNull()
  expect(onClose).toHaveBeenCalledOnce()
})

test('Esc on a wizard with something typed asks "Discard this source?" (R16)', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<Welcome onClose={onClose} />)
  await user.click(within(dlg()).getByRole('button', { name: /^Remote/ }))
  await user.click(within(dlg()).getByRole('button', { name: 'Continue' }))
  await user.type(screen.getByLabelText('GitHub token'), 'x')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('dialog', { name: 'Discard this source?' })).toBeInTheDocument()
  expect(onClose).not.toHaveBeenCalled()
})

test('one way back: the footer Back, which leaves the wizard from its first step (P1-095)', async () => {
  const user = userEvent.setup()
  render(<Welcome onClose={() => {}} />)
  await user.click(within(dlg()).getByRole('button', { name: /^Local/ }))
  expect(within(dlg()).getAllByRole('button', { name: /Back|Ways to start/ })).toHaveLength(1)
  await user.click(within(dlg()).getByRole('button', { name: 'Back' }))
  expect(screen.getByRole('dialog', { name: 'Welcome to Linkr' })).toBeInTheDocument()
})
