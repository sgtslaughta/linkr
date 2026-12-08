import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { del, get } from 'idb-keyval'
import { emptyCollection } from '../model/types'
import { useSources } from '../storage/connect'
import { allowCss, getCssAllowed } from '../storage/sources'
import type { SourceConfig } from '../storage/types'
import { useLibrary } from '../store/library'
import { containedSheet, currentCustomCss, useCustomCssProblems } from './CustomCssStyle'
import { Shell } from './Shell'
import { tipText } from './tooltip/testkit'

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
  expect(region).toHaveTextContent('This library includes custom CSS from Team links. It stays off until you allow it on this device.')
  expect(currentCustomCss()).toBeNull()
  const allow = screen.getByRole('button', { name: 'Allow on this device' })
  expect(tipText(allow)).toBeTruthy()
  expect(tipText(screen.getByRole('button', { name: 'Keep off' }))).toBeTruthy()
  // P3-011: the pair sits in one actions group, so it wraps as a unit
  expect(allow.closest('.banner-acts')).toBe(screen.getByRole('button', { name: 'Keep off' }).closest('.banner-acts'))
  expect(allow.closest('.banner-acts')).not.toBeNull()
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

test('remote kinds and ?demo=1 with an active source still ask', async () => {
  window.history.replaceState(null, '', '/?demo=1')
  try {
    load('c{color:red}', { id: 's_g', name: 'Some gist', kind: 'gist', gistId: 'abc' })
    const { unmount } = render(<Shell />)
    expect(await screen.findByRole('region', { name: 'Custom CSS' })).toHaveTextContent('custom CSS from Some gist')
    expect(currentCustomCss()).toBeNull()
    unmount()
  } finally {
    window.history.replaceState(null, '', '/')
  }
})

test('without constructable stylesheets the CSS is inert and the app stays up', async () => {
  let seen: string[] = []
  function Probe() {
    seen = useCustomCssProblems()
    return null
  }
  const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'adoptedStyleSheets')!
  delete (Document.prototype as { adoptedStyleSheets?: unknown }).adoptedStyleSheets
  try {
    load('a{color:red}', own)
    const { unmount } = render(<><Shell /><Probe /></>)
    await waitFor(() => expect(seen).toEqual(['Custom CSS needs a newer browser']))
    expect(currentCustomCss()).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Library' })).toBeInTheDocument()
    unmount()
  } finally {
    Object.defineProperty(Document.prototype, 'adoptedStyleSheets', desc)
  }
})

test('a sheet with any top-level rule besides @scope / @keyframes is rejected', () => {
  expect(containedSheet('@keyframes s{to{opacity:0}}\n@scope ([data-lr-root]){a{color:red}}')).toBeInstanceOf(CSSStyleSheet)
  expect(containedSheet('@scope ([data-lr-root]){a{color:red}} html{color:red}')).toBeNull()
  expect(containedSheet('@media all{a{color:red}}')).toBeNull()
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
