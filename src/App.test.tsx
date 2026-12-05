import { render, screen, within } from '@testing-library/react'
import App from './App'

test('renders the shell with the sample library', async () => {
  render(<App />)
  expect(screen.getByText('Linkr')).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: 'Library' })
  expect(await within(nav).findByRole('button', { name: /^Dev\b/ })).toBeInTheDocument()
})
