import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { ThemeSettings } from '../theme/types'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'
import { TIP_ID } from './tooltip/tipNode'
import { endTour, startTour } from './tour/tourStore'

// P1-050: on a phone the open nav is a modal drawer: focus goes in, Tab stays in, one Esc closes, focus comes back.
// a phone by default; `resize(false)` crosses the drawer breakpoint and tells every listener
let narrow = true
const listeners = new Set<() => void>()
const resize = (n: boolean) => act(() => ((narrow = n), listeners.forEach((f) => f())))
beforeEach(() => {
  narrow = true
  listeners.clear()
  window.matchMedia = ((q: string) => ({
    get matches() {
      return q.includes('max-width: 767px') && narrow
    },
    media: q,
    addEventListener: (_: string, f: () => void) => listeners.add(f),
    removeEventListener: (_: string, f: () => void) => listeners.delete(f),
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

test('P3-042: the toggle closes the open drawer', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  await user.click(toggle)
  expect(open()).toBe(true)
  await user.click(toggle)
  expect(open()).toBe(false)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('P3-014: focus still lands in the drawer when its open transition refused it at first (motion on)', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  // a drawer still hidden by its transition: focus() on its items does nothing until the transition ends
  const real = HTMLElement.prototype.focus
  let hidden = true
  HTMLElement.prototype.focus = function (this: HTMLElement, o?: FocusOptions) {
    if (!(hidden && nav().contains(this))) real.call(this, o)
  }
  try {
    await user.click(screen.getByRole('button', { name: 'Show groups' }))
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    expect(nav()).not.toContainElement(document.activeElement as HTMLElement)
    hidden = false
    act(() => void fireEvent.transitionEnd(nav()))
    expect(nav()).toContainElement(document.activeElement as HTMLElement)
  } finally {
    HTMLElement.prototype.focus = real
  }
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

// review I1: modal to assistive tech too, not only to Tab
test('the open drawer is a modal dialog and the rest of the shell is inert; closing restores both', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  await user.click(toggle)
  expect(nav()).toHaveAttribute('role', 'dialog')
  expect(nav()).toHaveAttribute('aria-modal', 'true')
  expect(nav()).toHaveAccessibleName('Library')
  const shell = nav().parentElement!
  // the top bar is inert but for the toggle, which closes the drawer (P3-042)
  expect(toggle.closest('[inert]')).toBeNull()
  expect(screen.getByRole('button', { name: 'Add link' }).closest('[inert]')).not.toBeNull()
  expect(shell.querySelector('main')).toHaveAttribute('inert')
  expect(nav()).not.toHaveAttribute('inert')
  await user.keyboard('{Escape}')
  expect(shell.querySelectorAll('[inert]')).toHaveLength(0)
  expect(nav()).not.toHaveAttribute('role')
  expect(nav()).not.toHaveAttribute('aria-modal')
  expect(toggle).toHaveFocus()
})

test('picking a group closes the drawer, lifts inert and hands focus to the list', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  expect(open()).toBe(false)
  expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  expect(screen.getByRole('grid')).toHaveFocus()
})

test('widening past the breakpoint while open drops the modal state; narrowing again restores it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  expect(nav()).toHaveAttribute('aria-modal', 'true')
  resize(false)
  expect(nav()).not.toHaveAttribute('aria-modal')
  expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  resize(true)
  expect(nav()).toHaveAttribute('aria-modal', 'true')
})

test('a drawer already open when the tour starts stops being modal, and is modal again after it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  expect(nav()).toHaveAttribute('aria-modal', 'true')
  act(() => startTour())
  await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  // the tour card is the modal now: nothing inert under it, Tab is the card's
  expect(nav()).not.toHaveAttribute('aria-modal')
  expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  act(() => endTour('skipped'))
  expect(open()).toBe(true)
  expect(nav()).toHaveAttribute('aria-modal', 'true')
})

test('a hidden sidebar on a wide screen is the same modal drawer', async () => {
  narrow = false
  const c = structuredClone(SAMPLE)
  c.settings.theme = { layout: { sidebar: 'hidden' } } as ThemeSettings
  act(() => useLibrary.getState().load(c))
  const user = userEvent.setup()
  render(<Shell />)
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  await user.click(toggle)
  expect(nav()).toContainElement(document.activeElement as HTMLElement)
  expect(nav()).toHaveAttribute('aria-modal', 'true')
  for (let i = 0; i < 20; i++) await user.tab()
  expect(nav()).toContainElement(document.activeElement as HTMLElement)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('navigation')).toBeNull()
  expect(toggle).toHaveFocus()
})

test('Esc with a row menu open closes the menu only; the next Esc closes the drawer', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  act(() => within(nav()).getByRole('treeitem', { name: /^Dev\b/ }).focus())
  await user.keyboard('{Shift>}{F10}{/Shift}')
  expect(screen.getByRole('menu')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(open()).toBe(true)
  await user.keyboard('{Escape}')
  expect(open()).toBe(false)
})

test('Esc in the search field closes the drawer in one press and keeps the query', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const search = document.getElementById('search')!
  await user.type(search, 'rust')
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  act(() => search.focus()) // jsdom ignores inert: a stray focus can still land there
  await user.keyboard('{Escape}')
  expect(open()).toBe(false)
  expect(search).toHaveValue('rust')
  expect(screen.getByRole('button', { name: 'Show groups' })).toHaveFocus()
})

test('Esc with a focus tooltip showing hides the tooltip first; the second Esc closes the drawer (WCAG 1.4.13)', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  const tip = () => document.getElementById(TIP_ID)
  const shown = () => !!tip() && !tip()!.hidden
  // a drawer control that shows a tooltip on keyboard focus (the section tools)
  fireEvent.keyDown(document.body, { key: 'Tab' })
  const tool = within(nav())
    .getAllByRole('button')
    .find((b) => (act(() => b.focus()), shown()))
  expect(tool).toBeDefined()
  await user.keyboard('{Escape}')
  expect(shown()).toBe(false)
  expect(open()).toBe(true)
  await user.keyboard('{Escape}')
  expect(open()).toBe(false)
})
