import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { Link } from '../model/types'
import { LinkIcon } from './LinkIcon'
import { isMissed, recordMiss } from './iconMiss'
import { IMPORTS, loadSet } from './sets'

const real = IMPORTS.fun
beforeEach(() => localStorage.clear())
afterEach(() => void (IMPORTS.fun = real))

const mk = (icon?: string): Link => ({ id: 'l_00000000', url: 'https://zzqq-unknown.test/a', title: 'Zed', icon, added: '', updated: '' })
const srcs = (c: HTMLElement) => [...c.querySelectorAll('img')].map((i) => i.getAttribute('src'))

test('failed favicon is recorded, the next fallback shows, the last is the letter', () => {
  const { container } = render(<LinkIcon link={mk()} iconService="duckduckgo" />)
  expect(srcs(container)).toEqual(['https://zzqq-unknown.test/favicon.ico'])
  fireEvent.error(container.querySelector('img')!)
  expect(isMissed('zzqq-unknown.test')).toBe(true)
  expect(srcs(container)).toEqual(['https://icons.duckduckgo.com/ip3/zzqq-unknown.test.ico'])
  fireEvent.error(container.querySelector('img')!)
  expect(isMissed('duckduckgo:zzqq-unknown.test')).toBe(true)
  expect(container.querySelector('img')).toBeNull()
  expect(container.textContent).toBe('Z')
})

test('a missed host is not requested again; a successful load forgets a miss', () => {
  const { container } = render(<LinkIcon link={mk()} />)
  fireEvent.error(container.querySelector('img')!)
  expect(render(<LinkIcon link={mk()} />).container.querySelector('img')).toBeNull()
  const other = render(<LinkIcon link={{ ...mk(), url: 'https://zzqq-other.test/' }} />)
  recordMiss('zzqq-other.test') // e.g. recorded by another tab while this image was in flight
  fireEvent.load(other.container.querySelector('img')!)
  expect(isMissed('zzqq-other.test')).toBe(false)
})

test('under a glyph wrapper the favicon failure peels to the letter and keeps the glyph', async () => {
  IMPORTS.fun = () => Promise.reject(new Error('blocked'))
  const { container } = render(<LinkIcon link={mk('fun:fire')} />)
  await act(() => loadSet('fun'))
  expect(srcs(container)).toEqual(['https://zzqq-unknown.test/favicon.ico'])
  fireEvent.error(container.querySelector('img')!)
  expect(isMissed('zzqq-unknown.test')).toBe(true)
  expect(container.querySelector('img')).toBeNull()
  expect(container.textContent).toBe('Z')
})

test('P1-010: until the favicon loads, the letter tile stands in (the image stays hidden)', () => {
  const { container } = render(<LinkIcon link={mk()} />)
  const img = container.querySelector('img')!
  expect(img).toHaveAttribute('hidden')
  expect(container.querySelector('.ico-letter')).toHaveAttribute('data-l', 'Z') // drawn by CSS: no stray text in the row
  expect(container.textContent).toBe('')
  fireEvent.load(img)
  expect(img).not.toHaveAttribute('hidden')
  expect(container.querySelector('.ico-letter')).toBeNull()
})
