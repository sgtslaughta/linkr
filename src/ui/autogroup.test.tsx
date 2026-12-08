import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { Toaster } from './kit/toast'
import { useLibrary } from '../store/library'
import { SAMPLE } from '../sample'

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const dev = () => useLibrary.getState().collection.groups.find((g) => g.name === 'Dev')!

function setup(github: boolean) {
  const c = structuredClone(SAMPLE)
  const d = c.groups.find((g) => g.name === 'Dev')!
  const t = '2025-01-01T00:00:00Z'
  const mk = (id: string, url: string) => ({ id, url, title: id, added: t, updated: t })
  d.links.push(mk('l_zz1', github ? 'https://zz.example/a' : 'https://one.example/a'), mk('l_zz2', github ? 'https://zz.example/b' : 'https://two.example/b'))
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
  render(
    <>
      <Shell />
      <Toaster />
    </>,
  )
  return userEvent.setup()
}
const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(screen.getByRole('button', { name: /Auto-group/ }))
  await user.click(screen.getByRole('radio', { name: 'This group' }))
}

test('preview, apply, toast, undo', async () => {
  const user = setup(true)
  await openDialog(user)
  expect(screen.getByRole('radiogroup', { name: 'Scope' })).toBeInTheDocument()
  expect(screen.getByText(/^zz\.example · 2 links \(new\)$/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Apply' }))
  expect(screen.getAllByText('Grouped 2 links into 1 group').length).toBeGreaterThan(0)
  expect(dev().groups.map((g) => g.name)).toContain('zz.example')
  await user.click(screen.getAllByText('Undo')[0])
  expect(dev().groups.map((g) => g.name)).not.toContain('zz.example')
  expect(dev().links.map((l) => l.id)).toEqual(expect.arrayContaining(['l_zz1', 'l_zz2']))
})

test('empty plan explains and disables Apply', async () => {
  const user = setup(false)
  await openDialog(user)
  expect(screen.getByText('Nothing to group: no domain has 2 or more links.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Apply' })).toBeOff()
  // the other options are actions (P2-075)
  await user.click(screen.getByRole('button', { name: 'Group by type' }))
  expect(screen.getByRole('radio', { name: 'Type' })).toBeChecked()
})

test('read-only library offers no Auto-group', async () => {
  const user = setup(true)
  act(() => useLibrary.setState({ readOnly: true }))
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  expect(screen.queryByRole('button', { name: /Auto-group/ })).toBeNull()
  act(() => useLibrary.setState({ readOnly: false }))
})
