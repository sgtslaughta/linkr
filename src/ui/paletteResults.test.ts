import { paletteResults } from './paletteResults'
import { buildCommands } from './commands'
import { SAMPLE } from '../sample'

const noop = () => {}
const cmds = buildCommands({ newLink: noop, newGroup: noop, trash: noop, toggleYaml: noop, undo: noop, redo: noop })
const run = (q: string) => {
  const r = paletteResults(SAMPLE, q, cmds)
  const flat = r.sections.flatMap((s) => s.options)
  return { ...r, def: flat[r.best] }
}

test('an exact shortname is first and the default', () => {
  const r = run('rs')
  expect(r.best).toBe(0)
  expect(r.def).toMatchObject({ kind: 'link', link: { title: 'Rust std docs' } })
})

test('an exact group name is the default and its section comes first', () => {
  const r = run('rust')
  expect(r.sections[0].label).toBe('Groups')
  expect(r.best).toBe(0)
  expect(r.def).toMatchObject({ kind: 'group', path: 'Dev / Rust' })
})

test('a command word match is the default and its section comes first', () => {
  const r = run('open')
  expect(r.sections[0].label).toBe('Commands')
  expect(r.def).toMatchObject({ kind: 'command', command: { label: 'Open Trash' } })
})

test('otherwise links lead and the first one is the default', () => {
  const r = run('crates')
  expect(r.sections[0].label).toBe('Links')
  expect(r.best).toBe(0)
})
