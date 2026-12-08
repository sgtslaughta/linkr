import { describe, expect, it } from 'vitest'
import { HELP_TOPICS } from './topics'
import { SCHEMA_FIELDS, schemaMarkdown } from './schema'
import { searchHelp } from './search'
import { parseCollection } from '../model/yaml'
import { FORMAT_VERSION } from '../model/types'
import { TOKEN_HOWTO } from '../storage/writeProbe'
import { TOKEN_HINT } from '../ui/sourceForm'

const IDS = [
  'getting-started', 'tour', 'keyboard-shortcuts', 'groups-and-links', 'views', 'search-operators',
  'smart-collections', 'go-links', 'bookmarklet', 'import-export', 'trash-and-archive', 'auto-group',
  'themes', 'custom-css', 'yaml-editor', 'yaml-schema', 'storage-overview', 'storage-device', 'storage-file',
  'storage-url', 'storage-github', 'storage-gitlab', 'storage-s3', 'encryption', 'sync-and-conflicts', 'offline',
  'privacy-security', 'troubleshooting',
]
const byId = (id: string) => HELP_TOPICS.find((t) => t.id === id)!

describe('help topics', () => {
  it('has exactly the listed ids, in order, unique', () => {
    expect(HELP_TOPICS.map((t) => t.id)).toEqual(IDS)
    expect(new Set(IDS).size).toBe(IDS.length)
  })

  it('related and in-body links target existing topics', () => {
    const ids = new Set(IDS)
    for (const t of HELP_TOPICS) {
      for (const r of t.related ?? []) expect(ids, `${t.id} related ${r}`).toContain(r)
      for (const m of t.body.matchAll(/\]\(#\/help\/([^)]+)\)/g)) expect(ids, `${t.id} links ${m[1]}`).toContain(m[1])
    }
  })

  it('every topic has a title, keywords and a body', () => {
    for (const t of HELP_TOPICS) {
      expect(t.title).toBeTruthy()
      expect(t.keywords.length).toBeGreaterThan(0)
      expect(t.body.length).toBeGreaterThan(40)
    }
  })

  it('schema covers required paths and renders into yaml-schema', () => {
    const paths = SCHEMA_FIELDS.map((f) => f.path)
    for (const p of [
      'version', 'settings.openTabsConfirmAbove', 'settings.iconService', 'settings.theme.customCss',
      'groups[].links[].short', 'groups[].links[].archived', 'trash[].deleted',
    ]) expect(paths).toContain(p)
    expect(new Set(paths).size).toBe(paths.length)
    expect(byId('yaml-schema').body).toContain(schemaMarkdown())
  })

  it('115: the documented version is the current file format', () => {
    const v = SCHEMA_FIELDS.find((f) => f.path === 'version')!
    expect(v.default).toBe(String(FORMAT_VERSION))
    expect(v.example).toBe(`version: ${FORMAT_VERSION}`)
  })

  it('035: settings.view documents all four views with their labels', () => {
    const v = SCHEMA_FIELDS.find((f) => f.path === 'settings.view')!
    expect(v.type).toBe('cards | table | start | miller')
    for (const s of ['`cards` (Cards', '`table` (Table', '`start` (Columns', '`miller` (Start']) expect(v.desc).toContain(s)
  })

  it('yaml-schema example parses cleanly', () => {
    const yaml = /```\n([\s\S]*?)```/.exec(byId('yaml-schema').body)![1]
    const r = parseCollection(yaml)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.issues.filter((i) => i.message !== 'Missing id')).toEqual([])
    expect(r.collection.groups[0].groups[0].links[0].short).toBe('gh')
  })

  it('keyboard topic is generated from the keymap', () => {
    expect(byId('keyboard-shortcuts').body).toContain('Command palette')
    expect(byId('keyboard-shortcuts').body).toContain('Open all in tabs')
  })

  it('storage guides name the token permissions', () => {
    const gh = byId('storage-github').body
    expect(gh).toContain('Gists')
    expect(gh).toContain('Contents')
    expect(gh).toContain('unlisted, not private')
    expect(byId('storage-gitlab').body).toContain('`api`')
    expect(byId('encryption').body).toMatch(/cannot be recovered/)
  })
})

describe('searchHelp', () => {
  it('ranks storage guides for "token"', () => {
    const top = searchHelp('token').slice(0, 3).map((t) => t.id)
    expect(['storage-github', 'storage-gitlab']).toContain(top[0])
    expect(top).toContain('storage-github')
    expect(top).toContain('storage-gitlab')
  })
  it('finds search operators', () => {
    expect(searchHelp('operators')[0].id).toBe('search-operators')
  })
  it('empty query returns all topics in order', () => {
    expect(searchHelp('')).toEqual(HELP_TOPICS)
    expect(searchHelp('   ')).toHaveLength(HELP_TOPICS.length)
  })
  it('handles unicode terms and ignores 1-char body matches', () => {
    expect(searchHelp('passphrase')[0].id).toBe('encryption')
    expect(searchHelp('é')).toEqual([])
  })
  it('no match returns empty', () => {
    expect(searchHelp('zzqxv')).toEqual([])
  })
  it('I1: question words drop out and every term must match; a title hit outranks body text', () => {
    expect(searchHelp('how do i sync')[0].id).toBe('sync-and-conflicts')
    for (const q of ['go link', 'go-link']) {
      expect(searchHelp(q)[0].id).toBe('go-links')
      expect(searchHelp(q).length).toBeLessThan(HELP_TOPICS.length)
    }
    expect(searchHelp('i')).toEqual([]) // one letter matches nothing, not every "Import…"
  })
  it('I1: when no topic holds every term, topics holding the most terms show', () => {
    const r = searchHelp('encryption zzqxv')
    expect(r[0].id).toBe('encryption')
  })
  it('forgives a typo: one edit from 4 letters, two from 7', () => {
    expect(searchHelp('bookmarklt')[0].id).toBe('bookmarklet')
    expect(searchHelp('shorcut')[0].id).toBe('keyboard-shortcuts')
    expect(searchHelp('encript')[0].id).toBe('encryption')
    expect(searchHelp('gitub')[0].id).toBe('storage-github')
    expect(searchHelp('gti')).toEqual([]) // 3 letters: exact only
  })
  it('body text matches at word starts only ("lr" is not in "already")', () => {
    const hits = searchHelp('lr').map((t) => t.id)
    expect(hits).toContain('go-links')
    expect(hits).not.toContain('import-export')
  })
})

it('typed commands in help steps and walkthrough captions are code (Q1: lr never reads Ir)', () => {
  const go = HELP_TOPICS.find((t) => t.id === 'go-links')!.body
  expect(go).toContain('type `lr lin` in the address bar')
  expect(go).toContain('keyword `lr`')
  expect(go).not.toMatch(/type lr |keyword lr\b/)
})

describe('Gist token (Q8): help, wizard hint and write check recommend the same token', () => {
  it('fine-grained with Gists: Read and write first, the classic gist scope as the one-line alternative', () => {
    const help = HELP_TOPICS.find((t) => t.id === 'storage-github')!.body
    const gistPart = help.slice(help.indexOf('For a Gist:'), help.indexOf('For a repository file:'))
    for (const [where, text] of [['help', gistPart], ['wizard hint', TOKEN_HINT.gist!], ['write check', TOKEN_HOWTO.gist!]]) {
      expect(text, where).toMatch(/[Ff]ine-grained/)
      expect(text, where).toMatch(/Gists(:| to) Read and write/)
      expect(text, where).toMatch(/classic.*gist`? scope/)
      expect(text.search(/Gists(:| to) Read and write/), where).toBeLessThan(text.indexOf('classic'))
    }
  })
})
