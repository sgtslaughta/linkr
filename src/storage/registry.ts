import { gistAdapter, githubFileAdapter } from './github'
import { gitlabFileAdapter, gitlabSnippetAdapter } from './gitlab'
import { fileAdapter } from './file'
import { idbAdapter, urlAdapter } from './local'
import { s3Adapter } from './s3'
import type { SourceConfig, StorageAdapter } from './types'

export function createAdapter(cfg: SourceConfig, token: string | null): StorageAdapter {
  const t = token ?? ''
  switch (cfg.kind) {
    case 'idb':
      return idbAdapter(cfg.id)
    case 'file':
      return fileAdapter(cfg.id)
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
    case 's3':
      return s3Adapter(cfg, t)
  }
}
