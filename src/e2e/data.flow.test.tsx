import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { groupMenu } from '../ui/groupMenuTest'
import { expectNoA11yViolations } from './a11y'
import { bootApp, storedYaml } from './harness'

/** A browser export: GitHub, then the same page again behind www and a tracking parameter; MDN once. */
const BOOKMARKS = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<DL><p>
  <DT><H3>Dev</H3>
  <DL><p>
    <DT><A HREF="https://github.com">GitHub</A>
    <DT><A HREF="https://www.github.com/?utm_source=x">GitHub (from a newsletter)</A>
    <DT><A HREF="https://developer.mozilla.org/">MDN</A>
  </DL><p>
</DL><p>`

const blobs: Blob[] = []
beforeEach(() => {
  blobs.length = 0
  URL.createObjectURL = (b: Blob | MediaSource) => (blobs.push(b as Blob), 'blob:linkr')
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const options = () => within(screen.getByRole('grid')).getAllByRole('row')

describe('import, export and trash', { timeout: 60_000 }, () => {
  test('import with a duplicate → Skip → one GitHub; export has it; a deleted group comes back from Trash', async () => {
    const { user } = await bootApp()
    const welcome = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
    await user.click(within(welcome).getByRole('button', { name: 'Import browser bookmarks' }))
    const dlg = await screen.findByRole('dialog', { name: 'Import bookmarks' })
    await user.upload(within(dlg).getByLabelText('Bookmarks file'), new File([BOOKMARKS], 'bookmarks.html', { type: 'text/html' }))
    const preview = await within(dlg).findByRole('status', { name: 'Import preview' })
    expect(preview).toHaveTextContent(/1 duplicate/)
    await user.click(within(dlg).getByRole('radio', { name: 'Skip' }))
    expect(preview).toHaveTextContent('1 duplicate skipped')
    await expectNoA11yViolations(dlg)
    await user.click(within(dlg).getByRole('button', { name: 'Import' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Import bookmarks' })).toBeNull())

    const imported = within(nav()).getAllByRole('treeitem').find((t) => /^Imported/.test(t.textContent ?? ''))!
    await user.click(imported)
    await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
    const names = options().map((o) => o.textContent ?? '')
    expect(names.filter((n) => /GitHub/.test(n))).toHaveLength(1)
    expect(names.some((n) => /MDN/.test(n))).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Library' }))
    await user.click(screen.getByRole('menuitem', { name: 'Export…' }))
    const ex = screen.getByRole('dialog', { name: /Export/ })
    await expectNoA11yViolations(ex)
    await user.click(within(ex).getByRole('radio', { name: 'Browser bookmarks (HTML)' })) // YAML is the default
    await user.click(within(ex).getByRole('button', { name: 'Download' }))
    const html = await blobs[0].text()
    expect(html).toMatch(/<DT><A HREF="https:\/\/github\.com\/?"/)
    expect(html).not.toContain('utm_source')

    // delete Dev → Trash lists it → Restore puts it back where it was
    await groupMenu(user, 'Dev', 'Move group to Trash')
    const ask = screen.getByRole('dialog', { name: 'Move to Trash' })
    expect(ask).toHaveTextContent('Move “Dev” and its 2 links to Trash?')
    await user.click(within(ask).getByRole('button', { name: 'Move to Trash' }))
    expect(within(nav()).queryByRole('treeitem', { name: /^Dev\b/ })).toBeNull()
    await user.click(within(nav()).getByRole('button', { name: /^Trash, 1 item/ }))
    const row = screen.getByRole('row', { name: /Dev/ })
    await expectNoA11yViolations(screen.getByRole('main'))
    await user.click(within(row).getByRole('button', { name: 'Restore' }))
    expect(within(nav()).getByRole('treeitem', { name: /^Dev\b/ })).toHaveAttribute('aria-level', '2') // back inside Imported
    await waitFor(async () => expect(await storedYaml()).toMatch(/name: Dev[\s\S]*MDN/))
  })
})
