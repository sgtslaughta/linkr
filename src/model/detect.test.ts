import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './types'
import type { Link, Settings } from './types'
import { BUILTIN_TYPES, allTypes, effectiveType } from './detect'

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

describe('user domain normalization', () => {
  it('matches mixed-case, www and padded/leading-dot user domains', () => {
    const s = settings({
      types: [{ id: 'mix', name: 'Mix', domains: ['Example.com', 'www.example.org', ' foo.net ', '.bar.io'] }],
    })
    expect(effectiveType(link('https://example.com/a'), s)).toBe('mix')
    expect(effectiveType(link('https://example.org/a'), s)).toBe('mix')
    expect(effectiveType(link('https://foo.net/a'), s)).toBe('mix')
    expect(effectiveType(link('https://bar.io/a'), s)).toBe('mix')
  })
  it('drops empty domains and dedupes after normalization', () => {
    const s = settings({ types: [{ id: 'video', name: 'Video', domains: ['', ' ', 'WWW.Vimeo.com', 'vimeo.com'] }] })
    const video = allTypes(s).find((t) => t.id === 'video')
    expect(video?.domains).toEqual(['youtube.com', 'youtu.be', 'vimeo.com', 'twitch.tv'])
  })
})

describe('allTypes purity and fallbacks', () => {
  it('does not mutate BUILTIN_TYPES across calls', () => {
    const before = JSON.stringify(BUILTIN_TYPES)
    allTypes(settings({ types: [{ id: 'video', name: 'Watch', icon: 'lucide:x', domains: ['nebula.tv'] }] }))
    allTypes(settings({ types: [{ id: 'music', name: 'M', color: '#fff' }] }))
    expect(JSON.stringify(BUILTIN_TYPES)).toBe(before)
    expect(allTypes(DEFAULT_SETTINGS).find((t) => t.id === 'video')?.domains).not.toContain('nebula.tv')
  })
  it('keeps built-in icon/color when user override omits them, uses user values when given', () => {
    const plain = allTypes(settings({ types: [{ id: 'video', name: 'Watch' }] })).find((t) => t.id === 'video')
    expect(plain?.icon).toBe('lucide:play')
    const styled = allTypes(
      settings({ types: [{ id: 'video', name: 'Watch', icon: 'lucide:tv', color: '#123456' }] }),
    ).find((t) => t.id === 'video')
    expect(styled?.icon).toBe('lucide:tv')
    expect(styled?.color).toBe('#123456')
  })
})
