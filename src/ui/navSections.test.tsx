import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'

const MANY = ['alpha', 'beta', 'gamma', 'delta', 'lang', 'lang/go', 'lang/rust', 'misc', 'ops']

function load(extra: string[] = []) {
  const c = structuredClone(SAMPLE)
  extra.forEach((t, i) => c.groups[0].links.push({ id: `l_tag${i}`, url: `https://t${i}.example.com/`, title: `T ${i}`, tags: [t], added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z' }))
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
  })
}

beforeEach(() => {
  localStorage.clear()
  load()
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const toggle = (name: RegExp) => within(nav()).getByRole('button', { name })
const find = () => within(nav()).getByRole('searchbox', { name: 'Filter tags' })
const tagNames = () => within(nav()).queryAllByRole('button', { name: /^Tag / }).map((b) => b.getAttribute('aria-label'))

test('Tags and Smart collections collapse from their headers, and stay collapsed after a reload', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Shell />)
  for (const name of [/^Tags/, /^Smart collections/]) {
    const b = toggle(name)
    expect(b).toHaveAttribute('aria-expanded', 'true')
    const body = document.getElementById(b.getAttribute('aria-controls')!)!
    expect(body).toBeVisible()
    await user.click(b)
    expect(b).toHaveAttribute('aria-expanded', 'false')
    expect(body).not.toBeVisible()
  }
  expect(toggle(/^Tags/)).toHaveTextContent('4')
  unmount()
  render(<Shell />)
  expect(toggle(/^Tags/)).toHaveAttribute('aria-expanded', 'false')
  expect(toggle(/^Smart collections/)).toHaveAttribute('aria-expanded', 'false')
  expect(tagNames()).toEqual([])
  await user.click(toggle(/^Tags/))
  expect(tagNames()).toHaveLength(4)
})

test('the filter field shows above 6 tags, not at 6', () => {
  const withTags = (n: number) => {
    const c = structuredClone(SAMPLE)
    const clear = (g: (typeof c.groups)[number]): void => { g.links = []; g.groups.forEach(clear) }
    c.groups.forEach(clear)
    Array.from({ length: n }, (_, i) => c.groups[0].links.push({ id: `l_t${i}`, url: `https://t${i}.example.com/`, title: `T ${i}`, tags: [`t${i}`], added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z' }))
    act(() => {
      useLibrary.getState().load(c)
      useLibrary.getState().select({ groupId: null, linkId: null })
    })
  }
  withTags(6)
  const six = render(<Shell />)
  expect(within(nav()).queryByRole('searchbox', { name: 'Filter tags' })).toBeNull()
  six.unmount()

  withTags(7)
  render(<Shell />)
  expect(find()).toBeInTheDocument()
})

test('the filter narrows tags by path; arrows walk into the list; Esc clears', async () => {
  load(MANY)
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(find(), 'RUST')
  expect(tagNames()).toEqual(['Tag dev/rust, 6 links', 'Tag lang/rust, 1 links'])
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toHaveAccessibleName('Tag dev/rust, 6 links')
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toHaveAccessibleName('Tag lang/rust, 1 links')
  await user.keyboard('{ArrowUp}{ArrowUp}')
  expect(document.activeElement).toBe(find())
  await user.keyboard('{Escape}')
  expect(find()).toHaveValue('')
  expect(tagNames()).toHaveLength(13)
  await user.type(find(), 'zzz')
  expect(within(nav()).getByText('No tags match')).toBeInTheDocument()
})

test('the active tag stays pinned when the filter hides it, with a clear', async () => {
  load(MANY)
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('button', { name: /^Tag work/ }))
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('tag:work')
  await user.type(find(), 'rust')
  expect(within(nav()).getByRole('button', { name: /^Tag work/ })).toHaveAttribute('aria-pressed', 'true')
  await user.click(within(nav()).getByRole('button', { name: 'Clear tag work' }))
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('')
})

test('the tag list is one Tab stop (roving), and an empty section shows no count', async () => {
  load(MANY)
  const user = userEvent.setup()
  render(<Shell />)
  const stops = () => [...document.querySelectorAll('#nav-tags-list .nav-item')].filter((b) => b.getAttribute('tabindex') === '0')
  expect(stops()).toHaveLength(1)
  await user.click(find())
  await user.keyboard('{ArrowDown}{End}')
  expect(stops()).toEqual([document.activeElement])
  expect(toggle(/^Smart collections/).querySelector('.count')).toBeNull()
})
