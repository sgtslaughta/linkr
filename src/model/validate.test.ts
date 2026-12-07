import { describe, expect, it } from 'vitest'
import { addGroup, addLink } from './tree'
import { emptyCollection } from './types'
import {
  validateColor, validateGistId, validateGithubToken, validateGitlabToken, validateHost, validatePassphrase, validateShort, validateTag, validateTags, validateUrl, NOT_A_URL,
} from './validate'

const col = emptyCollection()
const own = addLink(col, addGroup(col, null, 'G'), { url: 'https://doc.rust-lang.org/std', title: 'Rust std docs', short: 'rs' })

describe('validate', () => {
  it('url', () => {
    expect(validateUrl('')).toEqual({ error: 'Enter a URL' })
    expect(validateUrl('javascript:alert(1)')).toEqual({ error: 'Only http, https, ftp, mailto and file links are allowed' })
    expect(validateUrl('example.com')).toEqual({ error: 'Add https:// to the start', fix: 'https://example.com' })
    expect(validateUrl('https://ex ample.com')).toEqual({ error: 'This URL contains a space' })
    expect(validateUrl('https://example.com')).toEqual({})
    expect(validateUrl('mailto:a@b.co')).toEqual({})
  })

  it('065: a mistyped scheme suggests the fix; junk says what a link looks like', () => {
    expect(validateUrl('htp:/not a url').error).toMatch(/like https:\/\/example\.com/)
    expect(validateUrl('htp://example.com')).toEqual({ error: 'Did you mean https://example.com?', fix: 'https://example.com' })
    expect(validateUrl('htps://example.com/a')).toEqual({ error: 'Did you mean https://example.com/a?', fix: 'https://example.com/a' })
    expect(validateUrl('ttps:/docs.rs')).toEqual({ error: 'Did you mean https://docs.rs?', fix: 'https://docs.rs' })
    expect(validateUrl('http:/example.com').error).toBeUndefined()
    expect(validateUrl('notaurl').error).toMatch(/like https:\/\/example\.com/)
  })
  it('065 review: no fix for an empty host, none with credentials; missing colon and htt:// are caught', () => {
    expect(validateUrl('htp://.com')).toEqual({ error: NOT_A_URL })
    expect(validateUrl('hhtp://user:pw@x.com')).toEqual({ error: 'Did you mean https://x.com?', fix: 'https://x.com' })
    expect(validateUrl('http//example.com')).toEqual({ error: 'Did you mean https://example.com?', fix: 'https://example.com' })
    expect(validateUrl('https//example.com/a')).toEqual({ error: 'Did you mean https://example.com/a?', fix: 'https://example.com/a' })
    expect(validateUrl('htt://example.com')).toEqual({ error: 'Did you mean https://example.com?', fix: 'https://example.com' })
    expect(validateUrl('htp://localhost:8080/x').fix).toBe('https://localhost:8080/x')
  })
  it('short', () => {
    expect(validateShort('', col, null)).toEqual({})
    expect(validateShort('Rust Docs', col, null)).toEqual({ error: 'Use lowercase letters, numbers, - or _ only', fix: 'rust-docs' })
    expect(validateShort('a'.repeat(33), col, null)).toEqual({ error: 'Use 32 characters or fewer' })
    expect(validateShort('rs', col, null)).toEqual({ error: 'Shortname "rs" is already used by Rust std docs. Try "rs-2"', fix: 'rs-2' })
    expect(validateShort('rs', col, own)).toEqual({})
  })
  it('tag', () => {
    expect(validateTag('dev//rust')).toEqual({ error: 'Remove the empty part between the slashes' })
    expect(validateTag('my tag')).toEqual({ error: 'Use - instead of spaces', fix: 'my-tag' })
    expect(validateTag('/dev')).toEqual({ fix: 'dev' })
    expect(validateTag('dev/rust')).toEqual({})
    expect(validateTags('a, my tag, b')).toEqual({ error: 'Use - instead of spaces', fix: 'a, my-tag, b' })
  })
  it('color', () => {
    expect(validateColor('#12345')).toEqual({ error: 'Use a hex color like #1F3FFF' })
    for (const ok of ['', '#abc', '#AABBCC', '#AABBCC80']) expect(validateColor(ok)).toEqual({})
  })
  it('tokens', () => {
    expect(validateGithubToken('')).toEqual({ error: 'Paste a token' })
    expect(validateGithubToken(' ghp_x ')).toEqual({ fix: 'ghp_x' })
    expect(validateGithubToken('abc')).toEqual({ warning: 'GitHub tokens usually start with github_pat_ or ghp_' })
    expect(validateGithubToken('github_pat_1')).toEqual({})
    expect(validateGitlabToken('abc')).toEqual({ warning: 'GitLab tokens usually start with glpat-' })
  })
  it('gist id', () => {
    expect(validateGistId('https://gist.github.com/u/0123456789abcdef0123')).toEqual({ fix: '0123456789abcdef0123' })
    expect(validateGistId('xyz')).toEqual({ error: 'Paste a Gist id or Gist URL' })
    expect(validateGistId('0123456789abcdef0123')).toEqual({})
  })
  it('host', () => {
    expect(validateHost('gitlab.example.com')).toEqual({ error: 'Add https:// to the start', fix: 'https://gitlab.example.com' })
    expect(validateHost('http://x')).toEqual({ error: 'Use an https:// address' })
    expect(validateHost('http://localhost:9000')).toEqual({})
    expect(validateHost('https://x.io')).toEqual({})
  })
  it('unchanged legacy values only warn; unsafe schemes and duplicates stay errors', () => {
    expect(validateShort('Legacy Short', col, null, 'Legacy Short')).toEqual({ warning: 'Use lowercase letters, numbers, - or _ only', fix: 'legacy-short' })
    expect(validateShort('Legacy Short', col, null, 'other')).toMatchObject({ error: expect.any(String) })
    expect(validateShort('rs', col, null, 'rs')).toEqual({ error: 'Shortname "rs" is already used by Rust std docs. Try "rs-2"', fix: 'rs-2' })
    expect(validateTags('my tag', 'my tag')).toEqual({ warning: 'Use - instead of spaces', fix: 'my-tag' })
    expect(validateUrl('https://x.com/a b', 'https://x.com/a b')).toEqual({ warning: 'This URL contains a space', fix: 'https://x.com/a%20b' })
    expect(validateUrl('javascript:alert(1)', 'javascript:alert(1)')).toMatchObject({ error: expect.any(String) })
    expect(validateUrl('java\nscript:alert(1)')).toEqual({ error: 'Only http, https, ftp, mailto and file links are allowed' })
  })
  it('host rejects user info', () => {
    expect(validateHost('http://127.0.0.1:80@evil.com')).toEqual({ error: 'Remove the user name and password from the address' })
    expect(validateHost('http://localhost:9000')).toEqual({})
  })
  it('passphrase', () => {
    expect(validatePassphrase('short')).toEqual({ warning: 'Use at least 12 characters' })
    expect(validatePassphrase('a long enough one', 'different')).toEqual({ error: 'Passphrases don’t match' })
    expect(validatePassphrase('a long enough one', 'a long enough one')).toEqual({})
  })
})
