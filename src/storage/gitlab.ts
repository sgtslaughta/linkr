import { StorageError, type StorageAdapter } from './types'

const FILE = 'linkr.yaml'

const fromB64 = (s: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

function api(host: string, token: string) {
  const base = `${host.replace(/\/$/, '')}/api/v4`
  return async (path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> => {
    const headers: Record<string, string> = { 'PRIVATE-TOKEN': token }
    if (init.body !== undefined) headers['Content-Type'] = 'application/json'
    let res: Response
    try {
      res = await fetch(`${base}${path}`, {
        method: init.method ?? 'GET',
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
    } catch {
      throw new StorageError('network', 'Network error')
    }
    if (res.ok) return res
    if (res.status === 401 || res.status === 403) throw new StorageError('auth', 'Access denied')
    if (res.status === 404) throw new StorageError('not-found', 'Not found')
    if (res.status === 409 || res.status === 412) throw new StorageError('conflict', 'Remote changed')
    if (res.status === 400 && /changed/i.test(await res.text().catch(() => ''))) {
      throw new StorageError('conflict', 'Remote changed')
    }
    throw new StorageError('network', `HTTP ${res.status}`)
  }
}

export async function createSnippet(host: string, token: string, text: string): Promise<string> {
  const res = await api(host, token)('/snippets', {
    method: 'POST',
    body: {
      title: FILE,
      visibility: 'private',
      files: [{ file_path: FILE, content: text }],
    },
  })
  return String((await res.json()).id)
}

export function gitlabSnippetAdapter(host: string, snippetId: string, token: string): StorageAdapter {
  const call = api(host, token)
  const root = `/snippets/${encodeURIComponent(snippetId)}`
  return {
    label: `GitLab snippet ${snippetId}`,
    canWrite: true,
    async load() {
      const meta = await (await call(root)).json()
      const text = await (await call(`${root}/files/main/${FILE}/raw`)).text()
      return { text, version: meta.updated_at }
    },
    async save(text, baseVersion) {
      // ponytail: check-then-PUT has a small race window; GitLab snippets have no atomic precondition
      const meta = await (await call(root)).json()
      if (meta.updated_at !== baseVersion) throw new StorageError('conflict', 'Remote changed')
      const res = await call(root, {
        method: 'PUT',
        body: { files: [{ action: 'update', file_path: FILE, content: text }] },
      })
      return { version: (await res.json()).updated_at }
    },
  }
}

export function gitlabFileAdapter(
  cfg: { host: string; projectId: string; path: string; branch: string },
  token: string,
): StorageAdapter {
  const call = api(cfg.host, token)
  const url = `/projects/${encodeURIComponent(cfg.projectId)}/repository/files/${encodeURIComponent(cfg.path)}`
  const get = async () => (await call(`${url}?ref=${encodeURIComponent(cfg.branch)}`)).json()
  return {
    label: `GitLab ${cfg.path}`,
    canWrite: true,
    async load() {
      const f = await get()
      return { text: fromB64(f.content), version: f.last_commit_id }
    },
    async save(text, baseVersion) {
      await call(url, {
        method: 'PUT',
        body: {
          branch: cfg.branch,
          content: text,
          commit_message: 'chore: update linkr.yaml',
          last_commit_id: baseVersion,
        },
      })
      return { version: (await get()).last_commit_id }
    },
  }
}
