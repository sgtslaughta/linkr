import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { encrypt } from '../../crypto/crypto'
import { emptyCollection } from '../../model/types'
import { coll, link, yaml } from '../../storage/testkit'
import { useLibrary } from '../../store/library'
import { useToasts } from '../kit/toastStore'
import { Wizard } from './Wizard'
import { nextButton, runWizard } from './wizardTestkit'

const finishSetup = vi.hoisted(() => vi.fn())
vi.mock('../../storage/setup', async (orig) => ({ ...(await orig<typeof import('../../storage/setup')>()), finishSetup }))

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))

beforeEach(() => {
  useToasts.setState({ items: [] })
  finishSetup.mockReset()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => (url.includes('/contents/') ? json({ content: b64(yaml(coll(link('l_aaaaaaa1')))), encoding: 'base64', sha: 's1' }) : json({ private: true, permissions: { push: true } }))),
  )
})
afterEach(() => vi.unstubAllGlobals())

async function connect(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('GitHub token'), 'tok_x1')
  await user.type(screen.getByLabelText('Owner'), 'me')
  await user.type(screen.getByLabelText('Repository'), 'r')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
}

describe('finishing', () => {
  it('a library that failed to load after Finish reports the failure, not success', async () => {
    act(() => useLibrary.getState().load(coll(link('l_bbbbbbb1'))))
    finishSetup.mockImplementation(async () => useLibrary.getState().setStatus('offline', 'Could not reach GitHub.'))
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh={false} onDone={() => {}} />)
    await connect(user)
    await runWizard(user, document.body)
    await waitFor(() => expect(finishSetup).toHaveBeenCalled())
    const last = useToasts.getState().items.at(-1)
    expect(last?.message).toMatch(/Could not reach GitHub/)
    expect(last?.message).not.toMatch(/^Saved/)
  })
  it('still locked after Finish → error toast pointing to the passphrase, no success', async () => {
    finishSetup.mockImplementation(async () => useLibrary.getState().setStatus('locked', 'Wrong passphrase'))
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh onDone={() => {}} />)
    await connect(user)
    await runWizard(user, document.body)
    await waitFor(() => expect(finishSetup).toHaveBeenCalled())
    const all = useToasts.getState().items
    expect(all.at(-1)?.message).toMatch(/still locked.*passphrase/)
    expect(all.some((t) => /^(Opened|Saved)/.test(t.message))).toBe(false)
  })
  it('a short passphrase that opened the file doesn’t block going back and on', async () => {
    const sealed = await encrypt(yaml(coll(link('l_aaaaaaa1'))), 'short')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url.includes('/contents/') ? json({ content: b64(sealed), encoding: 'base64', sha: 's1' }) : json({ private: true, permissions: { push: true } }))),
    )
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh onDone={() => {}} />)
    await connect(user)
    await user.type(await screen.findByLabelText('Passphrase', { selector: 'input' }), 'short')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    await screen.findByText('The passphrase opens this file.')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.queryByText(/Use at least/)).toBeNull()
    expect(await screen.findByText('The passphrase opens this file.')).toBeInTheDocument()
  })
  it('a read-only library (newer format) is never offered merge or replace', async () => {
    act(() => useLibrary.getState().load(emptyCollection(), true))
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh={false} onDone={() => {}} />)
    await connect(user)
    await user.click(await nextButton(document.body))
    expect(screen.queryByRole('radiogroup', { name: 'First sync' })).toBeNull()
    expect(screen.getByText('Opens the library there (1 link).')).toBeInTheDocument()
  })
})
