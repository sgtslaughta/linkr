import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import type { AddDraft } from '../app/route'
import { sanitizeDraft } from '../app/route'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { AddFromPage } from './AddFromPage'
import { DONE_KEY, OFF_KEY, reloadTips } from './bookmarkletTips'
import { LibraryMenu } from './LibraryMenu'
import { Welcome } from './Welcome'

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

test('the Library menu toggle switches tips off and on, per device', async () => {
  render(<LibraryMenu onImport={() => {}} onExport={() => {}} onDuplicates={() => {}} onTrash={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Library' }))
  const item = () => screen.getByRole('menuitemcheckbox', { name: 'Bookmarklet tips' })
  expect(item()).toBeChecked()
  await userEvent.click(item())
  expect(localStorage.getItem(OFF_KEY)).toBe('1')
  await userEvent.click(screen.getByRole('button', { name: 'Library' }))
  expect(item()).not.toBeChecked()
  await userEvent.click(item())
  expect(localStorage.getItem(OFF_KEY)).toBeNull()
})

test('Welcome offers Save from any page without adding a step to the first choice', async () => {
  render(<Welcome onClose={() => {}} />)
  const how = screen.getByText('Save from any page')
  expect(how.closest('details')).not.toHaveAttribute('open')
  await userEvent.click(how)
  expect(screen.getByRole('link', { name: 'Save to Linkr' }).getAttribute('href')).toMatch(/^javascript:/)
  expect(screen.getByText(/Drag the button to your bookmarks bar/)).toBeInTheDocument()
})
