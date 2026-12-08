import { HELP_TOPICS } from './topics'
import { plain, snippet, split, summary } from './snippet'

const t = (body: string) => ({ id: 'x', title: 'X', keywords: [], body })

test('plain drops markdown but keeps code spans (Q1): links keep their label, figures and fences go', () => {
  expect(plain('See [GitHub](#/help/storage-github) and `linkr.yaml`.\n\n![a](help/x.png "c")\n\n```\ncode\n```\n- item')).toBe('See GitHub and `linkr.yaml`. item')
  expect(plain('## Token rejected\n\nThe `utm_*` and `public_repo`')).toBe('Token rejected. The `utm_*` and `public_repo`')
})

test('summary is the first sentence of the first paragraph, for every topic; code stays code', () => {
  expect(summary(t('One thing. Two things.\n\nMore.'))).toBe('One thing.')
  for (const topic of HELP_TOPICS) expect(summary(topic).length).toBeGreaterThan(10)
  expect(summary(HELP_TOPICS.find((x) => x.id === 'go-links')!)).toContain('`lr gh`')
})

test('snippet starts at the sentence holding the match, else a word start; falls back to the summary', () => {
  expect(snippet(t('First sentence here. The needle is in this one. After.'), 'needle')).toMatch(/^The needle is in this one\./)
  const long = `${'word '.repeat(60)}needle here ${'tail '.repeat(60)}`
  const s = snippet(t(long), 'needle')
  expect(s).toMatch(/^…word .*needle here.*…$/)
  expect(s.length).toBeLessThan(140)
  expect(snippet(t('Short. Body.'), 'zz')).toBe('Short.')
})

test('snippet never splits a code span', () => {
  const s = snippet(t(`${'word '.repeat(40)}\`a b c d needle e\` ${'tail '.repeat(60)}`), 'needle')
  expect(s.split('`').length % 2).toBe(1)
})

test('split marks terms only where they start a word, case kept; stop words and one letter mark nothing', () => {
  expect(split('Find GitHub tokens', 'github token')).toEqual(['Find ', 'GitHub', ' ', 'token', 's'])
  expect(split('already lr', 'lr')).toEqual(['already ', 'lr', ''])
  expect(split('a.b (c)', 'a.b (c)')).toEqual(['a.b (c)'])
  expect(split('plain', '')).toEqual(['plain'])
})
