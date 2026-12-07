/** DOM helpers for surface setups: drive the real UI like a user, and throw when a control is not there. */

export const tick = (ms = 25) => new Promise<void>((r) => setTimeout(r, ms))

/** Poll until `fn` gives a value; throws `not found: <what>` so a broken setup never shoots the wrong state. */
export async function until<T>(what: string, fn: () => T | null | undefined | false, ms = 4000): Promise<T> {
  const t0 = Date.now()
  for (;;) {
    const v = fn()
    if (v) return v
    if (Date.now() - t0 > ms) throw new Error(`not found: ${what}`)
    await tick()
  }
}

const CLICKABLE = 'button,[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=radio],[role=tab],a[href],summary,[role=option],.tile[role=row],.miller-item[role=row]'
const MENU_ITEMS = '[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox]'
const norm = (s: string) => s.replace(/[….]+$/, '').replace(/\s+/g, ' ').trim().toLowerCase()
const raw = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()
/** In a real browser only what takes space counts (jsdom has no layout). */
const painted = (el: Element) => !document.body.getClientRects().length || el.getClientRects().length > 0
const usable = (el: Element) => painted(el) && !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true'

/** The usable control whose accessible name is `name` (a string: the whole name, case and trailing … ignored; or a RegExp). */
export function find(name: string | RegExp, root: ParentNode = document, sel = CLICKABLE): HTMLElement | null {
  const want = typeof name === 'string' ? norm(name) : null
  const re = typeof name === 'string' ? null : name
  for (const el of root.querySelectorAll<HTMLElement>(sel)) {
    if (!usable(el)) continue
    if (re ? re.test(raw(el)) : norm(raw(el)) === want) return el
  }
  return null
}

/** The topmost open dialog or side sheet. */
export const dialog = () => until('an open dialog', () => [...document.querySelectorAll<HTMLElement>('dialog[open], .sheet[role=dialog]')].at(-1))

/** Click a control by name; a tool the narrow top bar folded away is reached through More. */
export async function press(name: string | RegExp, root: ParentNode = document): Promise<HTMLElement> {
  let el: HTMLElement | null
  try {
    el = await until(`button "${name}"`, () => find(name, root), 700)
  } catch (e) {
    const more = root === document ? find('More') : null
    if (!more) throw e
    more.click()
    el = await until(`menu item "${name}"`, () => find(name, document, MENU_ITEMS))
  }
  el.click()
  await tick()
  return el
}

/** Open a top-bar menu and choose an item. */
export async function menu(button: string, item: string | RegExp): Promise<void> {
  await press(button)
  await press(item)
}

/** The input a <label> names, or an element with that aria-label. */
export const field = (label: string, root: ParentNode = document) =>
  until<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`field "${label}"`, () => {
    const want = norm(label)
    const flat = (s: string) => norm(s).replace(/ /g, '') // "Short name" also finds "Shortname"
    for (const l of root.querySelectorAll('label')) if (flat(l.textContent ?? '').startsWith(flat(want)) && l.control) return l.control as HTMLInputElement
    return [...root.querySelectorAll<HTMLInputElement>('[aria-label]')].find((e) => norm(e.getAttribute('aria-label')!) === want)
  })

/** Set a text input, textarea or select like typing would (React hears it). */
export function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, v: string): void {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}

export async function type(label: string, v: string, root: ParentNode = document): Promise<void> {
  const el = await field(label, root)
  el.focus()
  setValue(el, v)
  await tick()
}

/** A keyboard shortcut, as if pressed with nothing focused. */
export async function key(k: string, init: KeyboardEventInit = {}): Promise<void> {
  ;(document.activeElement as HTMLElement | null)?.blur?.()
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
  await tick(10)
}

/** Press a key until its effect shows: the key handlers follow the selection, which may not have rendered yet. */
export async function keyUntil<T>(k: string, what: string, done: () => T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 6; i++) {
    await key(k)
    try {
      return await until(what, done, 400)
    } catch {
      /* the handler was not ready: press again */
    }
  }
  throw new Error(`not found: ${what}`)
}

/** The top bar: its Library menu, not the sidebar's Library row (P3-046), which has the same name. */
export const topBar = (): ParentNode => document.querySelector('header.top') ?? document

/** Bring an element into view (its scroll parent moves, not the page). */
export function reveal(el: Element): void {
  el.scrollIntoView?.({ block: 'start' })
}

/** Open an Appearance panel section by its title and show it. */
export async function openPanelSection(title: string): Promise<void> {
  const sum = await until(`section "${title}"`, () => [...document.querySelectorAll('details.tp-sec > summary')].find((s) => s.textContent === title))
  ;(sum.parentElement as HTMLDetailsElement).open = true
  await tick()
  reveal(sum)
}

/** Show a Settings section by its heading. */
export async function showHeading(text: string): Promise<void> {
  reveal(await until(`heading "${text}"`, () => [...document.querySelectorAll('h3')].find((h) => h.textContent === text)))
}
