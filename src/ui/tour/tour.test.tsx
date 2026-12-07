import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import App from '../../App'
import { SAMPLE } from '../../sample'
import { emptyCollection } from '../../model/types'
import { serializeCollection } from '../../model/yaml'
import { idbAdapter } from '../../storage/local'
import { saveSource, setActive } from '../../storage/sources'
import { useLibrary } from '../../store/library'
import { useSources } from '../../storage/connect'
import { useUi } from '../../store/ui'
import { Shell } from '../Shell'
import { runWizard, startAt } from '../sources/wizardTestkit'
import { readTour, startTour, tourReady, useTourStore } from './tourStore'
import { TOUR_STEPS } from './tourSteps'

const useSourcesReady = () => useSources.getState().ready && !!useSources.getState().activeId
const card = () => document.querySelector<HTMLElement>('[data-tour-card]')
const saved = () => JSON.parse(localStorage.getItem('linkr:tour') ?? 'null')?.status
const title = () => within(card()!).getByRole('heading', { level: 2 }).textContent

beforeEach(async () => {
  localStorage.clear()
  location.hash = ''
  await clear()
  act(() => {
    useTourStore.setState(readTour())
    useUi.setState({ dialog: null, help: { open: false, topicId: null } })
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().setStatus('idle')
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** jsdom has no layout: every element is "laid out" at a fixed spot. */
function withLayout() {
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 10, right: 300, bottom: 40, width: 200, height: 30, x: 100, y: 10, toJSON: () => ({}) })
}

async function shellTour() {
  const user = userEvent.setup()
  render(<Shell />)
  act(() => startTour())
  await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  return user
}

test('Welcome → Start fresh opens the tour once; a remount does not repeat it', async () => {
  const user = userEvent.setup()
  act(() => useLibrary.getState().load(emptyCollection()))
  const { unmount } = render(<App />)
  const dlg = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await startAt(user, dlg, 'Local', 'Browser storage')
  await runWizard(user, dlg)
  await waitFor(() => expect(card()).not.toBeNull())
  expect(title()).toBe('Welcome to Linkr')
  expect(card()).toHaveTextContent('1 of 10')
  expect(card()).toHaveAttribute('aria-modal', 'true')
  await user.keyboard('{Escape}')
  expect(card()).toBeNull()
  expect(saved()).toBe('skipped')
  unmount()
  act(() => useTourStore.setState(readTour()))
  render(<App />)
  await screen.findAllByText('Linkr')
  expect(card()).toBeNull()
})

test('Next ×2 shows Find anything with the search box highlighted; Esc skips', async () => {
  withLayout()
  const user = await shellTour()
  expect(within(card()!).getByRole('heading', { level: 2 })).toHaveFocus()
  await user.click(within(card()!).getByRole('button', { name: 'Next' }))
  await user.click(within(card()!).getByRole('button', { name: 'Next' }))
  expect(title()).toBe('Find anything')
  expect(card()).toHaveTextContent('3 of 10')
  expect(card()).toHaveTextContent('Press Ctrl+K to search')
  expect(document.querySelector('[data-tour=search]')).toHaveAttribute('data-tour-active')
  expect(card()).not.toHaveClass('centered')
  await user.keyboard('{Escape}')
  expect(card()).toBeNull()
  expect(document.querySelector('[data-tour-active]')).toBeNull()
  expect(saved()).toBe('skipped')
})

test('only step 1 shows the How Linkr works stepper; it keeps its pause control', async () => {
  const user = await shellTour()
  const fig = () => within(card()!).queryByRole('figure', { name: 'How Linkr works, in four steps' })
  expect(fig()).not.toBeNull()
  expect(within(fig()!).getByRole('button', { name: 'Pause animation' })).toBeInTheDocument()
  expect(card()).toHaveClass('wide')
  await user.click(within(card()!).getByRole('button', { name: 'Next' }))
  expect(fig()).toBeNull()
  expect(card()).not.toHaveClass('wide')
  await user.click(within(card()!).getByRole('button', { name: 'Back' }))
  expect(fig()).not.toBeNull()
})

test('arrow keys step; Enter on the heading advances; j/k and ? stay inert inside the card', async () => {
  const user = await shellTour()
  await user.keyboard('{ArrowRight}')
  expect(title()).toBe('Groups')
  await user.keyboard('{ArrowLeft}')
  expect(title()).toBe('Welcome to Linkr')
  await user.keyboard('{Enter}')
  expect(title()).toBe('Groups')
  await user.keyboard('?jk')
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  expect(title()).toBe('Groups')
})

test('Help → Take the tour restarts at step 1', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  act(() => useUi.getState().openHelp())
  await user.click(await screen.findByRole('button', { name: 'Take the tour' }))
  expect(title()).toBe('Welcome to Linkr')
  expect(card()).toHaveTextContent('1 of 10')
})

test('the palette has Take the tour', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.keyboard('{Control>}k{/Control}')
  await user.click(await screen.findByRole('option', { name: /Take the tour/ }))
  expect(title()).toBe('Welcome to Linkr')
})

test('a missing target centers the card', async () => {
  withLayout()
  const user = await shellTour()
  document.querySelector('[data-tour=views]')?.removeAttribute('data-tour')
  for (let i = 0; i < 5; i++) await user.click(within(card()!).getByRole('button', { name: 'Next' }))
  expect(title()).toBe('Views')
  expect(card()).toHaveClass('centered')
  expect(document.querySelector('[data-tour-active]')).toBeNull()
})

test('Finish on the last step saves done', async () => {
  const user = await shellTour()
  for (let i = 0; i < TOUR_STEPS.length - 1; i++) await user.click(within(card()!).getByRole('button', { name: 'Next' }))
  expect(title()).toBe('Help is one key away')
  await user.click(within(card()!).getByRole('button', { name: 'Finish' }))
  expect(card()).toBeNull()
  expect(saved()).toBe('done')
})

test('reduced motion scrolls the target with behavior auto; otherwise smooth', async () => {
  withLayout()
  const scroll = vi.fn()
  Element.prototype.scrollIntoView = scroll
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }))
  const user = await shellTour()
  await user.keyboard('{ArrowRight}')
  expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }))
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  await user.keyboard('{ArrowRight}')
  expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }))
})

test('the tour waits while a modal dialog is open', async () => {
  const user = await shellTour()
  act(() => useUi.getState().openDialog('keyboard'))
  await waitFor(() => expect(card()).toBeNull())
  await user.keyboard('{Escape}')
  await waitFor(() => expect(card()).not.toBeNull())
  expect(title()).toBe('Welcome to Linkr')
})

test('modal card over a scrim (P1-146): Tab and Shift+Tab cycle its controls, the scrim takes clicks', async () => {
  const user = await shellTour()
  await user.keyboard('{ArrowRight}')
  const [skip, back, next] = within(card()!).getAllByRole('button')
  expect([skip, back, next].map((b) => b.textContent)).toEqual(['Skip tour', 'Back', 'Next'])
  await user.tab()
  expect(skip).toHaveFocus()
  next.focus()
  await user.tab()
  expect(skip).toHaveFocus()
  await user.tab({ shift: true })
  expect(next).toHaveFocus()
  // from the heading (where each step puts focus), Shift+Tab wraps to the last control too
  within(card()!).getByRole('heading').focus()
  await user.tab({ shift: true })
  expect(next).toHaveFocus()
  const scrim = document.querySelector<HTMLElement>('.tour-scrim')!
  expect(scrim).toHaveAttribute('aria-hidden', 'true')
  await user.click(scrim)
  expect(next).toHaveFocus()
  expect(title()).toBe('Groups')
  // the first Esc hides Next's focus tooltip (WCAG 1.4.13), the second ends the tour
  await user.keyboard('{Escape}{Escape}')
  expect(document.querySelector('.tour-scrim')).toBeNull()
})

test('Enter on Back and Skip tour does their own action, not Next', async () => {
  const user = await shellTour()
  await user.keyboard('{ArrowRight}{ArrowRight}')
  within(card()!).getByRole('button', { name: 'Back' }).focus()
  await user.keyboard('{Enter}')
  expect(title()).toBe('Groups')
  within(card()!).getByRole('button', { name: 'Skip tour' }).focus()
  await user.keyboard('{Enter}')
  expect(card()).toBeNull()
  expect(saved()).toBe('skipped')
})

test('Help → Take the tour → Finish returns focus to the help trigger', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  act(() => useUi.getState().openHelp())
  await user.click(await screen.findByRole('button', { name: 'Take the tour' }))
  await user.click(within(card()!).getByRole('button', { name: 'Skip tour' }))
  await waitFor(() => expect(document.querySelector('[data-tour=help]')).toHaveFocus())
})

test('palette → Take the tour → Esc returns focus to the search box', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.keyboard('{Control>}k{/Control}')
  await user.click(await screen.findByRole('option', { name: /Take the tour/ }))
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.getElementById('search')).toHaveFocus())
})

test('a button that had focus gets it back', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const btn = screen.getByRole('button', { name: 'Appearance' })
  btn.focus()
  act(() => startTour())
  await user.keyboard('{Escape}')
  expect(btn).toHaveFocus()
})

test('the tour starts once for an existing library, not in the plain demo, and not again after it ends', async () => {
  await idbAdapter('s_tour0001').save(serializeCollection(emptyCollection()), null)
  await saveSource({ id: 's_tour0001', name: 'This browser', kind: 'idb' })
  await setActive('s_tour0001')
  const { unmount } = render(<App />)
  await waitFor(() => expect(card()).not.toBeNull())
  await userEvent.setup().keyboard('{Escape}')
  localStorage.clear() // once-only does not lean on the saved status
  act(() => useLibrary.getState().setStatus('idle'))
  await new Promise((r) => setTimeout(r, 50))
  expect(card()).toBeNull()
  unmount()
  act(() => useTourStore.setState({ status: 'unseen', step: 0 }))
  history.replaceState(null, '', '/?demo=1')
  render(<App />)
  await screen.findAllByText('Linkr')
  await new Promise((r) => setTimeout(r, 100))
  expect(card()).toBeNull()
  history.replaceState(null, '', '/')
})

test('a hidden nav drawer is opened for step 2 and closed after it', async () => {
  withLayout()
  // a phone: the open nav would be a modal drawer
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('767px'), media: q, addEventListener() {}, removeEventListener() {} }))
  onTestFinished(() => void vi.unstubAllGlobals())
  const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect')
  rect.mockImplementation(function (this: Element) {
    const off = this.id === 'nav' && document.querySelector('.top .menu')?.getAttribute('aria-expanded') !== 'true'
    return { left: off ? -300 : 100, top: 10, right: off ? -60 : 300, bottom: 40, width: 200, height: 30, x: 0, y: 0, toJSON: () => ({}) }
  })
  const user = await shellTour()
  const menu = () => document.querySelector('.top .menu')!
  await user.keyboard('{ArrowRight}')
  expect(menu()).toHaveAttribute('aria-expanded', 'true')
  // the tour keeps the keys and focus: the drawer is not made modal under it (useDrawer)
  expect(document.getElementById('nav')).not.toHaveAttribute('aria-modal')
  expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  await user.keyboard('{ArrowRight}')
  await waitFor(() => expect(menu()).toHaveAttribute('aria-expanded', 'false'))
})

test('phone, palette → tour → Esc on the nav step: the drawer closes and focus returns to the search box (review I4)', async () => {
  withLayout()
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('767px'), media: q, addEventListener() {}, removeEventListener() {} }))
  onTestFinished(() => void vi.unstubAllGlobals())
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const off = this.id === 'nav' && document.querySelector('.top .menu')?.getAttribute('aria-expanded') !== 'true'
    return { left: off ? -300 : 100, top: 10, right: off ? -60 : 300, bottom: 40, width: 200, height: 30, x: 0, y: 0, toJSON: () => ({}) }
  })
  const user = userEvent.setup()
  render(<Shell />)
  await user.keyboard('{Control>}k{/Control}')
  await user.click(await screen.findByRole('option', { name: /Take the tour/ }))
  await user.keyboard('{ArrowRight}')
  const menu = () => document.querySelector('.top .menu')!
  expect(menu()).toHaveAttribute('aria-expanded', 'true')
  await user.keyboard('{Escape}')
  expect(card()).toBeNull()
  await waitFor(() => expect(menu()).toHaveAttribute('aria-expanded', 'false'))
  await act(async () => {}) // let a late close or modal drawer move focus, if it would
  expect(document.getElementById('search')).toHaveFocus()
  expect(document.querySelectorAll('[inert]')).toHaveLength(0)
})

test('tourReady: only a working library counts', () => {
  const ok = { hasSource: true, ready: true, sample: false, status: 'saved' }
  expect(tourReady(ok)).toBe(true)
  for (const status of ['error', 'offline', 'locked', 'conflict']) expect(tourReady({ ...ok, status })).toBe(false)
  expect(tourReady({ ...ok, sample: true })).toBe(false)
  expect(tourReady({ ...ok, hasSource: false })).toBe(false)
})

test('an errored source gets no tour; once it opens the tour starts', async () => {
  await idbAdapter('s_tour0002').save(serializeCollection(emptyCollection()), null)
  await saveSource({ id: 's_tour0002', name: 'This browser', kind: 'idb' })
  await setActive('s_tour0002')
  render(<App />)
  await waitFor(() => expect(useSourcesReady()).toBe(true))
  let failing = true // boot may still write its own status: hold the error until released
  const hold = () => failing && useLibrary.getState().status !== 'error' && useLibrary.getState().setStatus('error', 'The source refused the read')
  const stop = useLibrary.subscribe(hold)
  act(() => void hold())
  await new Promise((r) => setTimeout(r, 700))
  expect(card()).toBeNull()
  failing = false
  stop()
  act(() => useLibrary.getState().setStatus('saved'))
  await waitFor(() => expect(card()).not.toBeNull())
})

test('the card follows its target when the page scrolls', async () => {
  let top = 10
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 100, top, right: 300, bottom: top + 30, width: 200, height: 30, x: 100, y: top, toJSON: () => ({}) }))
  const user = await shellTour()
  await user.keyboard('{ArrowRight}{ArrowRight}')
  const before = card()!.style.getPropertyValue('--ty')
  top = 300
  act(() => void window.dispatchEvent(new Event('scroll')))
  expect(card()!.style.getPropertyValue('--ty')).not.toBe(before)
})

test('a press on the card text keeps Esc working; the next click acts (review p2T I1)', async () => {
  const user = await shellTour()
  const card0 = card()!
  await user.click(card0.querySelector('.tour-body')!)
  expect(card0.contains(document.activeElement)).toBe(true) // the card holds focus (tabIndex -1)
  await user.keyboard('{Escape}')
  expect(card()).toBeNull()
  await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add group' }))
  expect(screen.getByRole('dialog', { name: 'Add group' })).toBeInTheDocument()
})

test('Esc ends the tour even when focus fell to <body>', async () => {
  const user = await shellTour()
  act(() => (document.activeElement as HTMLElement).blur())
  await user.keyboard('{Escape}')
  expect(card()).toBeNull()
  expect(saved()).toBe('skipped')
})

test('the first click after Esc ends the tour acts (review-bm minor 3: Copy needed two clicks)', async () => {
  const user = await shellTour()
  await user.keyboard('{ArrowRight}{ArrowRight}{Escape}')
  expect(card()).toBeNull()
  await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add group' }))
  expect(screen.getByRole('dialog', { name: 'Add group' })).toBeInTheDocument()
})
