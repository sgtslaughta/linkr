import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { isEncrypted } from '../crypto/crypto'
import { runWizard, startAt } from '../ui/sources/wizardTestkit'
import { expectNoA11yViolations } from './a11y'
import { bootApp, json, type Routes } from './harness'

const TOKEN = 'github_pat_test'
const API = 'https://api.github.com'
const ID = 'abc123def4567890'

/** One secret Gist on a fake GitHub: POST creates it, GET reads it, PATCH writes it (a new version each time). */
function gistServer() {
  const s = { content: '', version: 0, patches: [] as string[], denied: false }
  const deny = () => json({ message: 'Bad credentials' }, 401)
  const gist = () => json({ id: ID, owner: { login: 'me' }, files: { 'linkr.yaml': { content: s.content } }, history: [{ version: `v${s.version}` }] })
  const routes: Routes = {
    [`GET ${API}/user`]: () => (s.denied ? deny() : new Response(JSON.stringify({ login: 'me' }), { headers: { 'x-oauth-scopes': 'gist' } })),
    [`POST ${API}/gists`]: async (r) => {
      s.content = (await r.json()).files['linkr.yaml'].content
      s.version = 1
      return json({ id: ID, history: [{ version: 'v1' }] }, 201)
    },
    [`GET ${API}/gists/${ID}`]: () => (s.denied ? deny() : gist()),
    [`PATCH ${API}/gists/${ID}`]: async (r) => {
      if (s.denied) return deny()
      s.content = (await r.json()).files['linkr.yaml'].content
      s.patches.push(s.content)
      s.version++
      return gist()
    },
  }
  /** Someone else saved: new content, new version. */
  const remoteEdit = (fn: (yaml: string) => string) => {
    s.content = fn(s.content)
    s.version++
  }
  return { s, routes, remoteEdit }
}

const logs: string[] = []
beforeEach(() => {
  logs.length = 0
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(' ')))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** The token is never on screen, in a toast, in the DOM or in the console. */
function expectNoToken() {
  expect(document.body.textContent).not.toContain(TOKEN)
  expect(document.body.innerHTML).not.toContain(TOKEN)
  expect(logs.join('\n')).not.toContain(TOKEN)
}

const option = (name: string) => screen.findByRole('option', { name: new RegExp(name) })
const chip = () => screen.getByRole('button', { name: /^Sync:/ })

async function editTitle(user: UserEvent, from: string, to: string) {
  await user.click(await option(from))
  await user.click(screen.getByRole('button', { name: 'Edit link' }))
  const title = within(screen.getByRole('dialog', { name: 'Edit link' })).getByLabelText('Title')
  await user.clear(title)
  await user.type(title, `${to}{Enter}`)
}

async function addLink(user: UserEvent, url: string, title: string) {
  await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Add link' }))
  const lf = screen.getByRole('dialog', { name: 'Add link' })
  await user.type(within(lf).getByLabelText('URL'), url)
  await user.clear(within(lf).getByLabelText('Title')) // the URL filled in its domain
  await user.type(within(lf).getByLabelText('Title'), `${title}{Enter}`)
  await option(title)
}

/** Welcome → Remote → GitHub Gist → new secret Gist, then a Dev group with two links, saved. */
async function connected(server: ReturnType<typeof gistServer>) {
  const h = await bootApp({ routes: server.routes })
  const { user } = h
  const dlg = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await startAt(user, dlg, 'Remote', 'GitHub Gist')
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await runWizard(user, screen.getByRole('dialog', { name: 'Add a source' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add a source' })).toBeNull())
  expect(server.s.version).toBe(1)
  expectNoToken()

  await user.click(screen.getByRole('button', { name: 'Add group' }))
  await user.type(within(screen.getByRole('dialog', { name: 'Add group' })).getByLabelText('Name'), 'Dev{Enter}')
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Dev\b/ }))
  await addLink(user, 'https://github.com/', 'GitHub')
  await addLink(user, 'https://docs.rs/', 'Docs')
  await waitFor(() => expect(server.s.content).toContain('title: Docs'))
  await waitFor(() => expect(chip()).toHaveAccessibleName(/^Sync: Saved/))
  server.s.patches.length = 0
  return h
}

describe('sync with a GitHub Gist', { timeout: 60_000 }, () => {
  test('create → debounced PATCH with the edit; outside change merges; overlap asks, Keep all mine saves', async () => {
    const server = gistServer()
    const { user } = await connected(server)

    await editTitle(user, 'GitHub', 'GitHub home')
    expect(server.s.patches).toHaveLength(0) // debounced, not on every keystroke
    await waitFor(() => expect(server.s.patches).toHaveLength(1)) // ≈2 s later
    expect(server.s.patches[0]).toContain('title: GitHub home')

    // someone else renamed Docs; we rename GitHub: both kept, merged and written back
    server.remoteEdit((y) => y.replace('title: Docs', 'title: Docs remote'))
    await editTitle(user, 'GitHub home', 'GitHub start')
    await waitFor(() => expect(server.s.patches).toHaveLength(2))
    expect(server.s.patches[1]).toContain('title: GitHub start')
    expect(server.s.patches[1]).toContain('title: Docs remote')
    expect(await option('Docs remote')).toBeInTheDocument()

    // both sides renamed GitHub: the conflict dialog decides
    server.remoteEdit((y) => y.replace('title: GitHub start', 'title: GitHub theirs'))
    await editTitle(user, 'GitHub start', 'GitHub mine')
    const dlg = await screen.findByRole('dialog', { name: 'Resolve sync conflicts' }, { timeout: 5000 })
    await expectNoA11yViolations(dlg)
    await user.click(within(dlg).getByRole('button', { name: 'Keep all mine' }))
    await waitFor(() => expect(server.s.patches.at(-1)).toContain('title: GitHub mine'))
    await waitFor(() => expect(chip()).toHaveAccessibleName(/^Sync: Saved/))
    expectNoToken()
  })

  test('a rejected token says so, with troubleshooting help; encrypting seals the Gist; a reload asks for the passphrase', async () => {
    const server = gistServer()
    const { user, reboot } = await connected(server)

    server.s.denied = true
    await editTitle(user, 'GitHub', 'GitHub denied')
    await waitFor(() => expect(chip()).toHaveAccessibleName(/Token/))
    await user.click(chip())
    const sources = await screen.findByRole('dialog', { name: 'Sources' })
    expect(within(sources).getByText(/Token rejected/)).toBeInTheDocument()
    expect(within(sources).getByRole('button', { name: 'Help: Troubleshooting' })).toBeInTheDocument()
    await expectNoA11yViolations(sources)
    expectNoToken()

    server.s.denied = false
    await user.click(within(sources).getByRole('button', { name: /^More for / }))
    await user.click(screen.getByRole('menuitem', { name: 'Encrypt…' }))
    await user.type(within(sources).getByLabelText('Passphrase', { selector: 'input' }), 'correct horse battery')
    await user.type(within(sources).getByLabelText('Repeat passphrase', { selector: 'input' }), 'correct horse battery')
    await user.click(within(sources).getByRole('button', { name: 'Encrypt and save' }))
    await waitFor(() => expect(isEncrypted(server.s.content)).toBe(true), { timeout: 10000 })
    expect(server.s.content).not.toContain('GitHub')
    expectNoToken()

    await reboot()
    const unlock = await screen.findByRole('dialog', { name: 'Unlock your library' })
    await user.type(within(unlock).getByLabelText('Passphrase'), 'wrong horse battery{Enter}')
    expect(await within(unlock).findByText(/did not unlock/)).toBeInTheDocument()
    await expectNoA11yViolations(unlock)
    expectNoToken()
  })
})

