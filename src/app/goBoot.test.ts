import { clear } from 'idb-keyval'
import { beforeEach, expect, test, vi } from 'vitest'
import { encrypt } from '../crypto/crypto'
import { emptyCollection, type Collection } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { setActive, writeCache } from '../storage/sources'
import { tryFastGo } from './goBoot'

const T = '2026-01-01T00:00:00.000Z'
const lib = (): Collection => ({
  ...emptyCollection(),
  groups: [
    {
      id: 'g_aaaaaaaa',
      name: 'G',
      added: T,
      updated: T,
      groups: [],
      links: [
        { id: 'l_aaaaaaa1', url: 'https://github.com', title: 'GitHub', short: 'gh', added: T, updated: T },
        { id: 'l_aaaaaaa2', url: 'javascript:alert(1)', title: 'Bad', short: 'js', added: T, updated: T },
        { id: 'l_aaaaaaa3', url: 'mailto:me@example.com', title: 'Mail', short: 'mail', added: T, updated: T },
        { id: 'l_aaaaaaa4', url: 'file:///home/me/x.txt', title: 'File', short: 'file', added: T, updated: T },
      ],
    },
  ],
})
const route = (q: string) => ({ kind: 'go' as const, q })

beforeEach(async () => {
  await clear()
})

test('a cached short redirects to its URL', async () => {
  await setActive('s1')
  await writeCache('s1', serializeCollection(lib()), 'v1')
  const go = vi.fn()
  expect(await tryFastGo(route(' GH '), go)).toBe(true)
  expect(go).toHaveBeenCalledWith('https://github.com')
})

test('unknown or unsafe short → false, no redirect', async () => {
  await setActive('s1')
  await writeCache('s1', serializeCollection(lib()), 'v1')
  const go = vi.fn()
  expect(await tryFastGo(route('zz'), go)).toBe(false)
  expect(await tryFastGo(route('js'), go)).toBe(false)
  expect(go).not.toHaveBeenCalled()
})

test('mailto: and file: shortnames are left to the app, which stays on screen', async () => {
  await setActive('s1')
  await writeCache('s1', serializeCollection(lib()), 'v1')
  const go = vi.fn()
  expect(await tryFastGo(route('mail'), go)).toBe(false)
  expect(await tryFastGo(route('file'), go)).toBe(false)
  expect(go).not.toHaveBeenCalled()
})

test('no active source, no cache, an encrypted cache, corrupt YAML or another route → false', async () => {
  const go = vi.fn()
  expect(await tryFastGo(route('gh'), go)).toBe(false)
  await setActive('s1')
  expect(await tryFastGo(route('gh'), go)).toBe(false)
  await writeCache('s1', await encrypt(serializeCollection(lib()), 'pw'), 'v1')
  expect(await tryFastGo(route('gh'), go)).toBe(false)
  await writeCache('s1', 'version: 1\ngroups: [[[', 'v1')
  expect(await tryFastGo(route('gh'), go)).toBe(false)
  await writeCache('s1', serializeCollection(lib()), 'v1')
  expect(await tryFastGo({ kind: 'home' }, go)).toBe(false)
  expect(go).not.toHaveBeenCalled()
})
