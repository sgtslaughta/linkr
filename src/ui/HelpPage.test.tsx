import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HELP_SECTIONS, HELP_TOPICS } from '../help/topics'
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

test('114 (R19): the index has 4 sections holding every topic once, and a search', async () => {
  render(<HelpPage topic="" />)
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Start here', 'Organize', 'Storage & sync', 'Reference'])
  expect(HELP_SECTIONS.flatMap((s) => s.ids).sort()).toEqual(HELP_TOPICS.map((t) => t.id).sort())
  const storage = screen.getByRole('region', { name: 'Storage & sync' })
  expect(within(storage).getByRole('link', { name: 'GitHub Gist or repository' })).toBeInTheDocument()
  await userEvent.setup().type(screen.getByRole('searchbox', { name: 'Search help' }), 'gitlab')
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(screen.getAllByRole('link')[0]).toHaveTextContent('GitLab')
})
