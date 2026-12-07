import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { expectNoA11yViolations } from './a11y'
import { bootApp } from './harness'

/** Focus is on a real, shown control: never lost to <body>, never inside something hidden or closed. */
function focusVisible(): HTMLElement {
  const el = document.activeElement as HTMLElement | null
  expect(el).not.toBeNull()
  expect(el).not.toBe(document.body)
  expect(el!.isConnected).toBe(true)
  expect(el!.closest('[hidden], [inert], dialog:not([open])')).toBeNull()
  return el!
}

/** Tab (forwards) until `want` has focus; every stop on the way is visible. */
async function tabTo(user: UserEvent, want: (el: Element) => boolean, max = 60) {
  for (let i = 0; i < max; i++) {
    await user.tab()
    if (want(focusVisible())) return document.activeElement as HTMLElement
  }
  throw new Error('never reached by Tab')
}

/** Esc closes the top layer and focus lands back on `opener`. */
async function escBackTo(user: UserEvent, opener: HTMLElement) {
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(opener))
  focusVisible()
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('keyboard only', { timeout: 60_000 }, () => {
  test('search, palette, edit, j/k, open all, help: focus always shows and Esc returns it', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => ({}) as Window)
    const { user } = await bootApp({ library: structuredClone(SAMPLE) })
    await screen.findByRole('navigation', { name: 'Library' })
    await expectNoA11yViolations(document.body)

    const search = await tabTo(user, (el) => el.id === 'search')

    // palette: Ctrl+K from the search box; Esc returns to it; again, Dev, Enter → the group opens
    await user.keyboard('{Control>}k{/Control}')
    const palette = await screen.findByRole('combobox', { name: 'Search links, groups and commands' })
    expect(palette).toHaveFocus()
    await expectNoA11yViolations(screen.getByRole('dialog', { name: 'Command palette' }))
    await escBackTo(user, search)
    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('Dev')
    const results = await screen.findByRole('listbox', { name: 'Results' })
    const dev = await within(results).findByRole('option', { name: /^Dev\b/ })
    while (dev.getAttribute('aria-selected') !== 'true') await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dev'))
    focusVisible()

    // j selects the first link, e edits it
    await user.keyboard('j')
    focusVisible()
    const opener = document.activeElement as HTMLElement
    await user.keyboard('e')
    const form = await screen.findByRole('dialog', { name: 'Edit link' })
    focusVisible()
    await expectNoA11yViolations(form)
    const title = await tabTo(user, (el) => el === within(form).getByLabelText('Title'))
    await user.keyboard('{Control>}a{/Control}GitHub home{Enter}')
    expect(title).not.toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toBe(opener))
    expect(screen.getByRole('main')).toHaveTextContent('GitHub home')

    // a second edit, closed with Esc: nothing changes, focus goes back
    await user.keyboard('e')
    await screen.findByRole('dialog', { name: 'Edit link' })
    await escBackTo(user, opener)

    // j/k move the selection; focus stays shown
    await user.keyboard('j')
    focusVisible()
    await user.keyboard('k')
    focusVisible()

    // o: open the whole group (asks first), Enter confirms
    const before = document.activeElement as HTMLElement
    await user.keyboard('o')
    const ask = await screen.findByRole('dialog', { name: /^Open \d+ links in new tabs\?$/ })
    focusVisible()
    await expectNoA11yViolations(ask)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(open).toHaveBeenCalled())
    expect(open.mock.calls.length).toBeGreaterThan(3)
    await waitFor(() => expect(document.activeElement).toBe(before))

    // ?: help, then Esc back
    await user.keyboard('?')
    const help = await screen.findByRole('dialog', { name: /Help/ })
    focusVisible()
    await expectNoA11yViolations(help)
    await escBackTo(user, before)
  })
})
