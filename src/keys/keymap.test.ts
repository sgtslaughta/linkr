import { ACTIONS, DEFAULT_SHORTCUTS, comboFromEvent, findConflicts, formatCombo, matchesCombo, resolveShortcuts } from './keymap'

const ev = (key: string, o: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...o,
})

test('mod maps to meta on mac, ctrl elsewhere', () => {
  expect(matchesCombo(ev('k', { metaKey: true }), 'mod+k', true)).toBe(true)
  expect(matchesCombo(ev('k', { metaKey: true }), 'mod+k', false)).toBe(false)
  expect(matchesCombo(ev('k', { ctrlKey: true }), 'mod+k', false)).toBe(true)
})

test('shift handling, named keys, alternatives', () => {
  expect(matchesCombo(ev('?', { shiftKey: true }), '?', false)).toBe(true)
  expect(matchesCombo(ev('J', { shiftKey: true }), 'j', false)).toBe(false)
  expect(matchesCombo(ev('Enter'), 'enter', false)).toBe(true)
  expect(matchesCombo(ev('y', { ctrlKey: true }), 'mod+shift+z ctrl+y', false)).toBe(true)
  expect(matchesCombo(ev('j', { ctrlKey: true }), 'j', false)).toBe(false)
})

test('resolveShortcuts overlays defaults and drops unknown keys', () => {
  const r = resolveShortcuts({ palette: 'mod+p', bogus: 'x' })
  expect(r.palette).toBe('mod+p')
  expect(r.openGroup).toBe('o')
  expect('bogus' in r).toBe(false)
  expect(Object.keys(r)).toEqual(ACTIONS)
})

test('findConflicts reports pairs sharing an alternative', () => {
  expect(findConflicts({ ...DEFAULT_SHORTCUTS, edit: 'j' })).toEqual([['next', 'edit']])
  expect(findConflicts(DEFAULT_SHORTCUTS)).toEqual([])
})

test('formatCombo', () => {
  expect(formatCombo('mod+shift+z', true)).toBe('⇧⌘Z')
  expect(formatCombo('mod+shift+z', false)).toBe('Ctrl+Shift+Z')
  expect(formatCombo('enter', false)).toBe('Enter')
  expect(formatCombo('delete', true)).toBe('Delete')
  expect(formatCombo('mod+shift+z ctrl+y', false)).toBe('Ctrl+Shift+Z')
})

test('comboFromEvent', () => {
  expect(comboFromEvent(ev('k', { ctrlKey: true }), false)).toBe('mod+k')
  expect(comboFromEvent(ev('k', { metaKey: true }), true)).toBe('mod+k')
  expect(comboFromEvent(ev('Shift', { shiftKey: true }), false)).toBeNull()
  expect(comboFromEvent(ev('Z', { ctrlKey: true, shiftKey: true }), false)).toBe('mod+shift+z')
  expect(comboFromEvent(ev('?', { shiftKey: true }), false)).toBe('?')
})
