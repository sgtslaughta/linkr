import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { Shell } from '../Shell'

const DEV = 'g_00000002'

function open(groupId: string | null = null, view = 'start') {
  const c = structuredClone(SAMPLE)
  c.settings.view = view as 'start'
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => vi.restoreAllMocks())

const title = () => screen.getByRole('heading', { level: 1 })

test('no group: the shell is the library, not the first group', () => {
  open()
  expect(title()).toHaveTextContent('Library')
  expect(screen.getByRole('region', { name: SAMPLE.groups[1].name })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Add link to/ })).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Back to Library' })).toBeNull()
})

test('a way back from a group to the library launchpad', async () => {
  const user = open(DEV)
  expect(title()).toHaveTextContent('Dev')
  await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Back to Library' }))
  expect(useLibrary.getState().selection.groupId).toBeNull()
  expect(title()).toHaveTextContent('Library')
  expect(screen.getByRole('region', { name: 'Dev' })).toBeInTheDocument()
})

test('search shows results as cards, not columns', async () => {
  const user = open(DEV)
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'rust')
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'cards')
})

test('j selects a link visibly and Enter opens it', async () => {
  const open_ = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = open(DEV)
  await user.keyboard('j')
  const id = useLibrary.getState().selection.linkId
  expect(id).toBeTruthy()
  const col = screen.getByRole('region', { name: 'In Dev' })
  expect(within(col).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'true')).toHaveLength(1)
  await user.keyboard('{Enter}')
  expect(open_).toHaveBeenCalled()
})

test('Back to Library shows only in Columns (the start view)', () => {
  for (const [view, want] of [['start', 1], ['cards', 0], ['table', 0]] as const) {
    const { unmount } = (open(DEV, view), { unmount: () => document.body.replaceChildren() })
    expect(within(screen.getByRole('main')).queryAllByRole('button', { name: 'Back to Library' })).toHaveLength(want)
    unmount()
  }
})
