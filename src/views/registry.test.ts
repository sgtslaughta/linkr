import { expect, test } from 'vitest'
import { findGroup } from '../model/tree'
import type { Group } from '../model/types'
import { SAMPLE } from '../sample'
import { effectiveView, rememberView, VIEWS } from './registry'

const DEV = 'g_00000002'

function lib(view: string | undefined, devView?: string) {
  const c = structuredClone(SAMPLE)
  c.settings.view = view as never
  if (devView) (findGroup(c, DEV) as Group).view = devView as never
  return c
}

test('VIEWS lists the four views; cards, table and start are built', () => {
  expect(VIEWS.map((v) => [v.id, v.label])).toEqual([['cards', 'Cards'], ['table', 'Table'], ['start', 'Start'], ['miller', 'Columns']])
  expect(VIEWS.filter((v) => v.available).map((v) => v.id)).toEqual(['cards', 'table', 'start'])
})

test('effectiveView: the library view, else cards; unknown is cards; group.view is ignored', () => {
  expect(effectiveView(lib('table', 'miller'))).toBe('table')
  expect(effectiveView(lib('bogus'))).toBe('cards')
  expect(effectiveView(lib(undefined, 'table'))).toBe('cards')
})

test('rememberView sets settings.view and drops every group override', () => {
  const c = lib(undefined, 'miller')
  const rust = (findGroup(c, DEV) as Group).groups[0]
  rust.view = 'table'
  rememberView(c, 'table')
  expect(c.settings.view).toBe('table')
  expect((findGroup(c, DEV) as Group).view).toBeUndefined()
  expect('view' in rust).toBe(false)
})
