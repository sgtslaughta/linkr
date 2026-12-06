import { moveTree, visible } from './moveTree'
import { SAMPLE } from '../sample'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const g = (n: number) => `g_${n.toString(36).padStart(8, '0')}`
const names = (ns: { name: string }[]) => ns.map((n) => n.name)

test('a link: Top level is the root, its current group is disabled', () => {
  const t = moveTree(SAMPLE, l(1))
  expect(t.name).toBe('GitHub')
  expect(t.here).toBe(g(2))
  expect(t.nodes[0]).toMatchObject({ id: null, name: 'Top level', depth: 0, kids: true, reason: 'Links must be in a group' })
  expect(t.nodes.find((n) => n.id === g(2))).toMatchObject({ depth: 1, kids: true, reason: 'Already in this group' })
  expect(t.nodes.find((n) => n.id === g(3))).toMatchObject({ depth: 2, kids: false, anc: [null, g(2)] })
  expect(t.nodes.find((n) => n.id === g(6))?.reason).toBeUndefined()
})

test('a group: itself and its descendants are disabled, its parent too', () => {
  const t = moveTree(SAMPLE, g(3))
  expect(t.here).toBe(g(2))
  expect(t.nodes.find((n) => n.id === g(3))?.reason).toBe("Can't move a group into itself")
  expect(t.nodes.find((n) => n.id === g(2))?.reason).toBe('Already in this group')
  expect(t.nodes[0].reason).toBeUndefined()
  const top = moveTree(SAMPLE, g(2))
  expect(top.here).toBeNull()
  expect(top.nodes[0].reason).toBe('Already at the top level')
  expect(top.nodes.find((n) => n.id === g(4))?.reason).toBe("Can't move a group into its own subgroup")
})

test('visible: collapsed branches hide their children', () => {
  const { nodes } = moveTree(SAMPLE, l(1))
  expect(names(visible(nodes, new Set([null]), ''))).toEqual(['Top level', 'Pinned', 'Dev', 'Games', 'Reading', 'Work'])
  expect(names(visible(nodes, new Set([null, g(2)]), ''))).toContain('Rust')
  expect(names(visible(nodes, new Set(), ''))).toEqual(['Top level'])
})

test('visible: search keeps matches and their ancestors, ignoring collapse', () => {
  const { nodes } = moveTree(SAMPLE, l(1))
  expect(names(visible(nodes, new Set(), 'rus'))).toEqual(['Top level', 'Dev', 'Rust'])
  expect(visible(nodes, new Set(), 'zzz')).toEqual([])
})
