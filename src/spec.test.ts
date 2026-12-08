// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { HtmlTagDescriptor } from 'vite'
import { describe, expect, it } from 'vitest'
import { CSP, cspPlugin } from './app/csp'

const read = (p: string) => readFileSync(resolve(p), 'utf8')

/** CSP as directive → sources. */
const directives = (): Record<string, string[]> =>
  Object.fromEntries(
    CSP.split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([k, ...v]) => [k, v]),
  )

type Hook = (this: unknown, ...a: unknown[]) => unknown
const hook = (h: unknown): Hook => (typeof h === 'function' ? h : (h as { handler: Hook }).handler) as Hook

describe('spec §14: strict Content-Security-Policy', () => {
  it.each([
    ['default-src', ["'self'"]],
    ['script-src', ["'self'"]],
    // Custom CSS and CodeMirror use adoptedStyleSheets; React style props go through CSSOM: no 'unsafe-inline'.
    ['style-src', ["'self'"]],
    // Favicons and backgrounds also come from intranet http hosts (airgapped targets).
    ['img-src', ["'self'", 'data:', 'blob:', 'http:', 'https:']],
    ['connect-src', ["'self'", 'http:', 'https:']],
    ['font-src', ["'self'", 'data:']],
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'none'"]],
  ])('%s is %j', (name, sources) => {
    expect(directives()[name]).toEqual(sources)
  })

  it('allows no unsafe-inline or unsafe-eval', () => {
    expect(CSP).not.toMatch(/unsafe-/)
  })

  it('is injected as the first head tag of the built index.html only', () => {
    const p = cspPlugin()
    expect(p.apply).toBe('build')
    expect(read('vite.config.ts')).toMatch(/cspPlugin\(\)/)
    const tags = hook(p.transformIndexHtml).call(null, '', {}) as HtmlTagDescriptor[]
    expect(tags).toEqual([{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }])
  })

  it('index.html holds no inline script or style', () => {
    expect(read('index.html')).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>|<style|\sstyle="/)
  })

  it('makes style-mod (CodeMirror) adopt a stylesheet instead of injecting <style>', () => {
    const t = hook(cspPlugin().transform)
    const src = read('node_modules/style-mod/src/style-mod.js')
    const out = t.call({ error: (m: string) => { throw new Error(m) } }, src, '/x/node_modules/style-mod/src/style-mod.js') as { code: string }
    expect(out.code).toContain('if (root.adoptedStyleSheets && win.CSSStyleSheet)')
    expect(t.call({}, 'a', '/x/src/a.ts')).toBeNull()
  })
})

describe('spec §15: relative base so a subpath works', () => {
  it("vite.config.ts sets base: './'", () => {
    expect(read('vite.config.ts')).toMatch(/base:\s*'\.\/'/)
  })
})
