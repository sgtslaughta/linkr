import { beforeEach, describe, expect, it } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { HELP_TOPICS } from './topics'
import { TIPS, tipFor } from './tips'

beforeEach(() => useLibrary.getState().load(structuredClone(SAMPLE)))

describe('tipFor', () => {
  it('formats the palette shortcut per platform', () => {
    expect(tipFor('search', undefined, true).shortcut).toBe('⌘K')
    expect(tipFor('search', undefined, false).shortcut).toBe('Ctrl+K')
  })
  it('follows rebinding', () => {
    useLibrary.getState().edit((c) => void (c.settings.shortcuts = { palette: 'mod+p' }))
    expect(tipFor('search', undefined, true).shortcut).toBe('⌘P')
  })
  it('lists every alternative', () => expect(tipFor('delete', undefined, false).shortcut).toBe('Delete / Backspace'))
  it('has no shortcut for plain controls and throws on unknown ids', () => {
    expect(tipFor('copyUrl').shortcut).toBeUndefined()
    expect(() => tipFor('nope')).toThrow(/nope/)
  })
})

describe('TIPS', () => {
  it.each(Object.entries(TIPS))('%s follows the copy rules', (_id, t) => {
    expect(t.label.length).toBeLessThanOrEqual(60)
    expect(t.label).not.toMatch(/\.$/)
    expect(t.label[0]).toBe(t.label[0].toUpperCase())
    if (t.help) expect(HELP_TOPICS.map((h) => h.id)).toContain(t.help)
  })
  it('has the required labels', () => {
    expect(TIPS.search.label).toBe('Search links, groups and commands')
    // R4: the spec's names stay; each switch says what its view shows
    expect(TIPS['view.cards'].label).toBe('Cards view: links as cards, one group at a time')
    expect(TIPS['view.table'].label).toBe('Table view: sortable rows with a detail panel')
    expect(TIPS['view.start'].label).toBe('Columns view: groups side by side, each a column of links')
    expect(TIPS['view.miller'].label).toBe('Start view: walk from the library down, column by column')
    expect(TIPS.delete.label).toBe('Move to Trash (kept for 30 days)')
  })
})
