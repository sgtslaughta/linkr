import { expect, test } from 'vitest'
import { opensearchXml } from './opensearch'

test('the template points at the site with ?go=', () => {
  const x = opensearchXml('https://u.example/linkr/')
  expect(x).toContain('template="https://u.example/linkr/?go={searchTerms}"')
  expect(x).toContain('<ShortName>Linkr</ShortName>')
  expect(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
})

test('the site URL is XML-escaped', () => {
  expect(opensearchXml('https://a.example/?x&y')).toContain('https://a.example/?x&amp;y?go=')
  expect(opensearchXml('https://a.example/"<')).toContain('https://a.example/&quot;&lt;?go=')
})
