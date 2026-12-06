import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { useSources } from '../storage/connect'
import { allowCss, getCssAllowed } from '../storage/sources'
import { cssAllowed, cssHash, sanitizeCss, scopeCss } from '../theme/customCss'
import { useResolvedTheme } from '../theme/useTheme'
import { parseUrlParams } from '../urlParams'
import { toast } from './kit/toast'

/**
 * The library's custom CSS, applied as a constructable stylesheet in document.adoptedStyleSheets: a strict
 * style-src CSP (no 'unsafe-inline') blocks an injected <style>, but not CSSOM.
 */
let adopted: { sheet: CSSStyleSheet; text: string } | null = null

function adopt(next: { sheet: CSSStyleSheet; text: string } | null) {
  if (adopted?.sheet === next?.sheet) return
  try {
    if (adopted) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== adopted?.sheet)
    adopted = null
    if (!next) return
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, next.sheet]
    adopted = next
  } catch {
    // never take the app down over custom CSS
  }
}

const supported = () =>
  typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype && 'adoptedStyleSheets' in Document.prototype

/**
 * Defense in depth: the browser's own parse of the scoped CSS may hold only @scope and @keyframes rules at
 * the top level; anything else means the CSS got out of its scope (null). Throws without CSSStyleSheet.
 */
export function containedSheet(text: string): CSSStyleSheet | null {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(text)
  const scope = typeof CSSScopeRule === 'undefined' ? null : CSSScopeRule
  const ok = [...sheet.cssRules].every((r) => (scope && r instanceof scope) || r instanceof CSSKeyframesRule)
  return ok ? sheet : null
}

function prepare(css: string): { sheet: CSSStyleSheet | null; problem: string | null } {
  if (!css) return { sheet: null, problem: null }
  const old = { sheet: null, problem: 'Custom CSS needs a newer browser' }
  if (!supported()) return old
  try {
    const sheet = containedSheet(css)
    return { sheet, problem: sheet ? null : 'Custom CSS could not be contained' }
  } catch {
    return old
  }
}

/** The custom CSS in effect (scoped), or null. */
export const currentCustomCss = (): string | null => adopted?.text ?? null

const useProblems = create<{ problems: string[] }>(() => ({ problems: [] }))
/** What sanitizing removed from the library's custom CSS (shown by the theme panel). */
export const useCustomCssProblems = (): string[] => useProblems((s) => s.problems)

/** "Keep off" lasts for this session only: a refusal is never stored. */
const keptOff = new Set<string>()

/** Applies the custom CSS; for a third-party source not yet allowed here, renders the consent banner. */
export function CustomCssStyle() {
  const raw = useResolvedTheme().customCss
  const src = useSources((s) => s.sources.find((x) => x.id === s.activeId) ?? null)
  const sample = useSources((s) => s.sample)
  const [demo] = useState(() => parseUrlParams(window.location.search).demo)
  // With an active source its kind decides, also under ?demo=1.
  const kind = sample || (demo && !src) ? null : (src?.kind ?? null)
  const { css, sheet, problems } = useMemo(() => {
    const r = sanitizeCss(raw)
    const scoped = r.css.trim() ? scopeCss(r.css) : ''
    const p = prepare(scoped)
    return { css: scoped, sheet: p.sheet, problems: p.problem ? [...r.problems, p.problem] : r.problems }
  }, [raw])
  const [hashed, setHashed] = useState<{ css: string; hash: string } | null>(null)
  const [allowed, setAllowed] = useState<string[] | null>(null)
  const [, rerender] = useState(0)

  useEffect(() => {
    let live = true
    void cssHash(css).then((hash) => live && setHashed({ css, hash }))
    return () => void (live = false)
  }, [css])
  useEffect(() => {
    let live = true
    void getCssAllowed().then((l) => live && setAllowed(l))
    return () => void (live = false)
  }, [])
  useEffect(() => useProblems.setState({ problems }), [problems])

  const hash = hashed?.css === css ? hashed.hash : null
  const on = !!sheet && cssAllowed(kind, hash ?? '', hash ? (allowed ?? []) : [])
  useLayoutEffect(() => adopt(on && sheet ? { sheet, text: css } : null), [on, sheet, css])
  useEffect(() => () => adopt(null), [])

  if (!sheet || on || !hash || !allowed || keptOff.has(hash)) return null
  const allow = async () => {
    try {
      await allowCss(hash)
      setAllowed(await getCssAllowed())
    } catch {
      toast('Could not save that choice on this device. Try again.')
    }
  }
  return (
    <div className="banner" role="region" aria-label="Custom CSS">
      <span>This collection includes custom CSS from {src?.name}. Allow it on this device?</span>
      <button type="button" className="btn pri" onClick={() => void allow()} title="Apply this collection's styles on this device">
        Allow
      </button>
      <button type="button" className="btn" onClick={() => (keptOff.add(hash), rerender((n) => n + 1))} title="Don't apply them; ask again next visit">
        Keep off
      </button>
    </div>
  )
}
