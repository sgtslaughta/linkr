import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from '../Shell'

/** Test helpers for the Appearance panel. */
export async function openPanel() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  const panel = screen.getByRole('dialog', { name: 'Appearance' })
  return { user, panel }
}

/** Opens a collapsed section by its summary. */
export async function section(user: ReturnType<typeof userEvent.setup>, panel: HTMLElement, name: string) {
  const s = within(panel).getByText(name, { selector: 'summary' })
  await user.click(s)
  return s.closest('details') as HTMLElement
}

