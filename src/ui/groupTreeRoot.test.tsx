import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { GroupTree } from './GroupTree'
import type { GroupActions } from './navMenu'

// P3-046: at the library root a sidebar row is current: the Library row above the groups
function tree(props: { onLibrary?: () => void; libraryActive?: boolean }) {
  const c = useLibrary.getState().collection
  return (
    <GroupTree groups={c.groups} settings={c.settings} tagCounts={[]} groupId={null} tag={null} open={false} onGroup={() => {}} onTag={() => {}}
      onSearch={() => {}} trashCount={0} trashActive={false} onTrash={() => {}} smartId={null} onSmart={() => {}} actions={{} as GroupActions} {...props} />
  )
}

test('the Library row is current at the root and shows the whole library', async () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  const onLibrary = vi.fn()
  const { rerender } = render(tree({ onLibrary, libraryActive: true }))
  const row = screen.getByRole('button', { name: 'Library' })
  expect(row).toHaveAttribute('aria-current', 'true')
  await userEvent.setup().click(row)
  expect(onLibrary).toHaveBeenCalledOnce()
  rerender(tree({ onLibrary, libraryActive: false }))
  expect(row).not.toHaveAttribute('aria-current')
  rerender(tree({}))
  expect(screen.queryByRole('button', { name: 'Library' })).toBeNull()
})
