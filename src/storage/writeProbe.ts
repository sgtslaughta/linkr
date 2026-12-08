import type { FileHandle } from './file'
import { gistOwner, repoAccess, tokenInfo } from './github'
import { ACCESS_NAME, gitlabUserId, projectAccessLevel, snippetAuthorId } from './gitlab'
import type { S3Adapter } from './s3'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

/** A check row's outcome, before the runner scrubs it. */
export interface Outcome {
  status: 'pass' | 'fail' | 'na'
  text: string
  hint?: string
  action?: 'grant' | 'passphrase'
}

export const TOKEN_HOWTO: Partial<Record<SourceConfig['kind'], string>> = {
  gist: 'On GitHub: Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token, Account permissions → Gists: Read and write. A classic token with the gist scope also works.',
  'github-file': 'On GitHub: Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token, pick this repo, Contents: Read and write.',
  'gitlab-snippet': 'On GitLab: Preferences → Access tokens → Add new token, tick the api scope.',
  'gitlab-file': 'On GitLab: Preferences → Access tokens → Add new token with the api scope, on an account with Developer access to the project.',
}

const pass = (text: string, hint?: string): Outcome => ({ status: 'pass', text, hint })
const fail = (text: string, hint?: string, action?: 'grant'): Outcome => ({ status: 'fail', text, hint, action })
const na = (text: string, hint?: string): Outcome => ({ status: 'na', text, hint })

const code = (e: unknown) => (e instanceof StorageError ? e.code : '')

/** Map a probe error to a failed row; never echoes the error text of a remote (it could carry anything). */
function probeFailed(e: unknown, cfg: SourceConfig): Outcome {
  if (code(e) === 'auth') return fail('This token can’t write here.', TOKEN_HOWTO[cfg.kind])
  if (code(e) === 'not-found') return fail('Not found, or this token can’t see it.', 'Check the names, and that the token has access.')
  if (code(e) === 'network') return na('Couldn’t check write access right now.', 'Check again in a moment. Linkr also finds out on the first save.')
  return na('Couldn’t check write access.', 'Linkr finds out on the first save.')
}

export interface ProbeInput {
  cfg: SourceConfig
  token: string
  adapter: StorageAdapter
  /** What the read returned; null → nothing there yet. */
  remote: Loaded | null
  handle?: FileHandle
}

/** Prove write access without changing the user's data. */
export async function probeWrite({ cfg, token, adapter, remote, handle }: ProbeInput): Promise<Outcome> {
  // added read-only: nothing writes it, not even a probe
  if (cfg.readOnly) return na('Read-only (not checked)', 'This source was added read-only.')
  try {
    switch (cfg.kind) {
      case 'idb':
        return pass('This browser can save here.')
      case 'url':
        return na('Read-only source', 'URL sources are opened read-only, as expected.')
      case 'file': {
        if (!handle) return pass('Saves as a copy in this browser.', 'The original file is not changed.')
        const state = handle.queryPermission ? await handle.queryPermission({ mode: 'readwrite' }) : 'granted'
        if (state === 'granted') return pass(`Linkr may save to ${handle.name}.`)
        if (state === 'denied') return fail(`The browser blocked saving to ${handle.name}.`, 'Allow it in the site settings, or choose the file again.')
        return fail(`Linkr needs your OK to save to ${handle.name}.`, 'Choose Allow saving, then allow it in the browser prompt.', 'grant')
      }
      case 'gist': {
        const me = await tokenInfo(token)
        if (me.scopes && !me.scopes.includes('gist')) return fail('This classic token lacks the gist scope.', TOKEN_HOWTO.gist)
        if (cfg.gistId) {
          const owner = await gistOwner(cfg.gistId, token)
          if (owner && me.login && owner !== me.login) return fail('This Gist belongs to another account: you can read it, not save to it.', 'Use a Gist of your own, or create a new one.')
        }
        // a fine-grained token doesn't list its permissions: the first save tells
        if (!me.scopes) return na('A fine-grained token can’t be checked ahead: Linkr finds out on the first save.', 'It needs Account permissions → Gists: Read and write.')
        return pass(cfg.gistId ? 'Token has the gist scope and owns this Gist.' : 'Token has the gist scope: Linkr will create a secret Gist on finish.')
      }
      case 'github-file': {
        const r = await repoAccess(cfg.owner, cfg.repo, token)
        // a classic token says what it may do: push permission is the user's role, not the token's
        const scoped = !r.scopes || r.scopes.includes('repo') || (!r.private && r.scopes.includes('public_repo'))
        if (!scoped) return fail('This token lacks the repo scope: it can’t write here.', TOKEN_HOWTO['github-file'])
        return r.push ? pass(`Token can write to ${cfg.owner}/${cfg.repo}.`) : fail('Token can read this repo but not write to it.', TOKEN_HOWTO['github-file'])
      }
      case 'gitlab-file': {
        const lvl = await projectAccessLevel(cfg.host, cfg.projectId, token)
        const name = `${ACCESS_NAME[lvl] ?? 'Level'} (${lvl})`
        return lvl >= 30 ? pass(`Your access level is ${name}.`) : fail(`Your access level is ${name}; saving needs Developer (30) or higher.`, 'Ask a project maintainer for Developer access.')
      }
      case 'gitlab-snippet': {
        const me = await gitlabUserId(cfg.host, token)
        if (!cfg.snippetId) return pass('Linkr will create a private snippet on finish.')
        return (await snippetAuthorId(cfg.host, cfg.snippetId, token)) === me
          ? pass('You own this snippet.')
          : fail('This snippet belongs to someone else: you can read it, not save to it.', 'Use a snippet of your own, or leave the ID blank to create one.')
      }
      case 's3': {
        if (!remote) return na('Will create on finish.', 'The object is created only if it still doesn’t exist then.')
        // never writes on a store that honours conditions; one that doesn't rewrote the same bytes (never retried)
        if (remote.version === null) return na('Couldn’t check write access without a version.', 'Linkr finds out on the first save.')
        const how = await (adapter as S3Adapter).checkWrite(remote.text, remote.version)
        if (how === 'unsure') return na('Couldn’t confirm write access.', 'Linkr finds out on the first save.')
        return how === 'allowed'
          ? pass('Write allowed. Checked without writing anything.')
          : na('Couldn’t confirm: this store ignores conditional writes.', 'Linkr finds out on the first save. Concurrent edits from other devices aren’t protected here.')
      }
    }
  } catch (e) {
    if (cfg.kind === 's3' && code(e) === 'auth') return fail('These keys can read the object but not write it.', 'Allow s3:PutObject on this key in the policy.')
    if (cfg.kind === 's3' && code(e) === 'conflict') return na('The object changed elsewhere since Linkr read it: nothing was written.', 'Reload it first: choose Check again.')
    return probeFailed(e, cfg)
  }
}
