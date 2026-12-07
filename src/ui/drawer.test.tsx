import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'

// P1-050: on a phone the open nav is a modal drawer: focus goes in, Tab stays in, one Esc closes, focus comes back.
beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('max-width: 767px'),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: SAMPLE.groups[0].id, linkId: null })
  })
})
afterEach(() => void delete (window as { matchMedia?: unknown }).matchMedia)

const nav = () => document.getElementById('nav')!
const open = () => nav().classList.contains('open')

test('opening the drawer moves focus to its first item', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  expect(open()).toBe(true)
  expect(nav()).toContainElement(document.activeElement as HTMLElement)
})

test('Tab and Shift+Tab stay inside the open drawer', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  for (let i = 0; i < 30; i++) {
    await user.tab()
    expect(nav()).toContainElement(document.activeElement as HTMLElement)
  }
  for (let i = 0; i < 30; i++) {
    await user.tab({ shift: true })
    expect(nav()).toContainElement(document.activeElement as HTMLElement)
  }
})

test('one Esc closes the drawer and focus returns to Show groups', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  await user.click(toggle)
  await user.keyboard('{Escape}')
  expect(open()).toBe(false)
  expect(toggle).toHaveFocus()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('Esc from a tree item closes the drawer (no search collapse first)', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  await user.click(toggle)
  within(nav()).getAllByRole('treeitem')[0].focus()
  await user.keyboard('{Escape}')
  expect(open()).toBe(false)
  expect(toggle).toHaveFocus()
})

test('the aria-hidden move-group button is not shown on phones or touch (P1-049)', async () => {
  render(<Shell />)
  // a pointer-only affordance: aria-hidden and out of the tab order...
  const mv = document.querySelector('.nav-move')!
  expect(mv).toHaveAttribute('aria-hidden', 'true')
  expect(mv).toHaveAttribute('tabindex', '-1')
  // ...so dnd.css drops it where there is no hover to reveal it (jsdom has no layout: assert the rule)
  const fsMod = 'node:fs'
  const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
  const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
  const css = fs.readFileSync(`${cwd}/src/ui/theme/dnd.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  expect(css).toMatch(/@media \(max-width: 767px\), \(pointer: coarse\)\s*\{\s*\.nav-move\s*\{\s*display:\s*none/)
  expect(css).not.toMatch(/\(pointer: coarse\)\s*\{\s*\.nav-move\s*\{\s*opacity/)
})
