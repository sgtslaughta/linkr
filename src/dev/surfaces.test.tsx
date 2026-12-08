import { readFileSync } from 'node:fs'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useFillMissing } from '../ui/FillMissingDialog'
import App from '../App'
import { SAMPLE } from '../sample'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { useUi } from '../store/ui'
import { useSelection } from '../ui/selection/store'
import { currentCustomCss } from '../ui/CustomCssStyle'
import { runSurface } from './run'
import { SURFACES } from './surfaces'

const listed = readFileSync('scripts/surfaces.txt', 'utf8')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => l.trim().split(/\s+/))

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('no network in tests'))))
  localStorage.clear()
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
    useLibrary.getState().setStatus('idle')
    useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
    useUi.getState().closeDialog()
    useUi.getState().closeHelp()
    useFillMissing.setState({ open: false }) // module state: the last surface's dialog must not reopen here
    useSelection.setState({ ids: new Set(), anchor: null })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
  document.body.removeAttribute('data-surface-ready')
  document.querySelectorAll('body > [role=alert]').forEach((e) => e.remove())
})

async function open(id: string) {
  window.history.replaceState(null, '', `/?demo=1&surface=${id}`)
  render(<App />)
  await waitFor(() => expect(document.body.dataset.surfaceReady).toBeTruthy(), { timeout: 12000 })
}

describe('surface registry', () => {
  it('has the ids of scripts/surfaces.txt, with the same viewports', () => {
    expect(listed.map(([id]) => id).sort()).toEqual(Object.keys(SURFACES).sort())
    for (const [id, vp] of listed) expect(SURFACES[id].viewports.join(',')).toBe(vp)
  })

  it.each(Object.keys(SURFACES))('%s is ready', async (id) => {
    await open(id)
    expect(document.body.dataset.surfaceReady).toBe('ok')
  })

  it('help-github shows the GitHub storage page', async () => {
    await open('help-github')
    expect(screen.getByRole('heading', { name: /GitHub Gist or repository/ })).toBeInTheDocument()
  })

  it('tour-mid shows step 5 of the tour', async () => {
    await open('tour-mid')
    expect(document.querySelector('[data-tour-card]')).toHaveTextContent('5 of 10')
  })

  it('conflict shows the conflict dialog', async () => {
    await open('conflict')
    expect(screen.getByRole('dialog', { name: 'Resolve sync conflicts' })).toBeInTheDocument()
  })

  it('table-10k renders only a window of rows', async () => {
    await open('table-10k')
    expect(document.querySelectorAll('tbody tr').length).toBeLessThan(100)
    expect(useLibrary.getState().collection.groups[0].links).toHaveLength(10_000)
  })

  it('cards-10k renders only a window of cards', async () => {
    await open('cards-10k')
    expect(document.querySelectorAll('.tile').length).toBeLessThan(100)
    expect(screen.getByRole('grid')).toHaveAttribute('data-count', '10000')
  })

  it('move-to opens the Move dialog', async () => {
    await open('move-to')
    expect(screen.getByRole('dialog', { name: /^Move / })).toBeInTheDocument()
  })

  it('undo-toast shows the Trash toast', async () => {
    await open('undo-toast')
    expect([...document.querySelectorAll('.toast')].some((t) => /to Trash/.test(t.textContent ?? ''))).toBe(true)
  })

  it('css-consent waits for consent: a remote source, the Allow button, the CSS not applied', async () => {
    await open('css-consent')
    expect(useSources.getState().sources[0].kind).toBe('github-file')
    expect(screen.getAllByRole('button', { name: 'Allow on this device' }).length).toBeGreaterThan(0)
    expect(currentCustomCss()).toBeNull()
  })

  it.each(['group-edit', 'group-appearance'])('%s edits Dev', async (id) => {
    await open(id)
    expect(screen.getByRole('textbox', { name: /^Name/ })).toHaveValue('Dev')
  })

  it('link-errors captures the tag error (Tags blurred)', async () => {
    await open('link-errors')
    expect(screen.getByRole('textbox', { name: /^Tags/ })).toHaveAttribute('aria-invalid', 'true')
  })

  // P3-082: these shots were byte-identical to welcome / cards-list; each now carries a marker of its own state
  it('welcome-open-existing focuses the Open existing button', async () => {
    await open('welcome-open-existing')
    expect(document.activeElement).toHaveTextContent(/Open an existing/)
  })

  it('title-flap plays the flap board on the title', async () => {
    await open('title-flap')
    expect(document.querySelector('.flap-h')).not.toBeNull()
    // seeked mid-flight: a paused, time-based animation on the title (jsdom may offer no Web Animations: then none to check)
    const paused = document.querySelector('.mh')?.getAnimations?.({ subtree: true }).filter((a) => a.playState === 'paused') ?? []
    for (const a of paused) expect(a.currentTime).toBe(260)
  })

  it('detail-group selects a subgroup, so the panel is that group\'s', async () => {
    await open('detail-group')
    expect(useLibrary.getState().selection.groupId).toBe('g_00000003')
    expect(document.querySelector('#list-title')).toHaveTextContent('Rust')
  })

  it('archived-hidden focuses Show archived under a list that hides an archived link', async () => {
    await open('archived-hidden')
    expect(document.activeElement).toHaveTextContent('Show archived')
  })

  it('palette-commands lists commands for its query', async () => {
    await open('palette-commands')
    expect(screen.getAllByRole('option').some((o) => /Add link/.test(o.textContent ?? ''))).toBe(true)
  })

  it('a setup that throws shows the banner and flags failed:', async () => {
    await runSurface('boom', { boom: { id: 'boom', viewports: ['desktop'], setup: () => { throw new Error('no such button') } } })
    expect(document.body.dataset.surfaceReady).toBe('failed:no such button')
    expect(screen.getByRole('alert')).toHaveTextContent('Surface setup failed: no such button')
  })

  it('an unknown surface fails too', async () => {
    await runSurface('nope')
    expect(document.body.dataset.surfaceReady).toBe('failed:unknown surface "nope"')
  })

  it('is inert without ?demo=1', async () => {
    window.history.replaceState(null, '', '/?surface=welcome')
    render(<App />)
    await new Promise((r) => setTimeout(r, 150))
    expect(document.body.dataset.surfaceReady).toBeUndefined()
  })
})
