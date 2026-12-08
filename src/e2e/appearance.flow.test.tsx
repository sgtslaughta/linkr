import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { expectNoA11yViolations } from './a11y'
import { bootApp, storedYaml } from './harness'

const T = '2026-03-02T10:00:00.000Z'
const html = () => document.documentElement
const nav = () => screen.getByRole('navigation', { name: 'Library' })

/** The sample, with two more github.com links in Dev so auto-group has a domain to group. */
function library() {
  const c = structuredClone(SAMPLE)
  c.groups.find((g) => g.name === 'Dev')!.links.push(
    { id: 'l_e2egh001', url: 'https://github.com/rust-lang/rust', title: 'rust-lang/rust', added: T, updated: T },
    { id: 'l_e2egh002', url: 'https://github.com/vitejs/vite', title: 'vitejs/vite', added: T, updated: T },
  )
  return c
}

async function appearance(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Appearance' }))
  return screen.getByRole('dialog', { name: 'Appearance' })
}

/** The rules of every adopted (constructed) stylesheet. */
const adopted = () => document.adoptedStyleSheets.flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n')

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('appearance', { timeout: 60_000 }, () => {
  test('theme and mode survive a reload; a device-only theme and an undone auto-group leave the YAML as it was; custom CSS is adopted', async () => {
    const { user, reboot } = await bootApp({ library: library() })
    await screen.findByRole('navigation', { name: 'Library' })
    let panel = await appearance(user)
    await expectNoA11yViolations(panel)
    await user.click(within(panel).getByRole('radio', { name: /Index Grid/ }))
    await user.click(within(panel).getByRole('radio', { name: 'Dark' }))
    await waitFor(async () => expect(await storedYaml()).toContain('index-grid'))

    await reboot()
    await screen.findByRole('navigation', { name: 'Library' })
    expect(html()).toHaveAttribute('data-theme', 'index-grid')
    expect(html()).toHaveAttribute('data-mode', 'dark')

    // this device only: the page changes, the library file doesn't
    const before = await storedYaml()
    panel = await appearance(user)
    await user.click(within(panel).getByRole('radio', { name: 'This device only' }))
    await user.click(within(panel).getByRole('radio', { name: /Terminal Yellow/ }))
    await waitFor(() => expect(html()).toHaveAttribute('data-theme', 'terminal-yellow'))
    await user.keyboard('{Escape}')
    expect(await storedYaml()).toBe(before)

    // auto-group by domain, then Undo: the saved text is byte-for-byte what it was
    await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
    await user.click(screen.getByRole('button', { name: /Auto-group/ }))
    await user.click(screen.getByRole('radio', { name: 'This group' }))
    const dlg = screen.getByRole('dialog', { name: /Auto-group/ })
    await expectNoA11yViolations(dlg)
    await user.click(within(dlg).getByRole('button', { name: 'Apply' }))
    expect(screen.getAllByText(/^Grouped \d+ links into 1 group$/).length).toBeGreaterThan(0)
    await waitFor(async () => expect(await storedYaml()).toContain('name: github.com'))
    await user.click(screen.getAllByRole('button', { name: 'Undo' }).find((b) => b.closest('.toast'))!)
    await waitFor(async () => expect(await storedYaml()).toBe(before))

    // custom CSS: a constructed sheet, never a <style> element
    panel = await appearance(user)
    await user.click(within(panel).getByText('Custom CSS', { selector: 'summary' }))
    await user.click(within(panel).getByLabelText('Custom CSS'))
    await user.paste('a{color:red}')
    await user.click(within(panel).getByRole('button', { name: 'Apply custom CSS' }))
    await waitFor(() => expect(adopted()).toMatch(/a\s*\{\s*color:\s*red/))
    expect(document.head.querySelector('style')).toBeNull()
    expect(document.querySelector('style')).toBeNull()
    await waitFor(async () => expect(await storedYaml()).toContain('color:red'))
  })
})
