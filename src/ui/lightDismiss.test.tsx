import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})
afterEach(() => vi.restoreAllMocks())

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const list = () => screen.getByRole('grid')
const firstOpen = () => within(list()).getAllByRole('button', { name: /^Open / })[0]

async function openDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  return user
}

test('a press outside the link sheet closes it and does not act underneath; the next click does', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  expect(screen.getByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
  expect(document.querySelector('.shell')).not.toHaveAttribute('inert')
  await user.click(firstOpen())
  expect(screen.queryByRole('dialog', { name: 'Add link' })).not.toBeInTheDocument()
  expect(open).not.toHaveBeenCalled()
  await user.click(firstOpen())
  expect(open).toHaveBeenCalledTimes(1)
})

test('presses inside the sheet keep it open', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  const form = screen.getByRole('dialog', { name: 'Add link' })
  await user.click(within(form).getByRole('heading'))
  await user.click(within(form).getByLabelText('Title'))
  expect(form).toBeInTheDocument()
})

test('an outside press keeps the draft for the next open; Cancel discards it', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  await user.type(within(screen.getByRole('dialog')).getByLabelText('URL'), 'https://kept.example/')
  await user.click(screen.getByRole('searchbox', { name: 'Search' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  const form = screen.getByRole('dialog', { name: 'Add link' })
  expect(within(form).getByLabelText('URL')).toHaveValue('https://kept.example/')
  expect(form).toHaveTextContent(/unsaved edits/i)
  await user.click(within(form).getByRole('button', { name: 'Cancel' }))
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  expect(within(screen.getByRole('dialog')).getByLabelText('URL')).toHaveValue('')
})

test('Esc closes the sheet and returns focus to the opener', async () => {
  const user = await openDev()
  const add = screen.getByRole('button', { name: 'Add link' })
  await user.click(add)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await vi.waitFor(() => expect(add).toHaveFocus())
})

test('Tab stays in the sheet', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  const form = screen.getByRole('dialog', { name: 'Add link' })
  for (let i = 0; i < 20; i++) {
    await user.tab()
    expect(form).toContainElement(document.activeElement as HTMLElement)
  }
})

test('the Appearance panel is non-blocking: an outside press closes it without acting underneath', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  expect(screen.getByRole('dialog', { name: 'Appearance' })).toBeInTheDocument()
  await user.click(firstOpen())
  expect(screen.queryByRole('dialog', { name: 'Appearance' })).not.toBeInTheDocument()
  expect(open).not.toHaveBeenCalled()
  await user.click(firstOpen())
  expect(open).toHaveBeenCalledTimes(1)
})

test('Appearance: Esc closes and focus returns to its button', async () => {
  const user = await openDev()
  const btn = screen.getByRole('button', { name: 'Appearance' })
  await user.click(btn)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Appearance' })).not.toBeInTheDocument()
  expect(btn).toHaveFocus()
})

test('Appearance stays open while the view switcher changes the view underneath; Esc then closes it (P2-019)', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  const views = screen.getByRole('radiogroup', { name: 'View' })
  const table = within(views).getByRole('radio', { name: 'Table' })
  await user.click(table)
  expect(screen.getByRole('dialog', { name: 'Appearance' })).toBeInTheDocument()
  expect(within(screen.getByRole('radiogroup', { name: 'View' })).getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'true')
  await user.click(screen.getByRole('searchbox', { name: 'Search' }))
  expect(screen.getByRole('dialog', { name: 'Appearance' })).toBeInTheDocument()
  const cards = within(screen.getByRole('radiogroup', { name: 'View' })).getByRole('radio', { name: 'Cards' })
  await user.click(cards)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Appearance' })).not.toBeInTheDocument()
  expect(cards).toHaveFocus() // focus stays where the user put it, not back on the opener
})

test('a form opened from the keyboard closes Appearance first: + Link with Enter lands in front, focused', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  screen.getAllByRole('button', { name: 'Add link' })[0].focus()
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('dialog', { name: 'Appearance' })).not.toBeInTheDocument()
  const form = screen.getByRole('dialog', { name: 'Add link' })
  await vi.waitFor(() => expect(form).toContainElement(document.activeElement as HTMLElement))
})

test('Appearance closes for a top-bar action that opens a form: + Link opens in front, focused (P2-019)', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  await user.click(screen.getAllByRole('button', { name: 'Add link' })[0])
  expect(screen.queryByRole('dialog', { name: 'Appearance' })).not.toBeInTheDocument()
  const form = screen.getByRole('dialog', { name: 'Add link' })
  await vi.waitFor(() => expect(form).toContainElement(document.activeElement as HTMLElement))
})

test('a top-bar press closes Appearance only when its click lands on the pressed control', async () => {
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  const panel = () => screen.queryByRole('dialog', { name: 'Appearance' })
  const undo = screen.getByRole('button', { name: 'Undo' })
  // a cancelled press (a scroll or gesture took it): a later click elsewhere does nothing
  fireEvent.pointerDown(undo)
  fireEvent.pointerCancel(undo)
  fireEvent.click(document.body)
  expect(panel()).toBeInTheDocument()
  // pressed here, released on another control: not this press's click
  fireEvent.pointerDown(undo)
  fireEvent.click(screen.getByRole('button', { name: 'Redo' }))
  expect(panel()).toBeInTheDocument()
  // a whole press on it: the action runs, then the panel closes
  fireEvent.pointerDown(undo)
  fireEvent.click(undo)
  expect(panel()).not.toBeInTheDocument()
})
