import { afterEach, expect, test, vi } from 'vitest'
import { TOUR_STEPS, resolveStep } from './tourSteps'

const step = (id: string) => TOUR_STEPS.find((s) => s.id === id)!
/** jsdom lays nothing out: treat every element without `data-hidden` as laid out. */
function layout(html: string) {
  document.body.innerHTML = html
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return (this.hasAttribute('data-hidden') ? [] : [{}]) as unknown as DOMRectList
  })
}
afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

// the top bar as a 1440 desktop and a 390 phone render it (the phone folds YAML, Appearance and Sources into ⋯)
const DESKTOP = `<header class="top"><label data-tour="search"></label><div data-tour="add"><button aria-label="More ways to add"></button></div><button data-tour="yaml"></button>
  <button data-tour="appearance"></button><button aria-label="Library"></button><button aria-label="Sources"></button>
  <button class="sync" data-demo></button><button data-tour="help"></button></header><nav data-tour="nav"></nav>
  <main><div data-tour="views"></div><span class="short">gh</span></main>`
const PHONE = `<header class="top"><label data-tour="search"></label><div data-tour="add"></div><button aria-label="Library"></button>
  <button aria-label="More"></button><button class="sync" data-demo></button><button data-tour="help" data-hidden></button></header>
  <nav data-tour="nav"></nav><main><div data-tour="views"></div><span class="short">gh</span></main>`

test.each([['1440', DESKTOP], ['390', PHONE]])('143-145 (R20): every step but the welcome has a target in the demo at %s', (_w, html) => {
  layout(html)
  for (const s of TOUR_STEPS.slice(1)) expect(resolveStep(s).el, s.id).not.toBeNull()
})

test('143: the Shortnames step points at a shortname and mentions go-link setup; without one, at Add link', () => {
  layout(DESKTOP)
  const r = resolveStep(step('detail'))
  expect(r.el).toHaveClass('short')
  expect(r.body).toMatch(/Capture and go-links/)
  layout(DESKTOP.replace('<span class="short">gh</span>', ''))
  expect(resolveStep(step('detail')).el).toHaveAttribute('data-tour', 'add')
})

test('144: in the demo the sync step points at the demo chip and says nothing is saved', () => {
  layout(DESKTOP)
  const r = resolveStep(step('status'))
  expect(r.el).toHaveAttribute('data-demo')
  expect(r.body).toMatch(/nothing is saved/)
  expect(r.body).not.toMatch(/^Changes save automatically/)
})

test('145: on a phone, folded tools point at ⋯ and Help at the Library menu, with copy that says so', () => {
  layout(PHONE)
  for (const id of ['yaml', 'appearance']) {
    const r = resolveStep(step(id))
    expect(r.el).toHaveAttribute('aria-label', 'More')
    expect(r.body).toMatch(/⋯ menu/)
  }
  const help = resolveStep(step('help'))
  expect(help.el).toHaveAttribute('aria-label', 'Library')
  expect(help.body).toMatch(/Library menu/)
  expect(help.body).not.toMatch(/press/i)
})

test('146: the welcome counts the steps', () => {
  expect(step('welcome').body).toContain('{count} quick steps')
  expect(step('welcome').body).not.toMatch(/short tour/)
})

test('081 (R9): tour and tooltip copy use US spelling', async () => {
  const { TIPS } = await import('../../help/tips')
  const { HELP_TOPICS } = await import('../../help/topics')
  expect(JSON.stringify([TOUR_STEPS, TIPS, HELP_TOPICS])).not.toMatch(/colour/i)
})

test('review: on a touch screen the search step says tap Search, not a key to press', () => {
  layout(PHONE)
  expect(resolveStep(step('search'), document, true).body).toMatch(/^Tap Search/)
  expect(resolveStep(step('search'), document, false).body).toContain('{search}')
})

test('add step: the ▾ beside Add where it is laid out, the ⋯ menu where it is folded (phone)', () => {
  layout(DESKTOP)
  expect(resolveStep(step('add')).body).toMatch(/bookmarklet, from the ▾ beside the \+ button/)
  layout(PHONE)
  const r = resolveStep(step('add'))
  expect(r.el).toHaveAttribute('data-tour', 'add')
  expect(r.body).toMatch(/Import bookmarks and the Save to Linkr bookmarklet are in the ⋯ menu/)
  expect(r.body).not.toMatch(/▾/)
})
