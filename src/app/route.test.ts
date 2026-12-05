import { describe, expect, it } from 'vitest'
import { parseRoute } from './route'

const p = (search: string, hash = '') => parseRoute({ search, hash })

describe('parseRoute', () => {
  it('go from ?go=', () => {
    expect(p('?go=gh')).toEqual({ kind: 'go', q: 'gh' })
    expect(p('?go=gh+issues')).toEqual({ kind: 'go', q: 'gh issues' })
  })
  it('?go= wins over hash', () => {
    expect(p('?go=a', '#/setup')).toEqual({ kind: 'go', q: 'a' })
  })
  it('go from hash, setup, home', () => {
    expect(p('', '#/go?q=rs')).toEqual({ kind: 'go', q: 'rs' })
    expect(p('', '#/setup')).toEqual({ kind: 'setup' })
    expect(p('', '#/whatever')).toEqual({ kind: 'home' })
    expect(p('')).toEqual({ kind: 'home' })
  })
  it('add draft', () => {
    const r = p('', '#/add?url=https%3A%2F%2Fa.com&title=A&preview=https%3A%2F%2Fa.com%2Fp.png')
    expect(r).toMatchObject({
      kind: 'add',
      draft: { url: 'https://a.com', title: 'A', preview: 'https://a.com/p.png', rejected: false },
    })
  })
  it('rejects unsafe urls', () => {
    const r = p('', '#/add?url=javascript%3Aalert(1)&preview=data%3Aimage%2Fpng%3Bbase64%2CAA&icon=javascript%3Ax')
    expect(r).toMatchObject({ kind: 'add', draft: { url: '', rejected: true, preview: '', icon: '' } })
  })
  it('limits and strips title', () => {
    const long = p('', `#/add?url=https%3A%2F%2Fa.com&title=${'x'.repeat(400)}`)
    expect(long.kind === 'add' && long.draft.title.length).toBe(300)
    const ctl = p('', '#/add?url=https%3A%2F%2Fa.com&title=a%07b&desc=c%00d')
    expect(ctl.kind === 'add' && ctl.draft.title).toBe('ab')
    expect(ctl.kind === 'add' && ctl.draft.desc).toBe('cd')
  })
  it('url from text', () => {
    const r = p('', '#/add?text=Look%20https%3A%2F%2Fs.example%2Fx')
    expect(r.kind === 'add' && r.draft.url).toBe('https://s.example/x')
  })
})
