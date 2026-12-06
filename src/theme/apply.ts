import { TOKEN_KEYS, isSafeTokenValue, tokenVar } from './tokens'
import type { ResolvedTheme } from './types'

const CSS_KEY = 'linkr:theme-css'
const ATTRS_KEY = 'linkr:theme-attrs'
/** data-* attributes (camelCase dataset keys) written on <html>; also the replay allowlist. */
const ATTRS = ['theme', 'mode', 'header', 'shortname', 'grid', 'tags', 'icons', 'accentRule', 'sidebar', 'cardStyle', 'density'] as const
const ATTR_VALUE = /^[a-z0-9-]{1,40}$/
const VAR_NAME = /^--[a-z0-9-]{1,40}$/

/** ':root{--bg:#000000;…}', one declaration per token. Only safe values (normalize already enforced it). */
export function themeCss(t: ResolvedTheme): string {
  return `:root{${TOKEN_KEYS.filter((k) => isSafeTokenValue(t.tokens[k])).map((k) => `${tokenVar(k)}:${t.tokens[k]}`).join(';')}}`
}

function attrsOf(t: ResolvedTheme): Record<(typeof ATTRS)[number], string> {
  const { slots: s, layout: l } = t
  return {
    theme: t.id, mode: t.mode, header: s.header, shortname: s.shortname, grid: s.grid, tags: s.tags, icons: s.icons,
    accentRule: s.accentRule, sidebar: l.sidebar, cardStyle: l.cardStyle, density: l.density,
  }
}

/**
 * Tokens go on <html> through CSSOM setProperty (allowed under a strict style-src CSP, unlike an injected
 * <style>), so dialogs in the top layer inherit them too.
 */
function setVars(root: HTMLElement, vars: [string, string][]) {
  for (const [name, value] of vars) if (VAR_NAME.test(name) && isSafeTokenValue(value)) root.style.setProperty(name, value)
}

function setAttrs(root: HTMLElement, attrs: Record<string, unknown>) {
  for (const k of ATTRS) {
    const v = attrs[k]
    if (typeof v === 'string' && ATTR_VALUE.test(v)) root.dataset[k] = v
  }
  if (attrs.mode === 'light' || attrs.mode === 'dark') root.style.colorScheme = attrs.mode
}

export function applyTheme(t: ResolvedTheme, doc: Document = document): void {
  const root = doc.documentElement
  setVars(root, TOKEN_KEYS.map((k) => [tokenVar(k), t.tokens[k]]))
  const attrs = attrsOf(t)
  setAttrs(root, attrs)
  let meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = doc.createElement('meta')
    meta.name = 'theme-color'
    doc.head.append(meta)
  }
  meta.content = t.tokens.bg
  try {
    localStorage.setItem(CSS_KEY, themeCss(t))
    localStorage.setItem(ATTRS_KEY, JSON.stringify(attrs))
  } catch {
    // storage full or blocked: next load just starts from the CSS fallback
  }
}

/** Re-apply the last theme before first render (no flash). Cache is untrusted: re-validated. False if none. */
export function replayTheme(doc: Document = document): boolean {
  try {
    const css = localStorage.getItem(CSS_KEY)
    const attrs: unknown = JSON.parse(localStorage.getItem(ATTRS_KEY) ?? 'null')
    if (!css || typeof attrs !== 'object' || attrs === null) return false
    const body = /^:root\{(.*)\}$/s.exec(css)?.[1] ?? ''
    const root = doc.documentElement
    setVars(root, body.split(';').map((d) => {
      const i = d.indexOf(':')
      return [d.slice(0, i), d.slice(i + 1)]
    }))
    setAttrs(root, attrs as Record<string, unknown>)
    return true
  } catch {
    return false
  }
}
