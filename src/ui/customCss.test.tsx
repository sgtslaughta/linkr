import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { del, get } from 'idb-keyval'
import { emptyCollection } from '../model/types'
import { useSources } from '../storage/connect'
import { allowCss, getCssAllowed } from '../storage/sources'
import type { SourceConfig } from '../storage/types'
import { useLibrary } from '../store/library'
import { currentCustomCss, useCustomCssProblems } from './CustomCssStyle'
import { Shell } from './Shell'

const own: SourceConfig = { id: 's_own', name: 'Mine', kind: 'idb' }
const third: SourceConfig = { id: 's_url', name: 'Team links', kind: 'url', url: 'https://x.test/linkr.yaml' }

function load(customCss: string, src: SourceConfig) {
  act(() => {
    useSources.setState({ ready: true, sources: [src], activeId: src.id, sample: false })
    const c = emptyCollection()
    c.settings.theme = { customCss }
    useLibrary.getState().load(c)
  })
}

beforeEach(async () => {
  await del('device:css-allowed')
})

test('own source: scoped CSS is adopted, removed on unmount', async () => {
  load('a{color:red}', own)
  const { unmount } = render(<Shell />)
  await waitFor(() => expect(currentCustomCss()).toContain('[data-lr-root]'))
  expect(document.adoptedStyleSheets).toHaveLength(1)
  expect(document.querySelector('[data-lr-root]')).not.toBeNull()
  expect(document.querySelector('style')).toBeNull()
  expect(screen.queryByRole('region', { name: 'Custom CSS' })).toBeNull()
  unmount()
  expect(currentCustomCss()).toBeNull()
  expect(document.adoptedStyleSheets).toHaveLength(0)
})

test('url source: banner until allowed; Allow applies it and remembers the hash', async () => {
  const user = userEvent.setup()
  load('a{color:red}', third)
  const { unmount } = render(<Shell />)
  const region = await screen.findByRole('region', { name: 'Custom CSS' })
  expect(region).toHaveTextContent('This collection includes custom CSS from Team links. Allow it on this device?')
  expect(currentCustomCss()).toBeNull()
  const allow = screen.getByRole('button', { name: 'Allow' })
  expect(allow).toHaveAttribute('title')
  expect(screen.getByRole('button', { name: 'Keep off' })).toHaveAttribute('title')
  await user.click(allow)
  await waitFor(() => expect(currentCustomCss()).toContain('[data-lr-root]'))
  expect(screen.queryByRole('region', { name: 'Custom CSS' })).toBeNull()
  expect(await get('device:css-allowed')).toHaveLength(1)
  unmount()
})

test('Keep off hides the banner without persisting a refusal; changed CSS asks again', async () => {
  const user = userEvent.setup()
  load('b{color:red}', third)
  const { unmount } = render(<Shell />)
  await user.click(await screen.findByRole('button', { name: 'Keep off' }))
  expect(screen.queryByRole('region', { name: 'Custom CSS' })).toBeNull()
  expect(currentCustomCss()).toBeNull()
  expect(await get('device:css-allowed')).toBeUndefined()
  load('b{color:blue}', third)
  expect(await screen.findByRole('region', { name: 'Custom CSS' })).toBeInTheDocument()
  unmount()
})

test('problems are exposed, cleaned CSS still applies', async () => {
  let seen: string[] = []
  function Probe() {
    seen = useCustomCssProblems()
    return null
  }
  load('@import url(x.css); a{color:red}', own)
  const { unmount } = render(<><Shell /><Probe /></>)
  await waitFor(() => expect(seen).toEqual(['Removed @import']))
  expect(currentCustomCss()).toContain('color:red')
  unmount()
})

test('consent list keeps the newest 50 hashes', async () => {
  for (let i = 0; i < 52; i++) await allowCss(`h${i}`)
  await allowCss('h5')
  const l = await getCssAllowed()
  expect(l).toHaveLength(50)
  expect(l.at(-1)).toBe('h5')
  expect(l).not.toContain('h0')
  expect(l).not.toContain('h1')
})
