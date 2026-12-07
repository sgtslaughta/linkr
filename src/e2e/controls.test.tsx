import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { SURFACES } from '../dev/surfaces'
import { SAMPLE } from '../sample'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { useUi } from '../store/ui'
import { useFillMissing } from '../ui/FillMissingDialog'
import { Shell } from '../ui/Shell'
import { closeDetails, showDetails } from '../ui/sheetState'
import { useSelection } from '../ui/selection/store'
import { auditControls } from './controls'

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
    useFillMissing.setState({ open: false })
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

describe('auditControls', () => {
  const root = (html: string) => Object.assign(document.createElement('div'), { innerHTML: html })
  it('flags an icon-only button without aria-label', () => {
    const p = auditControls(root('<button data-tipped><svg></svg></button>'))
    expect(p).toHaveLength(1)
    expect(p[0]).toContain('aria-label')
  })
  it('flags a missing tooltip, accepts data-tip=none and list rows', () => {
    expect(auditControls(root('<button>Save</button>'))[0]).toContain('no tooltip')
    expect(auditControls(root('<button data-tip="none">Save</button>'))).toEqual([])
    expect(auditControls(root('<div role="option"><button aria-label="Open">x</button></div>'))).toEqual([])
  })
  it('flags unlabelled fields', () => {
    expect(auditControls(root('<input type="text">'))[0]).toContain('label')
    expect(auditControls(root('<label>Name <input type="text"></label>'))).toEqual([])
  })
})

// Every screen of the demo (all views, theme sections, dialogs, wizard steps, help, tour…) must pass.
describe('every surface passes the control audit', () => {
  it.each(Object.keys(SURFACES))('%s', async (id) => {
    window.history.replaceState(null, '', `/?demo=1&surface=${id}`)
    render(<App />)
    await waitFor(() => expect(document.body.dataset.surfaceReady).toBeTruthy(), { timeout: 12000 })
    expect(document.body.dataset.surfaceReady).toBe('ok')
    expect(auditControls(document.body)).toEqual([])
  })
})

describe('narrow screens', () => {
  afterEach(() => {
    closeDetails()
    delete (window as { matchMedia?: unknown }).matchMedia
  })
  it('the details sheet passes the control audit', async () => {
    // below the detail pane's breakpoint: no media query matches, so details open as a sheet
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    act(() => useLibrary.getState().select({ groupId: 'g_00000002', linkId: 'l_00000002' }))
    render(<Shell />)
    act(() => void showDetails())
    await screen.findByRole('dialog', { name: 'Link details' })
    expect(auditControls(document.body)).toEqual([])
  })
})
