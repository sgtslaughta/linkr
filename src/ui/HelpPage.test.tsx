import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HELP_SECTIONS, HELP_TOPICS } from '../help/topics'
import { HelpPage } from './HelpPage'

const nav = () => screen.getByRole('navigation', { name: 'Help topics' })
const main = () => screen.getByRole('main')

test('how-it-works page copy is accurate', () => {
  render(<HelpPage topic="how-it-works" />)
  expect(screen.getByText(/No Linkr server ever sees it/)).toBeInTheDocument()
  expect(screen.getByText(/A file kept in this browser stays on this device/)).toBeInTheDocument()
  expect(screen.getByText(/opens without a network; changes save once your storage is reachable again, for storage Linkr can write to by itself/)).toBeInTheDocument()
})

test('index lists How Linkr works first; unknown topic falls back to it', () => {
  render(<HelpPage topic="nope" />)
  expect(within(main()).getAllByRole('link')[0]).toHaveTextContent('How Linkr works')
  expect(within(nav()).getAllByRole('link')[0]).toHaveTextContent('How Linkr works')
  expect(screen.getByRole('button', { name: 'Back to library' })).toBeInTheDocument()
})

test('114 (R19): the index has 4 sections holding every topic once, each with its summary; the nav searches', async () => {
  render(<HelpPage topic="" />)
  expect(within(main()).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Start here', 'Organize', 'Storage & sync', 'Reference'])
  expect(HELP_SECTIONS.flatMap((s) => s.ids).sort()).toEqual(HELP_TOPICS.map((t) => t.id).sort())
  const storage = within(main()).getByRole('region', { name: 'Storage & sync' })
  const gist = within(storage).getByRole('link', { name: 'GitHub Gist or repository' })
  expect(gist.nextElementSibling?.textContent).toMatch(/\.$/)
  await userEvent.setup().type(within(nav()).getByRole('searchbox', { name: 'Search help' }), 'gitlab')
  expect(within(nav()).getAllByRole('link')[0]).toHaveAccessibleName(/GitLab/)
  expect(within(nav()).getAllByRole('link')[0]).toHaveAttribute('href', '#/help/storage-gitlab?page')
})

test('review: help search finds How Linkr works, and counts with plural()', async () => {
  const user = userEvent.setup()
  render(<HelpPage topic="" />)
  const field = within(nav()).getByRole('searchbox', { name: 'Search help' })
  await user.type(field, 'how linkr works')
  expect(within(nav()).getAllByRole('link')[0]).toHaveAccessibleName('How Linkr works')
  expect(within(nav()).getByRole('status')).toHaveTextContent(/^\d+ topics?$/)
  await user.clear(field)
  await user.type(field, 'yaml file device')
  expect(within(nav()).getByRole('link', { name: 'How Linkr works' })).toBeInTheDocument()
})

test('a deep-linked topic is marked in the nav, which stays beside it', () => {
  render(<HelpPage topic="yaml-schema" />)
  expect(within(main()).getByRole('heading', { level: 1, name: /YAML/ })).toBeInTheDocument()
  expect(within(nav()).getByRole('link', { current: 'page' })).toHaveAttribute('href', '#/help/yaml-schema?page')
})

test('C1: switching topics twice on the page survives a Promise-returning scrollIntoView (Chromium)', () => {
  const orig = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as typeof orig
  try {
    const r = render(<HelpPage topic="views" />)
    r.rerender(<HelpPage topic="themes" />)
    r.rerender(<HelpPage topic="custom-css" />)
    expect(within(nav()).getByRole('link', { current: 'page' })).toHaveAttribute('href', '#/help/custom-css?page')
    r.unmount()
  } finally {
    Element.prototype.scrollIntoView = orig
  }
})

test('Enter in the page search opens the first result as a page', async () => {
  const user = userEvent.setup()
  location.hash = '#/help'
  render(<HelpPage topic="" />)
  await user.type(within(nav()).getByRole('searchbox', { name: 'Search help' }), 'gitlab{Enter}')
  expect(location.hash).toBe('#/help/storage-gitlab?page')
})
