import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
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
  await waitFor(() => expect(document.body.dataset.surfaceReady).toBe('ok'), { timeout: 5000 })
}

it('P3-082: add-page-bookmarklet is the Save this page form, with the page icon and description', async () => {
  await open('add-page-bookmarklet')
  const dlg = screen.getByRole('dialog')
  expect(within(dlg).getByRole('heading')).toHaveTextContent(/Save this page/)
  expect(dlg.innerHTML).toContain('https://example.com/favicon.png')
  expect(dlg.innerHTML).not.toContain('base64')
})

it('P2-040: the passphrase surface shows a locked, empty library behind the dialog', async () => {
  await open('passphrase')
  expect(screen.getByRole('dialog', { name: 'Unlock your library' })).toBeInTheDocument()
  expect(useLibrary.getState().collection.groups).toEqual([])
  expect(document.querySelector('.tile, .nav-item[data-group]')).toBeNull()
  // review I1: the locked, read-only placeholder never invites edits that would be lost; it offers Unlock
  expect(useLibrary.getState().readOnly).toBe(true)
  const main = document.querySelector('main')!
  expect(within(main).queryByRole('button', { name: 'Add link' })).toBeNull()
  expect(within(main).queryByRole('button', { name: 'Import bookmarks' })).toBeNull()
  expect(within(main).queryByRole('button', { name: 'Unlock' })).toBeNull() // Unlock lives in the sidebar and the banner, not a third time here
  expect(within(document.querySelector('nav')!).getByRole('button', { name: 'Unlock' })).toBeInTheDocument()
})
