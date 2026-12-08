import { BOTH, G, def, fakeSource, fresh, lib, show } from './state'
import { press, tick, topBar, until } from './dom'

/** Focus a control the way Tab does (tooltips open on keyboard focus only), so its tooltip is on screen. */
const focused = (...sels: string[]) => async () => {
  // the first one on screen: the narrow top bar folds some tools away
  const shown = (e: HTMLElement) => !document.body.getClientRects().length || e.getClientRects().length > 0 // jsdom has no layout
  const el = await until(`control ${sels.join(' or ')}`, () => sels.flatMap((s) => [...document.querySelectorAll<HTMLElement>(s)]).find(shown))
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  el.focus()
  await tick(150)
  await until('its tooltip', () => !document.querySelector<HTMLElement>('[role=tooltip]')?.hidden)
}

export const tooltips = [
  def('tooltip', BOTH, async () => (show(G.dev), await focused('[data-tour=appearance]', '[aria-label="Show groups"]')())),
  // a tooltip with a shortcut (kbd): the group's Open all, with the current keyboard map
  def('tooltip-shortcut', BOTH, async () => (show(G.dev), await focused('.gh-acts .btn.pri')())),
  // a disabled control keeps focus, so its tooltip says why
  def('tooltip-disabled', BOTH, async () => (fakeSource('saved'), lib().load(fresh(), true), show(G.dev), await focused('[aria-label="Add group"]')())),
  // a disabled menu item shows its reason on the row
  def('menu-disabled', BOTH, async () => (fakeSource('saved'), lib().load(fresh(), true), show(G.dev), void (await press('Library', topBar())))),
]
