import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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
    for (const src of ['https://example.org/x.png', '//example.org/help/views.png', '/help/views.png', 'help/../views.png', 'help/sub/views.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', 'help/missing.png', 'help/views.svg', 'help/views.png?x', 'help%2Fviews.png', 'HELP/views.png', 'help/VIEWS.png', 'help/__proto__.png', 'help/constructor.png', 'help/views.png#f']) {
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
    expect(screen.queryByRole('button', { name: /animation/ })).toBeNull()
  })

  it('names the figure each control acts on: the buttons are described by the caption', () => {
    motion(false)
    r('![Adding a link](help/add-link.gif "Add a link")')
    const cap = document.querySelector('figcaption')!
    expect(cap.id).not.toBe('')
    expect(screen.getByRole('button', { name: 'Pause animation' })).toHaveAttribute('aria-describedby', cap.id)
    expect(screen.getByRole('button', { name: 'Open full size' })).toHaveAttribute('aria-describedby', cap.id)
  })

  it('Open full size shows the image at its own size in a dialog; Esc closes it and focus returns', async () => {
    const user = userEvent.setup()
    r('![The table view](help/views.png "Table view")')
    const open = screen.getByRole('button', { name: 'Open full size' })
    await user.click(open)
    const dlg = screen.getByRole('dialog', { name: 'Table view' })
    const big = dlg.querySelector('img')!
    expect(big).toHaveAttribute('alt', 'The table view')
    expect(big).toHaveAttribute('width', '880')
    expect(big.getAttribute('src')).toMatch(/help\/views\.png$/)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(open).toHaveFocus()
  })

  it('Pause holds the frame showing (a canvas copy), not the poster, where the canvas can draw', async () => {
    motion(false)
    const draw = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: draw } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    r('![Adding a link](help/add-link.gif "Add a link")')
    await userEvent.click(screen.getByRole('button', { name: 'Pause animation' }))
    const still = screen.getByRole('img', { name: 'Adding a link' })
    expect(still.tagName).toBe('CANVAS')
    expect(draw).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Play animation' }))
    expect(screen.getByRole('img', { name: 'Adding a link' }).getAttribute('src')).toMatch(/help\/add-link\.gif$/)
    vi.restoreAllMocks()
  })

  it('the caption sits right under the picture, before the controls', () => {
    motion(false)
    const c = r('![Adding a link](help/add-link.gif "Add a link")')
    const kids = [...c.querySelector('figure')!.children].map((e) => e.tagName)
    expect(kids.indexOf('FIGCAPTION')).toBeLessThan(kids.indexOf('SPAN'))
  })

  it('the lightbox has its own Pause/Play and shows the GIF at its native size (never scaled down)', async () => {
    motion(false)
    const user = userEvent.setup()
    r('![Adding a link](help/add-link.gif "Add a link")')
    await user.click(screen.getByRole('button', { name: 'Open full size' }))
    const dlg = screen.getByRole('dialog', { name: 'Add a link' })
    const img = within(dlg).getByRole('img', { name: 'Adding a link' })
    expect(img).toHaveAttribute('width', '720')
    expect(img.parentElement).toHaveClass('help-lightbox-pic')
    await user.click(within(dlg).getByRole('button', { name: 'Pause animation' }))
    expect(within(dlg).getByRole('button', { name: 'Play animation' })).toBeInTheDocument()
    const css = readFileSync('src/ui/theme/help.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/\.help-lightbox-pic > :is\(img, canvas\) \{[^}]*max-width: none/)
    expect(css).toMatch(/\.help-lightbox-pic \{[^}]*overflow-x: auto/)
  })
})
