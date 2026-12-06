import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { findLink } from '../model/tree'
import { loadAllGlyphs } from '../icons/glyphs'
import { LinkForm } from './LinkForm'

const LINK = 'l_00000001'
const icon = () => findLink(useLibrary.getState().collection, LINK)!.link.icon

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

async function open() {
  const user = userEvent.setup()
  render(<LinkForm linkId={LINK} onClose={() => {}} />)
  await user.click(screen.getByRole('button', { name: /^Icon\b/ }))
  await act(() => loadAllGlyphs())
  return { user, p: within(screen.getByRole('dialog', { name: 'Choose icon' })) }
}

test('Logos and Fun sections join the jump bar once loaded', async () => {
  const { p } = await open()
  expect(p.queryByRole('status')).not.toBeInTheDocument()
  expect(p.getByRole('button', { name: /^Logos \(full colour\), [\d,]+$/ })).toBeInTheDocument()
  expect(p.getByRole('button', { name: /^Fun \(Fluent Emoji\), [\d,]+$/ })).toBeInTheDocument()
})

test('search "fire" picks the fun emoji and saves it; it renders as a full-colour svg', async () => {
  const { user, p } = await open()
  await user.type(p.getByRole('combobox'), 'fire')
  const top = p.getAllByRole('option')[1]
  expect(top).toHaveAccessibleName('fun:fire')
  expect(top.querySelector('svg path')).not.toBeNull()
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBe('fun:fire')
})

test('a brand icon can be switched to mono', async () => {
  act(() => useLibrary.getState().edit((d) => void (findLink(d, LINK)!.link.icon = 'simple:github')))
  const user = userEvent.setup()
  render(<LinkForm linkId={LINK} onClose={() => {}} />)
  await user.click(screen.getByRole('checkbox', { name: /Mono/ }))
  expect(screen.getByRole('button', { name: /^Icon\b/ })).toHaveAccessibleName('Icon mono:github')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBe('mono:github')
})
