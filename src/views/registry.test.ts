import { expect, test } from 'vitest'
import { findGroup } from '../model/tree'
import type { Group } from '../model/types'
import { SAMPLE } from '../sample'
import { effectiveView, rememberView, VIEWS } from './registry'

const DEV = 'g_00000002'
const gamesId = () => SAMPLE.groups.find((g) => g.name === 'Games')!.id

function lib(view: string | undefined, devView?: string) {
  const c = structuredClone(SAMPLE)
  c.settings.view = view as never
  if (devView) (findGroup(c, DEV) as Group).view = devView as never
  return c
}

test('VIEWS lists the four views; cards and table are built', () => {
  expect(VIEWS.map((v) => [v.id, v.label])).toEqual([['cards', 'Cards'], ['table', 'Table'], ['start', 'Start'], ['miller', 'Columns']])
  expect(VIEWS.filter((v) => v.available).map((v) => v.id)).toEqual(['cards', 'table'])
})

test('effectiveView: group view, else settings view, else cards; unknown is cards', () => {
  const c = lib('table', 'miller')
  expect(effectiveView(c, DEV)).toBe('miller')
  expect(effectiveView(c, gamesId())).toBe('table')
  expect(effectiveView(c, null)).toBe('table')
  expect(effectiveView(lib('bogus'), null)).toBe('cards')
  expect(effectiveView(lib(undefined), DEV)).toBe('cards')
})

test('group.view is not inherited by subgroups', () => {
  const c = lib('table', 'miller')
  const rust = (findGroup(c, DEV) as Group).groups[0]
  expect(effectiveView(c, rust.id)).toBe('table')
})

test('rememberView writes the group, or settings with no group', () => {
  const c = lib(undefined)
  rememberView(c, DEV, 'table')
  expect((findGroup(c, DEV) as Group).view).toBe('table')
  expect(c.settings.view).toBeUndefined()
  rememberView(c, null, 'start')
  expect(c.settings.view).toBe('start')
})
