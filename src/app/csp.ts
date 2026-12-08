import type { Plugin } from 'vite'

/**
 * The Content-Security-Policy of the built app (spec §14). No 'unsafe-inline': custom CSS and CodeMirror use
 * constructable stylesheets, React style props go through CSSOM. http: in img-src/connect-src serves intranet
 * hosts on airgapped networks (favicons, backgrounds, page-title lookups); storage code still demands https.
 * frame-ancestors is ignored in a meta tag: hosts should send it as a header (see README).
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob: http: https:",
  "connect-src 'self' http: https:",
  // Vite inlines small @fontsource subsets as data: URLs.
  "font-src 'self' data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

/**
 * Build only: the dev server needs inline scripts and <style> tags for HMR. Also makes style-mod (CodeMirror)
 * adopt a constructable stylesheet on the document; it otherwise injects a <style> element, which the CSP blocks.
 * Adopted sheets cascade after the app's <link> stylesheets, so at equal specificity CodeMirror's theme beats app
 * CSS: style `.cm-*` through EditorView.theme (yamlEditorSetup.ts), not a plain stylesheet. Browsers without
 * document.adoptedStyleSheets (Safari < 16.4, Firefox < 101, Chrome < 73) fall back to <style>: editor unstyled.
 */
export const cspPlugin = (): Plugin => ({
  name: 'linkr-csp',
  apply: 'build',
  transform(code, id) {
    if (!/[\\/]style-mod[\\/]/.test(id)) return null
    const out = code.replace('!root.head && root.adoptedStyleSheets', 'root.adoptedStyleSheets')
    if (out === code) this.error('linkr-csp: style-mod changed; re-check how it mounts styles')
    return { code: out, map: null }
  },
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
})
