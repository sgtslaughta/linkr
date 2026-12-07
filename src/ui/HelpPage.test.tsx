import { render, screen } from '@testing-library/react'
import { HelpPage } from './HelpPage'

test('how-it-works page copy is accurate', () => {
  render(<HelpPage topic="how-it-works" />)
  expect(screen.getByText(/No Linkr server ever sees it/)).toBeInTheDocument()
  expect(screen.getByText(/A file kept in this browser stays on this device/)).toBeInTheDocument()
  expect(screen.getByText(/opens without a network; changes save once your storage is reachable again, for storage Linkr can write to by itself/)).toBeInTheDocument()
})

test('index lists How Linkr works first; unknown topic falls back to it', () => {
  render(<HelpPage topic="nope" />)
  expect(screen.getAllByRole('link')[0]).toHaveTextContent('How Linkr works')
  expect(screen.getByRole('button', { name: 'Back to library' })).toBeInTheDocument()
})
