/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { PWA_OPTIONS } from './src/pwa-options.ts'
import { opensearchXml } from './src/app/opensearch.ts'
import { cspPlugin } from './src/app/csp.ts'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '')

/** Emits `opensearch.xml` so browsers can add Linkr as a go-link search engine. Self-hosters set LINKR_SITE_URL. */
const opensearch = (): Plugin => ({
  name: 'linkr-opensearch',
  generateBundle() {
    const site = process.env.LINKR_SITE_URL || 'https://sgtslaughta.github.io/linkr/'
    this.emitFile({ type: 'asset', fileName: 'opensearch.xml', source: opensearchXml(site) })
  },
  // Dev: point at the dev server itself, so go-links can be tried locally.
  configureServer(server) {
    server.middlewares.use('/opensearch.xml', (_req, res) => {
      res.setHeader('Content-Type', 'application/opensearchdescription+xml')
      res.end(opensearchXml(`http://localhost:${server.config.server.port ?? 5173}/`))
    })
  },
})

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), opensearch(), cspPlugin(), VitePWA(PWA_OPTIONS)],
  // Screenshot, agent and build output churn would exhaust inotify watchers (ENOSPC) and serve stale modules.
  // Anchored to this project's root: a dev server run from .claude/worktrees/* must still watch its own src.
  server: { watch: { ignored: ['.impeccable', '.claude', '.superpowers', 'dist'].map((d) => `${ROOT}/${d}/**`) } },
  test: { include: ['src/**/*.test.{ts,tsx}'], globals: true, testTimeout: 15000, environment: 'jsdom', setupFiles: ['src/test-setup.ts'] },
})
