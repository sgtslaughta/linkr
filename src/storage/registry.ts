import { gistAdapter, githubFileAdapter } from './github'
import { gitlabFileAdapter, gitlabSnippetAdapter } from './gitlab'
import { fileAdapter, idbAdapter, urlAdapter } from './local'
import type { SourceConfig, StorageAdapter } from './types'

export function createAdapter(cfg: SourceConfig, token: string | null): StorageAdapter {
  const t = token ?? ''
  switch (cfg.kind) {
    case 'idb':
      return idbAdapter(cfg.id)
    case 'file':
      return fileAdapter(null) // ponytail: file handles aren't persisted yet; download fallback
    case 'url':
      return urlAdapter(cfg.url)
    case 'gist':
      return gistAdapter(cfg.gistId, t)
    case 'github-file':
      return githubFileAdapter(cfg, t)
    case 'gitlab-snippet':
      return gitlabSnippetAdapter(cfg.host, cfg.snippetId, t)
    case 'gitlab-file':
      return gitlabFileAdapter(cfg, t)
  }
}
