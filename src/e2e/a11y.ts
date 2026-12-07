import axe from 'axe-core'
import { expect } from 'vitest'

/**
 * Known gaps, each tracked in the Task 11 report; only nodes matching the selector are let through.
 * nested-interactive: link rows are listbox options holding their own link and buttons (needs a grid/list redesign).
 */
const KNOWN: Record<string, string> = { 'nested-interactive': '[role=option]' }

/** axe-core WCAG checks on `el`. color-contrast is off: jsdom has no layout (token tests and screenshots cover it). */
export async function expectNoA11yViolations(el: HTMLElement): Promise<void> {
  const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false } } })
  const found = r.violations
    .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !(KNOWN[v.id] && document.querySelector(String(n.target[0]))?.matches(KNOWN[v.id]))) }))
    .filter((v) => v.nodes.length)
    .map((v) => `${v.id}: ${v.help}\n${v.nodes.map((n) => `  ${n.html.slice(0, 160)}`).join('\n')}`)
  expect(found, found.join('\n')).toEqual([])
}
