import { act, render, screen } from '@testing-library/react'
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
  expect(screen.getByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})
