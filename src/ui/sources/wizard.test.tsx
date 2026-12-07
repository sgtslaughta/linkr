import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear, keys } from 'idb-keyval'
import { encrypt } from '../../crypto/crypto'
import { emptyCollection } from '../../model/types'
import { listSources } from '../../storage/sources'
import { useSources } from '../../storage/connect'
import { closeSession } from '../../storage/sync'
import { coll, link, yaml } from '../../storage/testkit'
import { useLibrary } from '../../store/library'
import { SourceDialog } from '../SourceDialog'
import { Wizard } from './Wizard'
import { nextButton, runWizard } from './wizardTestkit'

const TOKEN = 'ghp_SUPERSECRET_abc123'
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const steps = () => [...screen.getByRole('navigation', { name: 'Setup steps' }).querySelectorAll('.stp-t')].map((e) => e.textContent)
const heading = () => screen.getByRole('heading', { level: 3 }).textContent

/**
 * Finish the wizard and wait for its whole open to end (onDone): a test that stops once the links show leaves
 * the open's last writes (markEncrypted's saveSource) running into the next test, after its cleared IndexedDB.
 */
const done = vi.fn()
async function finished(user: ReturnType<typeof userEvent.setup>) {
  await runWizard(user, document.body)
  await waitFor(() => expect(done).toHaveBeenCalledOnce())
}

beforeEach(async () => {
  done.mockClear()
  // 600k-round PBKDF2, run ~5× per encrypted test, outlasts the timeouts on a loaded machine: same KDF, fewer rounds
  const derive = crypto.subtle.deriveKey.bind(crypto.subtle)
  vi.spyOn(crypto.subtle, 'deriveKey').mockImplementation((alg, ...rest) => derive({ ...(alg as Pbkdf2Params), iterations: 1000 }, ...rest))
  await clear()
  act(() => useLibrary.getState().load(emptyCollection()))
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await closeSession()
})

/** A GitHub repo file holding `text`; `push` says whether the token may write. */
function github(text: string | null, push = true) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/contents/')) return text === null ? json({}, 404) : json({ content: b64(text), encoding: 'base64', sha: 's1' })
      return json({ private: true, permissions: { push } })
    }),
  )
}
async function toCheck(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('GitHub token'), TOKEN)
  await user.type(screen.getByLabelText('Owner'), 'me')
  await user.type(screen.getByLabelText('Repository'), 'r')
  await user.click(screen.getByRole('button', { name: 'Continue' }))
}

describe('setup wizard', () => {
  it('shows only the steps that apply, and goes back to completed steps only', async () => {
    const user = userEvent.setup()
    render(<Wizard fresh onDone={() => {}} />)
    expect(heading()).toBe('Where should the library live?')
    expect(steps()).toEqual(['Where', 'Connect', 'Check', 'Sync', 'Done']) // Gist syncs
    await user.click(screen.getByRole('radio', { name: /Browser storage/ }))
    expect(steps()).toEqual(['Where', 'Connect', 'Check', 'Done']) // a browser store doesn't
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(heading()).toMatch(/^Connect/)
    expect(screen.queryByRole('button', { name: /Check/ })).toBeNull() // upcoming: not clickable
    await user.click(screen.getByRole('button', { name: /Where/ }))
    expect(heading()).toBe('Where should the library live?')
  })

  it('kind tiles are a radiogroup with arrow keys and capability badges', async () => {
    const user = userEvent.setup()
    render(<Wizard fresh onDone={() => {}} />)
    const tiles = screen.getAllByRole('radio')
    expect(tiles[0]).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: /URL, read-only/ })).toHaveTextContent('Read-only')
    expect(screen.getByRole('radio', { name: /Browser storage/ })).toHaveTextContent('This device only')
    tiles[0].focus()
    await user.keyboard('{ArrowRight}')
    expect(tiles[1]).toHaveFocus()
    expect(tiles[1]).toHaveAttribute('aria-checked', 'true')
    expect(document.querySelector('select')).toBeNull()
  })

  it('Connect shows errors linked to their fields before going on', async () => {
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh onDone={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByLabelText('Owner')).toHaveAccessibleDescription(/Enter the user or organization/)
    expect(heading()).toMatch(/^Connect/)
  })

  it('Check runs on entering; write ✗ offers Continue read-only, which turns autosave off', async () => {
    github(yaml(coll(link('l_aaaaaaa1'))), false)
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh={false} onDone={() => {}} />)
    await toCheck(user)
    expect(await screen.findByText('Token can read this repo but not write to it.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Failed: Write')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeOff()
    await user.click(screen.getByRole('button', { name: 'Continue read-only' }))
    expect(heading()).toBe('Sync')
    expect(screen.getByRole('switch', { name: 'Save changes automatically' })).toHaveAttribute('aria-checked', 'false')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Read-only')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open library' })).not.toBeOff()
  })

  it('both sides have data: choose merge (default), use, or replace with a confirm naming counts', async () => {
    github(yaml(coll(link('l_aaaaaaa1'), link('l_aaaaaaa2'), link('l_aaaaaaa3'))))
    act(() => useLibrary.getState().load(coll(link('l_bbbbbbb1'))))
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh={false} onDone={() => {}} />)
    await toCheck(user)
    await user.click(await nextButton(document.body))
    const group = screen.getByRole('radiogroup', { name: 'First sync' })
    expect(within(group).getByRole('radio', { name: /Merge both/ })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(group).getByRole('radio', { name: /Replace it with this library/ }))
    const sure = screen.getByRole('switch', { name: 'Yes, replace the 3 links there' })
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Confirm the replace/)
    await user.click(sure)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Replaces the 3 links there with this library (1 link).')).toBeInTheDocument()
  })

  it('a rejected token is explained without the token anywhere on the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: `Bad credentials for ${TOKEN}` }, 401)))
    const user = userEvent.setup()
    render(<Wizard kind="github-file" fresh onDone={() => {}} />)
    await toCheck(user)
    expect(await screen.findByText(/GitHub rejected this token/)).toBeInTheDocument()
    expect(document.body.innerHTML).not.toContain(TOKEN)
    expect(document.body.innerHTML).not.toContain('SUPERSECRET')
  })
})

describe('Connect: encryption passphrase note', () => {
  it('says the passphrase stays in memory, not "stored on this device"', async () => {
    const user = userEvent.setup()
    render(<Wizard kind="gist" fresh onDone={() => {}} />)
    await user.click(screen.getByRole('switch', { name: /Encrypt this source/ }))
    const enc = document.querySelector<HTMLElement>('.enc')!
    expect(within(enc).getAllByText(/Kept only in memory until you reload/)).toHaveLength(1)
    expect(enc.textContent).not.toMatch(/Stored only on this device/) // the token is; the passphrase isn't
  })
})

describe('encrypted files and URLs', () => {
  const PASS = 'right horse battery'
  const ids = () => useLibrary.getState().collection.groups.flatMap((g) => g.links.map((l) => l.id))
  /** In Check: the Encryption row asks for the passphrase; a wrong one is refused, the right one passes. */
  async function unlockInCheck(user: ReturnType<typeof userEvent.setup>) {
    expect(await screen.findByText('This file is encrypted.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeOff()
    // says what really happens to it: memory only, never "stored on this device"
    expect(screen.getByText(/Kept only in memory until you reload/)).toBeInTheDocument()
    expect(screen.queryByText(/Stored only on this device/)).toBeNull()
    await user.type(screen.getByLabelText('Passphrase', { selector: 'input' }), 'wrong one!')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByText('This passphrase doesn’t open the file.')).toBeInTheDocument()
    const field = screen.getByLabelText('Passphrase', { selector: 'input' })
    await user.clear(field)
    await user.type(field, PASS)
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByText('The passphrase opens this file.')).toBeInTheDocument()
    expect(screen.getByText('Found 1 link in 1 group')).toBeInTheDocument()
  }
  it('URL: passphrase in Check, then it opens unlocked', async () => {
    const sealed = await encrypt(yaml(coll(link('l_aaaaaaa1'))), PASS)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(sealed)))
    const user = userEvent.setup()
    render(<Wizard kind="url" fresh onDone={done} />)
    await user.type(screen.getByLabelText('URL'), 'https://x.test/linkr.yaml')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await unlockInCheck(user)
    await finished(user)
    await waitFor(() => expect(ids()).toEqual(['l_aaaaaaa1']))
    expect(useLibrary.getState().status).not.toBe('locked')
    expect(document.body.innerHTML).not.toContain(PASS)
    expect((await keys()).filter((k) => String(k).startsWith('pass:'))).toEqual([]) // not persisted
  })
  it('file: passphrase in Check, then its copy opens unlocked', async () => {
    const sealed = await encrypt(yaml(coll(link('l_aaaaaaa1'))), PASS)
    const user = userEvent.setup()
    const { container } = render(<Wizard kind="file" fresh onDone={done} />)
    await user.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File([sealed], 'mine.yaml'))
    await screen.findByText('Chosen: mine.yaml')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await unlockInCheck(user)
    await finished(user)
    await waitFor(() => expect(ids()).toEqual(['l_aaaaaaa1']))
    expect(useLibrary.getState().status).not.toBe('locked')
    expect(await listSources()).toMatchObject([{ name: 'mine.yaml', encrypted: true }])
    expect((await keys()).filter((k) => String(k).startsWith('pass:'))).toEqual([])
  })
})

describe('Sources dialog', () => {
  it('Add a source opens the wizard; Esc asks to discard only once something was typed', async () => {
    useSources.setState({ ready: true, sources: [], activeId: null, sample: false })
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<SourceDialog open onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Add a source' }))
    expect(screen.getByRole('dialog', { name: 'Add a source' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All sources' }))
    expect(screen.getByRole('dialog', { name: 'Sources' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add a source' }))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.type(screen.getByLabelText('GitHub token'), 'x')
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Discard' }))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('file without File System Access', () => {
  it('a new user can start a new file; no error before Next', async () => {
    const user = userEvent.setup()
    render(<Wizard kind="file" fresh onDone={done} />)
    expect(screen.queryByText('Choose a file, or create a new one.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Create new file…' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('Choose a file, or create a new one.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start an empty library' }))
    expect(screen.getByText('New library: linkr.yaml downloads now, and again each time you save. Your browser asks where if it’s set to.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await finished(user)
    await waitFor(async () => expect(await listSources()).toMatchObject([{ name: 'linkr.yaml', kind: 'file' }]))
    expect(useLibrary.getState().collection.groups.flatMap((g) => g.links)).toEqual([])
  })
})
