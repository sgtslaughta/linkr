import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@uiw/react-codemirror'
import { readFileSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { AutoGroupDialog } from './AutoGroupDialog'
import { YamlEditor } from './YamlEditor'
import { Shell } from './Shell'
import { groupMenu } from './groupMenuTest'
import { openPanel, section } from './theme-panel/testkit'
import { hoverTip } from './tooltip/testkit'

const file = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8')
const css = (f: string) => file(`./theme/${f}`)

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

test('P3-083: toast transitions and entry animation are at most 200 ms', () => {
  const ms = [...css('toast.css').matchAll(/(?<![\d.])(\d+)ms/g)].map((m) => Number(m[1]))
  expect(ms.length).toBeGreaterThan(3)
  for (const n of ms.filter((n) => n !== 900)) expect(n).toBeLessThanOrEqual(200) // 900 ms: the looping spinner
})

test('P3-025: the custom CSS and preset textareas carry the code class (mono in CG/TY)', () => {
  expect(file('./theme-panel/sections-advanced.tsx').match(/className="tp-css code"/g)).toHaveLength(2)
})

test('P3-026: the Import file label shows a ring when its input has focus-visible', () => {
  expect(css('appearance.css')).toMatch(/label\.btn:has\(input:focus-visible\)\s*\{[^}]*outline: 2px solid var\(--focus\)/)
})

test('P3-027/090: autogroup footer is right-aligned, help first, Cancel then Apply', () => {
  render(<AutoGroupDialog open groupId="g_00000002" onClose={() => {}} />)
  const foot = document.querySelector('.ag-foot') as HTMLElement
  const names = within(foot).getAllByRole('button').map((b) => b.textContent || b.getAttribute('aria-label'))
  expect(names).toEqual(['Help: Auto-group', 'Cancel', 'Apply'])
  expect(css('autogroup.css')).toMatch(/\.ag-foot > \.help-link:first-child \{ margin-inline-end: auto/)
})

test('P3-085: the YAML caret stops blinking when reduced motion is on, and follows changes', () => {
  let reduce = false
  const subs: (() => void)[] = []
  vi.stubGlobal('matchMedia', (q: string) => ({
    get matches() {
      return reduce && q.includes('reduce')
    },
    addEventListener: (_: string, f: () => void) => q.includes('reduce') && subs.push(f),
    removeEventListener() {},
  }))
  render(<YamlEditor onClose={() => {}} />)
  const view = EditorView.findFromDOM(document.querySelector('.cm-editor') as HTMLElement) as EditorView
  const rate = () => (view.dom.querySelector('.cm-cursorLayer') as HTMLElement).style.animationDuration
  expect(rate()).toBe('1200ms')
  reduce = true
  act(() => subs.forEach((f) => f()))
  expect(rate()).toBe('0ms')
  vi.unstubAllGlobals()
})

test('P3-091: a group with no appearance explains why Reset is disabled', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await groupMenu(user, 'Games', /Edit group/)
  const form = screen.getByRole('dialog', { name: /^Edit group/ })
  await user.click(within(form).getByText('Group appearance', { selector: 'summary' }))
  const reset = within(form).getByRole('button', { name: 'Reset group appearance' })
  expect(await hoverTip(user, reset)).toBe('Already the theme default')
})

test.each(['catalog-number', 'terminal-yellow'] as const)('P3-087: Row height spans -16 to +32 around the theme rows in %s', async (base) => {
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme = { base, mode: 'light' })))
  const { user, panel } = await openPanel()
  const shape = await section(user, panel, 'Shape')
  const r = within(shape).getByRole('slider', { name: 'Row height' }) as HTMLInputElement
  const own = base === 'terminal-yellow' ? 64 : 48
  expect([Number(r.min) - own, Number(r.max) - own]).toEqual([-16, 32])
})

test('a saved row height below the range shows the clamped value on slider and number alike', async () => {
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme = { base: 'terminal-yellow', mode: 'light', tokens: { rowH: '36px' } })))
  const { user, panel } = await openPanel()
  const shape = await section(user, panel, 'Shape')
  const r = within(shape).getByRole('slider', { name: 'Row height' }) as HTMLInputElement
  expect(r.value).toBe('48')
  expect(r.closest('.tp-row')!.querySelector('output')!.textContent).toBe('−16')
  expect(useLibrary.getState().collection.settings.theme?.tokens?.rowH).toBe('36px') // stored YAML untouched
})

test('P3-088: the background Value row has a reset', async () => {
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme = { base: 'catalog-number', mode: 'light', background: { kind: 'solid', value: '#dfe8f5' } })))
  const { user, panel } = await openPanel()
  const bg = await section(user, panel, 'Background')
  await user.click(within(bg).getByRole('button', { name: 'Reset Background value to theme default' }))
  expect(useLibrary.getState().collection.settings.theme?.background?.value).toBeUndefined()
})
