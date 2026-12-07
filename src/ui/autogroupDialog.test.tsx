import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AutoGroupDialog } from './AutoGroupDialog'
import { SAMPLE } from '../sample'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'

const DEV = 'g_00000002'

function setup(c = structuredClone(SAMPLE)) {
  const d = c.groups.find((g) => g.id === DEV)
  const t = '2025-01-01T00:00:00Z'
  d?.links.push({ id: 'l_zz1', url: 'https://zz.example/a', title: 'a', added: t, updated: t }, { id: 'l_zz2', url: 'https://zz.example/b', title: 'b', added: t, updated: t })
  act(() => useLibrary.getState().load(c))
  const onClose = vi.fn()
  render(<AutoGroupDialog open groupId={d ? DEV : undefined} onClose={onClose} />)
  return { onClose, user: userEvent.setup() }
}

test('opens on the checked scope; each radio group has exactly one tab stop, the checked radio', () => {
  setup()
  expect(document.activeElement).toHaveAttribute('aria-checked', 'true')
  expect(document.activeElement).toHaveTextContent('This group and its subgroups')
  for (const group of screen.getAllByRole('radiogroup')) {
    const stops = within(group).getAllByRole('radio').filter((r) => r.tabIndex === 0)
    expect(stops).toHaveLength(1)
    expect(stops[0]).toHaveAttribute('aria-checked', 'true')
  }
})

test('says that Apply moves links and that one undo reverts it; Cancel closes', async () => {
  const { onClose, user } = setup()
  expect(screen.getByText(/^Creates \d+ groups? and moves \d+ links?\. One undo reverts it\.$/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(onClose).toHaveBeenCalled()
})

test('nothing to group suggests the other options', () => {
  setup(emptyCollection())
  expect(screen.getByText(/Nothing to group/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Group by type' })).toBeInTheDocument()
})
