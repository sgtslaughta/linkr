import { render, screen, within } from '@testing-library/react'
import App from './App'

test('renders the shell with the sample library', async () => {
  render(<App />)
  expect(screen.getAllByText('Linkr').length).toBeGreaterThan(0)
  const nav = screen.getByRole('navigation', { name: 'Library' })
  expect(await within(nav).findByRole('treeitem', { name: /^Dev\b/ })).toBeInTheDocument()
})
