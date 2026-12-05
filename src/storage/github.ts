import { StorageError, type StorageAdapter } from './types'

const API = 'https://api.github.com'
const FILE = 'linkr.yaml'

function toB64(text: string): string {
  let bin = ''
  new TextEncoder().encode(text).forEach((b) => (bin += String.fromCharCode(b)))
  return btoa(bin)
}

function fromB64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

async function gh(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    })
  } catch {
    throw new StorageError('network', 'Network error')
  }
  if (res.status === 401 || res.status === 403) throw new StorageError('auth', 'Access denied')
  if (res.status === 404) throw new StorageError('not-found', 'Not found')
  if (res.status === 409 || res.status === 422) throw new StorageError('conflict', 'Remote changed')
  if (!res.ok) throw new StorageError('network', `HTTP ${res.status}`)
  return res
}

interface GistJson {
  files?: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>
  history?: Array<{ version: string }>
}

async function readGist(id: string, token: string) {
  const g = (await (await gh(token, `/gists/${id}`)).json()) as GistJson
  const f = g.files?.[FILE]
  if (!f) throw new StorageError('not-found', `${FILE} missing in gist`)
  let text = f.content ?? ''
  if (f.truncated && f.raw_url) {
    try {
      const raw = await fetch(f.raw_url)
      if (!raw.ok) throw new StorageError('network', `HTTP ${raw.status}`)
      text = await raw.text()
    } catch (e) {
      throw e instanceof StorageError ? e : new StorageError('network', 'Network error')
    }
  }
  return { text, version: g.history?.[0]?.version ?? null }
}

export function gistAdapter(gistId: string, token: string): StorageAdapter {
  return {
    label: 'GitHub Gist',
    canWrite: true,
    load: () => readGist(gistId, token),
    async save(text, baseVersion) {
      const g = (await (await gh(token, `/gists/${gistId}`)).json()) as GistJson
      // ponytail: check-then-write race window; gists have no If-Match
      if ((g.history?.[0]?.version ?? null) !== baseVersion) {
        throw new StorageError('conflict', 'Gist changed')
      }
      const res = await gh(token, `/gists/${gistId}`, {
        method: 'PATCH',
        body: JSON.stringify({ files: { [FILE]: { content: text } } }),
      })
      const out = (await res.json()) as GistJson
      return { version: out.history?.[0]?.version ?? null }
    },
  }
}

export async function createGist(token: string, text: string): Promise<string> {
  const res = await gh(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'Linkr bookmarks',
      public: false,
      files: { [FILE]: { content: text } },
    }),
  })
  return ((await res.json()) as { id: string }).id
}

export function githubFileAdapter(
  cfg: { owner: string; repo: string; path: string; branch: string },
  token: string,
): StorageAdapter {
  const url = `/repos/${cfg.owner}/${cfg.repo}/contents/${cfg.path}`
  return {
    label: `${cfg.owner}/${cfg.repo}`,
    canWrite: true,
    async load() {
      const j = (await (
        await gh(token, `${url}?ref=${encodeURIComponent(cfg.branch)}`)
      ).json()) as { content: string; sha: string }
      return { text: fromB64(j.content), version: j.sha }
    },
    async save(text, baseVersion) {
      const res = await gh(token, url, {
        method: 'PUT',
        body: JSON.stringify({
          message: 'chore: update linkr.yaml',
          content: toB64(text),
          sha: baseVersion ?? undefined,
          branch: cfg.branch,
        }),
      })
      return { version: ((await res.json()) as { content: { sha: string } }).content.sha }
    },
  }
}
