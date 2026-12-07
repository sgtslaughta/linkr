import axe from 'axe-core'
import { expect } from 'vitest'

/** axe-core WCAG checks on `el`. color-contrast is off: jsdom has no layout (token tests and screenshots cover it). */
export async function expectNoA11yViolations(el: HTMLElement): Promise<void> {
  const r = await axe.run(el, { rules: { 'color-contrast': { enabled: false } } })
  const found = r.violations.map((v) => `${v.id}: ${v.help}\n${v.nodes.map((n) => `  ${n.html.slice(0, 160)}`).join('\n')}`)
  expect(found, found.join('\n')).toEqual([])
}
