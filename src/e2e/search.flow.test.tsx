import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { expectNoA11yViolations } from './a11y'
import { bootApp } from './harness'

const PALETTE = 'Search links, groups and commands'
const RUST = 'https://doc.rust-lang.org/std/'
const nav = () => screen.getByRole('navigation', { name: 'Library' })
const titles = () => within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.querySelector('.title-link')?.textContent)
/** The sample, with Rust std docs the only Rust link typed docs. */
function library() {
  const c = structuredClone(SAMPLE)
  const walk = (gs: typeof c.groups): void =>
    gs.forEach((g) => {
      for (const l of g.links) if (l.type === 'docs' && l.tags?.includes('dev/rust') && l.title !== 'Rust std docs') l.type = 'reference'
      walk(g.groups)
    })
  walk(c.groups)
  return c
}

/** Spies on the go-link redirect of the page being booted (each boot is a fresh module graph). */
function spyGo() {
  const go = vi.fn()
  return {
    go,
    beforeStart: async () => void vi.spyOn((await import('../app/goBoot')).nav, 'replace').mockImplementation(go),
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('search, smart collections, palette and go-links', { timeout: 60_000 }, () => {
  test('operators narrow to Rust std docs; saved as a smart collection; ⌘K rs + Enter opens it', async () => {
    const win = vi.spyOn(window, 'open').mockReturnValue(null)
    const { user } = await bootApp({ library: library() })
    const box = await screen.findByRole('searchbox', { name: 'Search' })
    await user.type(box, 'tag:dev/rust type:docs')
    await waitFor(() => expect(titles()).toEqual(['Rust std docs']))
    await expectNoA11yViolations(screen.getByRole('main'))

    await user.click(screen.getByRole('button', { name: 'Save search' }))
    const dlg = screen.getByRole('dialog', { name: 'Save search' })
    await user.type(within(dlg).getByLabelText('Name'), 'Rust docs{Enter}')
    expect(within(nav()).getByRole('button', { name: 'Rust docs, smart collection, 1 link' })).toHaveTextContent('Rust docs1')

    await user.clear(box)
    await user.keyboard('{Control>}k{/Control}')
    const palette = await screen.findByRole('combobox', { name: PALETTE })
    await user.type(palette, 'rs')
    const results = await screen.findByRole('listbox', { name: 'Results' })
    await waitFor(() => expect(within(results).getAllByRole('option')[0]).toHaveTextContent('Rust std docs'))
    await expectNoA11yViolations(screen.getByRole('dialog', { name: 'Command palette' }))
    await user.keyboard('{Enter}')
    expect(win).toHaveBeenCalledWith(RUST, '_blank', 'noopener,noreferrer')
  })

  test('#/go?q=rs leaves for the link with location.replace', async () => {
    const { go, beforeStart } = spyGo()
    const { reboot } = await bootApp({ library: library(), url: '/#/go?q=rs', beforeStart })
    // a cold first visit renders, then redirects; the next visit leaves before rendering (from the cached copy)
    await waitFor(() => expect(go).toHaveBeenCalledWith(RUST))
    history.replaceState(null, '', '/#/go?q=rs')
    go.mockClear()
    await reboot()
    expect(go).toHaveBeenCalledWith(RUST)
    expect(document.getElementById('root')).toBeNull()
  })

  test('#/go?q=zzz opens the palette holding zzz', async () => {
    const { go, beforeStart } = spyGo()
    await bootApp({ library: library(), url: '/#/go?q=zzz', beforeStart })
    expect(await screen.findByRole('combobox', { name: PALETTE })).toHaveValue('zzz')
    expect(go).not.toHaveBeenCalled()
  })
})
