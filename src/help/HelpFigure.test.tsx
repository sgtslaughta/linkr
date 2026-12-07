import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelpBody } from './HelpBody'
import type { HelpMediaInfo } from './types'

const MEDIA: Record<string, HelpMediaInfo> = {
  'views.png': { width: 880, height: 560 },
  'add-link.gif': { width: 720, height: 491, poster: 'add-link.poster.png' },
}
const r = (source: string) => render(<HelpBody source={source} media={MEDIA} />).container
const motion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }))

afterEach(() => vi.unstubAllGlobals())

describe('HelpBody images', () => {
  it('renders a bundled screenshot as a figure with size, lazy loading and a caption', () => {
    const c = r('Intro\n\n![The table view](help/views.png "Table view with the detail panel")')
    const img = c.querySelector('figure img')!
    expect(img).toHaveAttribute('src', expect.stringMatching(/(^|\/)help\/views\.png$/))
    expect(img).toHaveAttribute('alt', 'The table view')
    expect(img).toHaveAttribute('width', '880')
    expect(img).toHaveAttribute('height', '560')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('decoding', 'async')
    expect(c.querySelector('figcaption')).toHaveTextContent('Table view with the detail panel')
  })

  it('needs no caption', () => {
    const c = r('![The table view](help/views.png)')
    expect(c.querySelector('figure img')).not.toBeNull()
    expect(c.querySelector('figcaption')).toBeNull()
  })

  it('rejects other origins, paths, schemes and unknown files: the line shows as text', () => {
    for (const src of ['https://example.org/x.png', '//example.org/help/views.png', '/help/views.png', 'help/../views.png', 'help/sub/views.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', 'help/missing.png', 'help/views.svg']) {
      const c = r(`![Alt](${src})`)
      expect(c.querySelector('img'), src).toBeNull()
      expect(c.textContent, src).toContain('![Alt]')
    }
  })

  it('requires alt text', () => {
    for (const line of ['![](help/views.png)', '![   ](help/views.png)']) {
      const c = r(line)
      expect(c.querySelector('img')).toBeNull()
    }
  })

  it('plays a GIF with a pause button when motion is fine', async () => {
    motion(false)
    r('![Adding a link](help/add-link.gif "Add a link")')
    const img = screen.getByRole('img', { name: 'Adding a link' })
    expect(img.getAttribute('src')).toMatch(/help\/add-link\.gif$/)
    await userEvent.click(screen.getByRole('button', { name: 'Pause animation' }))
    expect(img.getAttribute('src')).toMatch(/help\/add-link\.poster\.png$/)
    expect(screen.getByRole('button', { name: 'Play animation' })).toBeInTheDocument()
  })

  it('shows the still poster under prefers-reduced-motion until Play animation', async () => {
    motion(true)
    r('![Adding a link](help/add-link.gif)')
    const img = screen.getByRole('img', { name: 'Adding a link' })
    expect(img.getAttribute('src')).toMatch(/help\/add-link\.poster\.png$/)
    expect(img).toHaveAttribute('width', '720')
    await userEvent.click(screen.getByRole('button', { name: 'Play animation' }))
    expect(img.getAttribute('src')).toMatch(/help\/add-link\.gif$/)
  })

  it('a PNG has no play button', () => {
    r('![The table view](help/views.png)')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
