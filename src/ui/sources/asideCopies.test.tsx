import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear, get, set } from 'idb-keyval'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { encrypt } from '../../crypto/crypto'
import { downloadText } from '../../export/download'
import { useSources } from '../../storage/connect'
import { sealAside } from '../../storage/sources'
import { coll, link, yaml } from '../../storage/testkit'
import type { SourceConfig } from '../../storage/types'
import { useLibrary } from '../../store/library'
import { useToasts } from '../kit/toastStore'
import { AsideCopies } from './AsideCopies'
import { tipText } from '../tooltip/testkit'

vi.mock('../../export/download', async (orig) => ({ ...(await orig<typeof import('../../export/download')>()), downloadText: vi.fn() }))

const SRC: SourceConfig = { id: 's_a', name: 'Team gist', kind: 'gist', gistId: 'x' }
const KEY = 'cache-corrupt:s_a:1765000000000'
const PASS = 'correct horse battery'
const titles = () => useLibrary.getState().collection.groups.flatMap((g) => g.links.map((l) => l.title))

beforeEach(async () => {
  await clear()
  vi.mocked(downloadText).mockClear()
  act(() => {
    useLibrary.getState().load(coll(link('l_aaaaaaa1', 'current')))
    useLibrary.getState().setStatus('saved')
    useToasts.setState({ items: [] })
    useSources.setState({ ready: true, sources: [SRC], activeId: SRC.id, sample: false })
  })
})

const row = async () => (await screen.findByText(/^Set aside /)).closest('li') as HTMLElement

describe('Set-aside copies', () => {
  it('nothing shows when the active source has none', async () => {
    const { container } = render(<AsideCopies />)
    await new Promise((r) => setTimeout(r, 20))
    expect(container).toBeEmptyDOMElement()
  })

  it('lists when and why with the size; Restore asks first, replaces the library as one undo step', async () => {
    await set(KEY, { text: yaml(coll(link('l_bbbbbbb1', 'from the copy'))), version: 'v1', dirty: true, base: 'x' })
    const user = userEvent.setup()
    render(<AsideCopies />)
    const r = await row()
    expect(r).toHaveTextContent(/Couldn’t be read when the source opened; held unsaved edits · \d+ B/)
    await user.click(within(r).getByRole('button', { name: 'Restore' }))
    const dlg = await screen.findByRole('dialog', { name: 'Restore this copy?' })
    expect(dlg).toHaveTextContent(/Every group and link in the open library is replaced/)
    expect(dlg).toHaveTextContent(/saves to Team gist/)
    expect(titles()).toEqual(['current'])
    await user.click(within(dlg).getByRole('button', { name: 'Replace library' }))
    expect(titles()).toEqual(['from the copy'])
    act(() => useLibrary.getState().undo())
    expect(titles()).toEqual(['current'])
  })

  it('a sealed copy asks for the passphrase; a wrong one is refused without echoing it', async () => {
    await set(KEY, { text: yaml(coll(link('l_bbbbbbb1', 'sealed one'))), version: 'v1' })
    await sealAside(SRC.id, (t) => encrypt(t, PASS))
    const user = userEvent.setup()
    render(<AsideCopies />)
    const r = await row()
    expect(within(r).getByLabelText('Needs the passphrase')).toBeInTheDocument()
    expect(r).toHaveTextContent(/sealed when the source was encrypted/)
    await user.click(within(r).getByRole('button', { name: 'Restore' }))
    await user.type(await within(r).findByLabelText('Passphrase for this copy'), 'nope nope nope')
    await user.click(within(r).getByRole('button', { name: 'Open and restore' }))
    const alert = await within(r).findByRole('alert')
    expect(alert).toHaveTextContent('That passphrase doesn’t open this copy.')
    expect(document.body.textContent).not.toContain('nope nope nope')
    const field = within(r).getByLabelText('Passphrase for this copy')
    await user.clear(field)
    await user.type(field, PASS)
    await user.click(within(r).getByRole('button', { name: 'Open and restore' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Restore this copy?' })).getByRole('button', { name: 'Replace library' }))
    expect(titles()).toEqual(['sealed one'])
    expect(document.body.textContent).not.toContain(PASS)
  })

  it('Download saves decrypted YAML only after the passphrase', async () => {
    const text = yaml(coll(link('l_bbbbbbb1', 'dl')))
    await set(KEY, { text: await encrypt(text, PASS), version: 'v1' })
    const user = userEvent.setup()
    render(<AsideCopies />)
    const r = await row()
    await user.click(within(r).getByRole('button', { name: 'Download' }))
    expect(downloadText).not.toHaveBeenCalled()
    await user.type(await within(r).findByLabelText('Passphrase for this copy'), PASS)
    await user.click(within(r).getByRole('button', { name: 'Open and download' }))
    await waitFor(() => expect(downloadText).toHaveBeenCalledWith(expect.stringMatching(/^linkr-set-aside-\d{4}-\d\d-\d\d\.yaml$/), text, 'application/yaml'))
  })

  it('an unreadable copy cannot be restored but says how to recover it', async () => {
    await set(KEY, { text: 'groups: [', version: 'v1' })
    const user = userEvent.setup()
    render(<AsideCopies />)
    const r = await row()
    await user.click(within(r).getByRole('button', { name: 'Restore' }))
    expect(await within(r).findByRole('alert')).toHaveTextContent(/can’t be opened as a library .* Download it to repair it by hand/)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(titles()).toEqual(['current'])
  })

  it.each([
    ['read-only', () => useLibrary.getState().load(coll(link('l_aaaaaaa1', 'current')), true), 'This library is read-only. Save a copy to edit it.'],
    ['locked', () => useLibrary.getState().setStatus('locked'), 'Unlock this source before restoring'],
    ['in conflict', () => useLibrary.getState().setStatus('conflict'), 'Resolve the conflict before restoring'],
    ['still opening', () => useLibrary.getState().setLoading(true), 'Available once your library has opened'],
  ])('Restore is off, with the reason, while the library is %s', async (_, make, why) => {
    await set(KEY, { text: yaml(coll(link('l_bbbbbbb1', 'x'))), version: 'v1' })
    act(make)
    render(<AsideCopies />)
    const b = within(await row()).getByRole('button', { name: 'Restore' })
    expect(b).toBeOff()
    expect(tipText(b)).toEqual(why)
  })

  it('a lock arriving while the confirm is open stops the restore', async () => {
    await set(KEY, { text: yaml(coll(link('l_bbbbbbb1', 'copy'))), version: 'v1' })
    const user = userEvent.setup()
    render(<AsideCopies />)
    await user.click(within(await row()).getByRole('button', { name: 'Restore' }))
    const dlg = await screen.findByRole('dialog', { name: 'Restore this copy?' })
    act(() => useLibrary.getState().setStatus('locked'))
    await user.click(within(dlg).getByRole('button', { name: 'Replace library' }))
    expect(titles()).toEqual(['current'])
    expect(useToasts.getState().items.map((t) => t.message)).not.toContain('Restored the set-aside copy.')
  })

  it('restoring drops Trash entries past 30 days, like opening a file', async () => {
    const c = coll(link('l_bbbbbbb1', 'copy'))
    c.trash = [{ item: link('l_ccccccc1', 'old'), from: c.groups[0].id, deleted: '2020-01-01T00:00:00.000Z' }]
    await set(KEY, { text: yaml(c), version: 'v1' })
    const user = userEvent.setup()
    render(<AsideCopies />)
    await user.click(within(await row()).getByRole('button', { name: 'Restore' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Restore this copy?' })).getByRole('button', { name: 'Replace library' }))
    expect(titles()).toEqual(['copy'])
    expect(useLibrary.getState().collection.trash).toEqual([])
  })

  it('Delete asks, then removes the copy', async () => {
    await set(KEY, { text: 'x', version: null })
    const user = userEvent.setup()
    const { container } = render(<AsideCopies />)
    await user.click(within(await row()).getByRole('button', { name: 'Delete' }))
    await user.click(within(await screen.findByRole('dialog', { name: 'Delete this copy?' })).getByRole('button', { name: 'Delete copy' }))
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    expect(await get(KEY)).toBeUndefined()
  })
})
