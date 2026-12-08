import { HELP_TOPICS } from './topics'
import { plain, snippet, split, summary } from './snippet'

const t = (body: string) => ({ id: 'x', title: 'X', keywords: [], body })

test('plain drops markdown: links keep their label, figures and code fences go', () => {
  expect(plain('See [GitHub](#/help/storage-github) and `linkr.yaml`.\n\n![a](help/x.png "c")\n\n```\ncode\n```\n- item')).toBe('See GitHub and linkr.yaml. item')
  expect(plain('## Token rejected\n\nThe `utm_*` and `public_repo`')).toBe('Token rejected. The utm_* and public_repo')
})

test('summary is the first sentence of the first paragraph, for every topic', () => {
  expect(summary(t('One thing. Two things.\n\nMore.'))).toBe('One thing.')
  for (const topic of HELP_TOPICS) expect(summary(topic).length).toBeGreaterThan(10)
})

test('snippet shows the body around the first match, else the summary', () => {
  const long = `${'word '.repeat(60)}needle here ${'tail '.repeat(60)}`
  const s = snippet(t(long), 'needle')
  expect(s).toMatch(/^….*needle here.*…$/)
  expect(s.length).toBeLessThan(110)
  expect(snippet(t('Short. Body.'), 'zz')).toBe('Short.')
})

test('split marks every term, case kept, odd parts are matches; one-letter terms and punctuation mark nothing', () => {
  expect(split('Find GitHub tokens', 'github token')).toEqual(['Find ', 'GitHub', ' ', 'token', 's'])
  expect(split('a.b (c)', 'a.b (c)')).toEqual(['a.b (c)'])
  expect(split('plain', '')).toEqual(['plain'])
})
