import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => act(() => useLibrary.getState().load({ ...structuredClone(SAMPLE), groups: [] })))

test('an empty library: the top-bar "+ Link" is live, as the empty state\'s Add link (P2-055)', async () => {
  render(<Shell />)
  const add = screen.getAllByRole('button', { name: 'Add link' })[0]
  expect(add.closest('header')).not.toBeNull()
  expect(add).not.toHaveAttribute('aria-disabled')
  await userEvent.click(add)
  const form = screen.getByRole('dialog', { name: 'Add link' })
  expect(useLibrary.getState().collection.groups).toHaveLength(0) // opening makes nothing
  await userEvent.type(within(form).getByLabelText('URL'), 'https://example.com/')
  await userEvent.click(within(form).getByRole('button', { name: 'Save' }))
  const groups = useLibrary.getState().collection.groups
  expect(groups.map((g) => g.name)).toEqual(['Inbox']) // saving makes one Inbox, holding the link
  expect(groups[0].links.map((l) => l.url)).toEqual(['https://example.com/'])
})
