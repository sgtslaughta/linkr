import { appUrl } from '../capture/bookmarklet'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AddDraft } from '../app/route'
import { sanitizeDraft } from '../app/route'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { AddFromPage } from './AddFromPage'
import { DONE_KEY, OFF_KEY, reloadTips } from './bookmarkletTips'
import { useUi } from '../store/ui'
import { SettingsPanel } from './settings/SettingsPanel'
import { Welcome } from './Welcome'
import { SetupPage } from './SetupPage'
import { LibraryEmpty } from './EmptyViews'
import { LinkForm } from './LinkForm'

const draft = (d: Partial<AddDraft> = {}): AddDraft => ({ url: 'https://new.example', title: 'New', desc: '', preview: '', icon: '', rejected: false, ...d })

beforeEach(() => {
  localStorage.clear()
  reloadTips()
  location.hash = '#/add'
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

test('a bookmarklet add (it always sends desc and icon) marks the how-to done; a share target does not', () => {
  expect(sanitizeDraft(new URLSearchParams('url=https://a.example&title=T&desc=&preview=&icon=')).bookmarklet).toBe(true)
  expect(sanitizeDraft(new URLSearchParams('url=https://a.example&title=T&text=x')).bookmarklet).toBe(false)
  render(<AddFromPage draft={draft({ bookmarklet: false })} />)
  expect(localStorage.getItem(DONE_KEY)).toBeNull()
})

test('receiving a bookmarklet add sets the per-device done flag', () => {
  render(<AddFromPage draft={draft({ bookmarklet: true })} />)
  expect(localStorage.getItem(DONE_KEY)).toBe('1')
})

test('the Settings dialog switch turns tips off and on, per device', async () => {
  render(<SettingsPanel />)
  act(() => useUi.getState().openDialog('settings', 'device'))
  const sw = () => screen.getByRole('switch', { name: 'Bookmarklet tips' })
  expect(sw()).toBeChecked()
  await userEvent.click(sw())
  expect(localStorage.getItem(OFF_KEY)).toBe('1')
  expect(sw()).not.toBeChecked()
  await userEvent.click(sw())
  expect(localStorage.getItem(OFF_KEY)).toBeNull()
})

test('Welcome shows the bookmarklet prompt open by default, after the storage choice', () => {
  render(<Welcome onClose={() => {}} />)
  expect(document.querySelector('details.welcome-bm')).toBeNull()
  expect(screen.getByRole('link', { name: 'Save to Linkr' }).getAttribute('href')).toMatch(/^javascript:/)
  expect(screen.getByRole('link', { name: 'Linkr' }).getAttribute('href')).toBe(appUrl())
  expect(screen.getByText(/Drag both to your bookmarks bar/)).toBeInTheDocument()
  const where = document.querySelector('.welcome-where')!
  expect(where.compareDocumentPosition(screen.getByRole('note')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('prompt: shown by default, hidden by its x, back via Setup; the full prompt stays after first use', async () => {
  const { unmount } = render(<Welcome onClose={() => {}} />)
  localStorage.setItem(DONE_KEY, '1')
  reloadTips()
  expect(screen.getByRole('note')).toBeInTheDocument() // first use does not shrink it
  await userEvent.click(screen.getByRole('button', { name: 'Hide this tip' }))
  expect(screen.queryByRole('note')).toBeNull()
  expect(localStorage.getItem(OFF_KEY)).toBe('1')
  unmount()
  render(<SetupPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Show bookmarklet tips again' }))
  expect(localStorage.getItem(OFF_KEY)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Show bookmarklet tips again' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Save to Linkr' })).toBeInTheDocument()
})

test('prompt on a phone gives copy-and-paste steps, not a drag', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('767px'), addEventListener() {}, removeEventListener() {} }))
  render(<Welcome onClose={() => {}} />)
  expect(screen.getByText(/Paste the code as its address/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Save to Linkr' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument()
  vi.unstubAllGlobals()
})

test('the empty library offers the prompt; the bookmarklet-opened form (stay) never does', () => {
  render(<LibraryEmpty readOnly={false} onAdd={() => {}} onImport={() => {}} />)
  expect(screen.getByRole('note')).toBeInTheDocument()
})

test('arrival: heading, site, attention, focus, tab title; a manual add has none of it', () => {
  const { unmount } = render(<AddFromPage draft={draft({ bookmarklet: true, title: '', url: 'https://site.example/p' })} />)
  expect(screen.getByRole('dialog', { name: 'Save this page' })).toHaveClass('attn', 'pulse')
  expect(screen.getByText('site.example')).toBeInTheDocument()
  expect(screen.getByLabelText('Title')).toHaveFocus()
  expect(screen.queryByRole('note')).toBeNull()
  expect(document.title).toBe('Save this page · Linkr')
  unmount()
  expect(document.title).not.toBe('Save this page · Linkr')
  render(<AddFromPage draft={draft({ bookmarklet: true, title: 'Has one' })} />)
  expect(screen.getByLabelText('Group')).toHaveFocus()
})

test('Welcome on a bookmarklet arrival says so instead of repeating the how-to', () => {
  render(<Welcome onClose={() => {}} viaBookmarklet />)
  expect(screen.getByText(/Page sent by the bookmarklet/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Save to Linkr' })).toBeNull()
})

test('the prompt offers Copy link for the plain bookmark, outside the empty state status region', async () => {
  const writeText = vi.fn<(s: string) => Promise<void>>(async () => {})
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  render(<LibraryEmpty readOnly={false} onAdd={() => {}} onImport={() => {}} />)
  expect(screen.getByRole('note').closest('[role="status"]')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Copy link' }))
  expect(writeText).toHaveBeenCalledWith(appUrl())
})

test('a manual + Link form has no attention class and shows the prompt', () => {
  render(<LinkForm groupId={SAMPLE.groups[0].id} onClose={() => {}} />)
  expect(screen.getByRole('dialog')).not.toHaveClass('attn')
  expect(screen.getByRole('note')).toBeInTheDocument()
})
