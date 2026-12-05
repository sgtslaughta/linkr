import { describe, expect, it } from 'vitest'
import { parseImportFile } from './file'
import { parseNetscape } from './netscape'
import { FIXTURE } from './fixtures'
import { encrypt } from '../crypto/crypto'

const T = '2024-01-01T00:00:00.000Z'
const yaml = `groups:\n  - id: g_1\n    name: A\n    added: ${T}\n    updated: ${T}\n    links:\n      - id: l_1\n        url: https://a.com\n        title: A\n        added: ${T}\n        updated: ${T}\n`
const json = JSON.stringify({ groups: [{ id: 'g_1', name: 'A', added: T, updated: T, links: [{ id: 'l_1', url: 'https://a.com', title: 'A', added: T, updated: T }] }] })

describe('parseImportFile', () => {
  it('parses html', () => {
    expect(parseImportFile('b.html', FIXTURE)).toEqual(parseNetscape(FIXTURE))
    expect(parseImportFile('b.txt', '  <!doctype netscape-bookmark-file-1><DL></DL>')).toMatchObject({ format: 'html' })
  })
  it('parses yaml and json, stripping ids', () => {
    const y = parseImportFile('x.yaml', yaml)
    expect(y).toMatchObject({ format: 'linkr', root: { links: [] } })
    if ('error' in y) throw new Error(y.error)
    expect(y.root.groups[0].name).toBe('A')
    expect(JSON.stringify(y)).not.toContain('"id"')
    expect(parseImportFile('x.json', json)).toEqual(y)
  })
  it('counts unsafe links as skipped', () => {
    const r = parseImportFile('x.yml', 'groups:\n  - name: A\n    links:\n      - url: "javascript:1"\n        title: t\n')
    expect(r).toMatchObject({ skipped: [{ url: 'groups[0].links[0]', reason: 'Unsafe URL' }] })
    const t = parseImportFile('x.yml', 'groups: []\ntrash:\n  - from: g\n    item: { url: "javascript:1", title: t }\n')
    expect(t).toMatchObject({ skipped: [] })
  })
  it('rejects encrypted', async () => {
    expect(parseImportFile('x.yaml', await encrypt('groups: []', 'pw'))).toEqual({
      error: 'This file is encrypted. Open it as a source instead.',
    })
  })
  it('rejects other types', () => {
    expect(parseImportFile('x.txt', 'hi')).toEqual({ error: 'Choose a bookmarks HTML file, or a Linkr .yaml or .json file.' })
  })
})
