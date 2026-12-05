import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './types'
import type { Link, Settings } from './types'
import { allTypes, effectiveType } from './detect'

function link(url: string, type?: string): Link {
  return { id: '1', url, title: 't', type, added: '2026-01-01', updated: '2026-01-01' }
}

function settings(over: Partial<Settings> = {}): Settings {
  return { ...structuredClone(DEFAULT_SETTINGS), ...over }
}

describe('effectiveType', () => {
  it('detects built-in types from domain', () => {
    expect(effectiveType(link('https://youtu.be/x'), DEFAULT_SETTINGS)).toBe('video')
    expect(effectiveType(link('https://gist.github.com/x'), DEFAULT_SETTINGS)).toBe('repo')
    expect(effectiveType(link('https://music.apple.com/x'), DEFAULT_SETTINGS)).toBe('music')
  })
  it('returns undefined when no domain matches', () => {
    expect(effectiveType(link('https://apple.com'), DEFAULT_SETTINGS)).toBeUndefined()
  })
  it('prefers explicit link.type over domain match', () => {
    expect(effectiveType(link('https://youtube.com/x', 'docs'), DEFAULT_SETTINGS)).toBe('docs')
  })
  it('matches user-defined types from settings', () => {
    const s = settings({ types: [{ id: 'games', name: 'Games', domains: ['steampowered.com'] }] })
    expect(effectiveType(link('https://store.steampowered.com/app/1'), s)).toBe('games')
  })
  it('user type with same id overrides name, keeps built-in domains', () => {
    const s = settings({ types: [{ id: 'video', name: 'Watch', domains: ['nebula.tv'] }] })
    expect(effectiveType(link('https://nebula.tv/x'), s)).toBe('video')
    expect(effectiveType(link('https://youtube.com/x'), s)).toBe('video')
    expect(allTypes(s).find((t) => t.id === 'video')?.name).toBe('Watch')
  })
  it('longest matching domain wins across types', () => {
    const s = settings({
      types: [
        { id: 'blog', name: 'Blog', domains: ['medium.com'] },
        { id: 'x', name: 'X', domains: ['blog.medium.com'] },
      ],
    })
    expect(effectiveType(link('https://blog.medium.com/p'), s)).toBe('x')
  })
  it('does not match partial host labels', () => {
    expect(effectiveType(link('https://notgithub.com/x'), DEFAULT_SETTINGS)).toBeUndefined()
  })
})

describe('allTypes', () => {
  it('has 9 built-in types in order', () => {
    const all = allTypes(DEFAULT_SETTINGS)
    expect(all).toHaveLength(9)
    expect(all.map((t) => t.id)).toEqual([
      'article', 'video', 'repo', 'docs', 'tool', 'forum', 'social', 'shop', 'music',
    ])
  })
  it('appends new user type ids after built-ins', () => {
    const all = allTypes(settings({ types: [{ id: 'games', name: 'Games' }] }))
    expect(all).toHaveLength(10)
    expect(all[9].id).toBe('games')
  })
})
