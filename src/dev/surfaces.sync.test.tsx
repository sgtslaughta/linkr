import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { SAMPLE } from '../sample'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { useUi } from '../store/ui'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('no network in tests'))))
  localStorage.clear()
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().setStatus('idle')
    useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
    useUi.getState().closeDialog()
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
  document.body.removeAttribute('data-surface-ready')
})

async function open(id: string) {
  window.history.replaceState(null, '', `/?demo=1&surface=${id}`)
  render(<App />)
  await waitFor(() => expect(document.body.dataset.surfaceReady).toBe('ok'), { timeout: 12000 })
}

it('P2-040: the passphrase surface shows a locked, empty library behind the dialog', async () => {
  await open('passphrase')
  expect(screen.getByRole('dialog', { name: 'Unlock your library' })).toBeInTheDocument()
  expect(useLibrary.getState().collection.groups).toEqual([])
  expect(document.querySelector('.tile, .nav-item[data-group]')).toBeNull()
})

it('P2-039: css-consent shows the waiting CSS as text', async () => {
  await open('css-consent')
  expect(screen.getByRole('region', { name: 'CSS waiting for your OK' }).textContent).toMatch(/\{/)
})
