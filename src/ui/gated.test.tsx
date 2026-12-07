import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'

const DEV = 'g_00000002'
const RS = 'l_00000002'

beforeEach(() => {
  localStorage.clear()
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE), true)
    useLibrary.getState().select({ groupId: DEV, linkId: RS })
  })
})

/** A control that is off stays focusable, so a click, Enter and Space must all do nothing. */
test('read-only: gated top-bar and detail controls ignore click, Enter and Space', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const before = useLibrary.getState().collection
  const detail = screen.getByRole('complementary', { name: 'Link detail' })
  const controls = [
    screen.getByRole('button', { name: 'Add group' }),
    screen.getByRole('button', { name: 'Add link' }),
    screen.getByRole('button', { name: 'Undo' }),
    within(detail).getByRole('button', { name: 'Move to Trash' }),
    within(detail).getByRole('button', { name: 'Edit link' }),
  ]
  for (const el of controls) {
    expect(el).toHaveAttribute('aria-disabled', 'true')
    await user.click(el)
    act(() => el.focus())
    expect(el).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(screen.queryByRole('dialog'), el.getAttribute('aria-label') ?? '').toBeNull()
  }
  expect(useLibrary.getState().collection).toBe(before)
})
