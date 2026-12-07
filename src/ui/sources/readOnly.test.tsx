import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { emptyCollection } from '../../model/types'
import { useSources } from '../../storage/connect'
import { createAdapter } from '../../storage/registry'
import { setSourceSync } from '../../storage/setup'
import { listSources, saveSource } from '../../storage/sources'
import { closeSession } from '../../storage/sync'
import { coll, link, yaml } from '../../storage/testkit'
import type { SourceConfig } from '../../storage/types'
import { useLibrary } from '../../store/library'
import { useToasts } from '../kit/toastStore'
import { saveFromGesture } from '../useShellKeys'
import { encrypt } from '../../crypto/crypto'
import { CheckPanel, SyncPanel } from './Panels'
import { Wizard } from './Wizard'
import { runWizard } from './wizardTestkit'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const repo: SourceConfig = { id: 's_ro', name: 'me/r', kind: 'github-file', owner: 'me', repo: 'r', path: 'linkr.yaml', branch: 'main', readOnly: true }

beforeEach(async () => {
  await clear()
  act(() => useLibrary.getState().load(emptyCollection()))
  useToasts.setState({ items: [] })
})
afterEach(async () => {
  vi.unstubAllGlobals()
  await closeSession()
})

describe('Check connection', () => {
  it('the passphrase asked in the row is for this check only', async () => {
    const sealed = await encrypt(yaml(coll(link('l_aaaaaaa1'))), 'pw pw pw pw')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(sealed)))
    render(<CheckPanel s={{ id: 's_u', name: 'u', kind: 'url', url: 'https://x.test/l.yaml' }} />)
    expect(await screen.findByText(/Used for this check only; not kept/)).toBeInTheDocument()
    expect(screen.queryByText(/Stored only on this device/)).toBeNull()
  })
})

describe('Continue read-only', () => {
  it('the source is stored read-only and the library opens read-only', async () => {
    const save = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') return save(), json({}, 403)
        if (url.includes('/contents/')) return json({ content: b64(yaml(coll(link('l_aaaaaaa1')))), encoding: 'base64', sha: 's1' })
        return json({ private: true, permissions: { push: false } })
      }),
    )
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh onDone={() => {}} />)
    await user.type(screen.getByLabelText('GitHub token'), 'tok_x1')
    await user.type(screen.getByLabelText('Owner'), 'me')
    await user.type(screen.getByLabelText('Repository'), 'r')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.click(await screen.findByRole('button', { name: 'Continue read-only' }))
    await runWizard(user, document.body)
    await waitFor(() => expect(useLibrary.getState().collection.groups[0]?.links).toHaveLength(1))
    expect(useLibrary.getState().readOnly).toBe(true)
    expect(await listSources()).toMatchObject([{ readOnly: true, sync: { autosave: false } }])
    expect(save).not.toHaveBeenCalled()
  })

  it('a read-only source can never write: its adapter says so', () => {
    expect(createAdapter(repo, 't').canWrite).toBe(false)
    expect(createAdapter({ ...repo, readOnly: undefined }, 't').canWrite).toBe(true)
  })

  it('Ctrl+S explains instead of failing', () => {
    useSources.setState({ ready: true, sources: [repo], activeId: repo.id, sample: false })
    act(() => useLibrary.getState().load(emptyCollection(), true))
    saveFromGesture()
    expect(useToasts.getState().items.at(-1)?.message).toBe('me/r was added read-only: Linkr can’t save to it.')
  })

  it('sync settings can’t turn autosave back on', async () => {
    await saveSource(repo)
    await setSourceSync(repo, { autosave: true, watch: 60 })
    expect((await listSources())[0].sync).toEqual({ autosave: false, watch: 60 })
    render(<SyncPanel s={repo} onDone={() => {}} />)
    expect(screen.getByRole('switch', { name: 'Save changes automatically' })).toBeDisabled()
  })

  it('sync settings keep what was recorded meanwhile (no stale copy)', async () => {
    await saveSource({ ...repo, readOnly: undefined, encrypted: true })
    await setSourceSync({ ...repo, readOnly: undefined }, { autosave: true, watch: 0 })
    expect((await listSources())[0]).toMatchObject({ encrypted: true, sync: { autosave: true, watch: 0 } })
  })
})
