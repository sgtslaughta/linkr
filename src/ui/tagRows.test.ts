import { tagRows } from './tagRows'

const counts: [string, number][] = [['work', 2], ['dev/rust', 5], ['dev-ops', 1], ['dev', 3], ['Dev/Frontend', 4], ['dev/rust/async', 1]]

test('sorts by path segment so children follow their parent, nested under it', () => {
  expect(tagRows(counts, '').map((r) => [r.tag, r.label, r.depth])).toEqual([
    ['dev', 'dev', 0],
    ['Dev/Frontend', 'Dev/Frontend', 0],
    ['dev/rust', 'rust', 1],
    ['dev/rust/async', 'async', 2],
    ['dev-ops', 'dev-ops', 0],
    ['work', 'work', 0],
  ])
})

test('filters case-insensitively on the whole path; a match without its parent shows its full path', () => {
  expect(tagRows(counts, 'RUST').map((r) => [r.tag, r.label, r.depth, r.n])).toEqual([
    ['dev/rust', 'dev/rust', 0, 5],
    ['dev/rust/async', 'async', 1, 1],
  ])
  expect(tagRows(counts, '  nope ')).toEqual([])
})
