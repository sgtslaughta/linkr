import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { runWizard, startAt } from '../ui/sources/wizardTestkit'
import { expectNoA11yViolations } from './a11y'
import { bootApp, storedYaml } from './harness'

const card = () => document.querySelector<HTMLElement>('[data-tour-card]')
const nav = () => screen.getByRole('navigation', { name: 'Library' })

afterEach(() => vi.unstubAllGlobals())

describe('first run', { timeout: 60_000 }, () => {
  test('Welcome → empty library → tour → Skip → group and link → reload keeps them, no tour', async () => {
    const { user, reboot } = await bootApp({ tour: true })
    const welcome = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
    await expectNoA11yViolations(welcome)
    await startAt(user, welcome, 'Local', 'Browser storage')
    await runWizard(user, screen.getByRole('dialog', { name: 'Add a source' }))
    expect(await screen.findByText('No links yet')).toBeInTheDocument()

    // the tour starts once the library has settled
    await waitFor(() => expect(card()).not.toBeNull())
    await user.click(within(card()!).getByRole('button', { name: 'Skip tour' }))
    expect(card()).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Add group' }))
    const gf = screen.getByRole('dialog', { name: 'Add group' })
    await user.type(within(gf).getByLabelText('Name'), 'Dev')
    await user.click(within(gf).getByRole('button', { name: 'Save' }))
    await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))

    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add link' }))
    const lf = screen.getByRole('dialog', { name: 'Add link' })
    await user.type(within(lf).getByLabelText('URL'), 'https://doc.rust-lang.org/std/')
    await user.clear(within(lf).getByLabelText('Title')) // the URL filled in its domain
    await user.type(within(lf).getByLabelText('Title'), 'Rust std docs')
    await user.type(within(lf).getByLabelText('Short name'), 'rs')
    await user.click(within(lf).getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('option', { name: /Rust std docs/ })).toBeInTheDocument()
    await waitFor(async () => expect(await storedYaml()).toContain('Rust std docs')) // the 2 s autosave

    await reboot()
    await user.click(await within(await screen.findByRole('navigation', { name: 'Library' })).findByRole('treeitem', { name: /^Dev\b/ }))
    expect(await screen.findByRole('option', { name: /Rust std docs/ })).toBeInTheDocument()
    // the tour had its one run: a settled reload doesn't bring it back
    expect(JSON.parse(localStorage.getItem('linkr:tour')!).status).toBe('skipped')
    await expect(waitFor(() => expect(card()).not.toBeNull(), { timeout: 1000 })).rejects.toThrow() // past the 400 ms settle
  })
})
