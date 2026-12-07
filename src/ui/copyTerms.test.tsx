// Pass 2, batch C: one term per concept (Q13), code tokens as code (Q1), explanatory placeholders (Q12).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { GroupForm } from './GroupForm'
import { LinkForm } from './LinkForm'
import { Shell } from './Shell'
import { codeText, plainText } from './kit/codeText'
import { Tour } from './tour/Tour'
import { goTo, readTour, startTour, useTourStore } from './tour/tourStore'
import { TOUR_STEPS } from './tour/tourSteps'

const DEV = 'g_00000002'

beforeEach(() => {
  localStorage.clear()
  act(() => {
    useTourStore.setState(readTour())
    useLibrary.getState().load(structuredClone(SAMPLE))
  })
})

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(p) && !/\.test\.|testkit|Test\.tsx?$/.test(p) ? [p] : []
  })
}

/**
 * Strings other batches still own in this pass (each removes its line when it lands): GroupHeader "Back to Library"
 * (A, P2-016), UnsavedToast "Retry" (B, P2-021). ImportDialog's "New group “name”" names a group about to be made.
 */
const OWNED_ELSEWHERE = [/src\/ui\/slots\/GroupHeader\.tsx: .*Back to Library/, /src\/ui\/UnsavedToast\.tsx: .*'Retry'/, /src\/ui\/ImportDialog\.tsx: .*New group “/]

test('Q13: no replaced term is left in UI strings', () => {
  const bad = /\bNew (link|group)\b|Load sample|Import browser bookmarks|Back to Library|\bRetry\b/
  const hits = ['src/ui', 'src/keys'].flatMap(files).flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => bad.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l))
      .map((l) => `${f}: ${l.trim()}`),
  )
  expect(hits.filter((h) => !OWNED_ELSEWHERE.some((r) => r.test(h)))).toEqual([])
})

test('codeText: backticks become code; double backticks keep a backtick inside', () => {
  const { container } = render(<p>{codeText('Type `lr <shortname>` or `` `code` ``.')}</p>)
  expect([...container.querySelectorAll('code')].map((c) => c.textContent)).toEqual(['lr <shortname>', '`code`'])
  expect(container.textContent).toBe('Type lr <shortname> or `code`.')
  expect(plainText('Type `lr <shortname>`.')).toBe('Type lr <shortname>.')
})

test('Q1: the Shortname hint renders lr <shortname> inside code', () => {
  render(<LinkForm groupId={DEV} onClose={() => {}} />)
  const f = screen.getByLabelText('Shortname')
  const note = document.getElementById(f.getAttribute('aria-describedby')!)!
  expect(note.querySelector('code')).toHaveTextContent(/^lr <shortname>$/)
  expect(f).toHaveAttribute('title', 'Unique. Type lr <shortname> in the address bar to open it.')
})

test('Q1: the tour step 5 body has a code element', () => {
  render(<Shell />)
  render(<Tour />)
  act(() => (startTour(), goTo(TOUR_STEPS.findIndex((s) => s.id === 'detail'))))
  const body = document.querySelector('[data-tour-card] .tour-body')!
  expect(body.querySelector('code')).toHaveTextContent('lr <shortname>')
})

test('Q12: every empty text field in LinkForm and GroupForm has a placeholder that is not its label', () => {
  const check = (dlg: HTMLElement) => {
    const boxes = within(dlg).getAllByRole('textbox')
    expect(boxes.length).toBeGreaterThan(0)
    for (const b of boxes as HTMLInputElement[]) {
      if (b.value) continue
      const label = b.labels?.[0]?.textContent ?? ''
      expect(b.placeholder, label).not.toBe('')
      expect(b.placeholder.toLowerCase(), label).not.toBe(label.toLowerCase())
    }
  }
  const { unmount } = render(<LinkForm groupId={DEV} onClose={() => {}} />)
  check(screen.getByRole('dialog', { name: 'Add link' }))
  unmount()
  render(<GroupForm onClose={() => {}} />)
  check(screen.getByRole('dialog', { name: 'Add group' }))
})

test('P2-083: Save link from a page focuses the URL, not the group', () => {
  render(<LinkForm groupId={DEV} groupPicker initial={{ url: 'https://x.example' }} onClose={() => {}} />)
  expect(screen.getByLabelText('URL')).toHaveFocus()
})

test('P2-030: a Trash row names its columns when stacked (From, deleted, removed)', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const nav = screen.getByRole('navigation', { name: 'Library' })
  await user.click(within(nav).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(within(screen.getByRole('grid')).getByRole('row', { name: /Rust std docs/ }))
  await user.keyboard('{Delete}')
  await user.click(within(nav).getByRole('button', { name: 'Trash, 1 item' }))
  const row = screen.getByRole('row', { name: /Rust std docs/ })
  expect([...row.querySelectorAll('.tr-lbl')].map((s) => s.textContent)).toEqual(['From ', 'deleted ', 'removed '])
  expect(row).toHaveTextContent(/From Dev.*deleted .*removed in 30 days/)
})
