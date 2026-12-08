// A new search starts at the top of its results, never at the old selection (pass 3 sweep S4).
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../../model/types'
import { addGroup } from '../../model/tree'
import { useLibrary } from '../../store/library'
import { Shell } from '../Shell'

const T = '2026-01-01T00:00:00.000Z'
const mk = (n: number): Link[] => Array.from({ length: n }, (_, i) => ({ id: `l_${i}`, url: `https://s${i}.example/`, title: `Link ${i}`, added: T, updated: T }))
const scrollIntoView = Element.prototype.scrollIntoView

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  localStorage.clear()
  const c = emptyCollection()
  const gid = addGroup(c, null, 'Big')
  c.groups[0].links = mk(30)
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: gid, linkId: null })
  })
})
afterEach(() => (Element.prototype.scrollIntoView = scrollIntoView))

test('the last link selected, a new query scrolls the results to the top and not to that link', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'link')
  const list = screen.getByRole('grid')
  list.focus()
  await user.keyboard('{End}')
  const last = useLibrary.getState().selection.linkId!
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.calls.at(-1)?.[0]).toEqual({ block: 'end' })
  const cards = document.querySelector<HTMLElement>('.cards')!
  cards.scrollTop = 500
  vi.mocked(Element.prototype.scrollIntoView).mockClear()
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), ' ')
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), '2')
  expect(useLibrary.getState().selection.linkId).toBe(last) // still selected, yet the list goes to the top, not to it
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
  expect(document.querySelector<HTMLElement>('.cards')!.scrollTop).toBe(0)
})
