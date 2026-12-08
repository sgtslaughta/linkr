import { expect, test } from 'vitest'
import { BUILTIN_TYPES } from './detect'
import { linkType, typeName } from './linkType'
import { DEFAULT_SETTINGS, type Link } from './types'

const l = (url: string, extra: Partial<Link> = {}): Link => ({ id: url, url, title: url, added: '', updated: '', ...extra })

test('linkType detects from the host, explicit type wins, unknown is empty', () => {
  expect(linkType(l('https://github.com/x'), DEFAULT_SETTINGS)).toBe('repo')
  expect(linkType(l('https://unknown.example/'), DEFAULT_SETTINGS)).toBe('')
  expect(linkType(l('not a url'), DEFAULT_SETTINGS)).toBe('')
  expect(linkType(l('https://github.com/x', { type: 'docs' }), DEFAULT_SETTINGS)).toBe('docs')
})

test('typeName uses the type list, else capitalizes the id', () => {
  expect(typeName('repo', DEFAULT_SETTINGS)).toBe(BUILTIN_TYPES.find((t) => t.id === 'repo')!.name)
  expect(typeName('zzz', DEFAULT_SETTINGS)).toBe('Zzz')
  expect(typeName('games', { ...DEFAULT_SETTINGS, types: [{ id: 'games', name: 'Gaming' }] })).toBe('Gaming')
})
