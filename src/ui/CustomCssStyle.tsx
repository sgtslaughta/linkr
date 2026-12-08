import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { useSources } from '../storage/connect'
import { allowCss, getCssAllowed } from '../storage/sources'
import { cssAllowed, cssHash, sanitizeCss, scopeCss } from '../theme/customCss'
import { useResolvedTheme } from '../theme/useTheme'
import { parseUrlParams } from '../urlParams'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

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

/** Hashes this device allowed (null until idb answers); shared so the panel's Apply takes effect at once. */
const useAllowed = create<{ list: string[] | null }>(() => ({ list: null }))

/** The scoped form of raw custom CSS, as CustomCssStyle hashes it ('' when nothing survives sanitizing). */
const scopedOf = (raw: string): { css: string; problems: string[] } => {
  const r = sanitizeCss(raw)
  return { css: r.css.trim() ? scopeCss(r.css) : '', problems: r.problems }
}

/** The user wrote this CSS on this device: allow its exact hash here, so no consent banner follows. */
export async function allowOwnCss(raw: string): Promise<void> {
  const { css } = scopedOf(raw)
  if (!css) return
  await allowCss(await cssHash(css))
  useAllowed.setState({ list: await getCssAllowed() })
}

/** Allow the collection's CSS (by its scoped hash) on this device: the banner's and the panel's explicit consent. */
export async function allowCollectionCss(hash: string): Promise<void> {
  await allowCss(hash)
  useAllowed.setState({ list: await getCssAllowed() })
}

/**
 * The collection CSS's consent here: `waiting` while a remote source's CSS is not allowed on this device
 * (also while its hash is being computed, `hash` null; `empty` when nothing survives sanitizing, so there is
 * nothing to allow). The panel must not show or reuse waiting CSS.
 */
const useGate = create<{ waiting: boolean; hash: string | null; empty: boolean }>(() => ({ waiting: false, hash: null, empty: false }))
export const useCssGate = () => useGate()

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
    const r = scopedOf(raw)
    const scoped = r.css
    const p = prepare(scoped)
    return { css: scoped, sheet: p.sheet, problems: p.problem ? [...r.problems, p.problem] : r.problems }
  }, [raw])
  const [hashed, setHashed] = useState<{ css: string; hash: string } | null>(null)
  const allowed = useAllowed((s) => s.list)
  const [, rerender] = useState(0)

  useEffect(() => {
    let live = true
    void cssHash(css).then((hash) => live && setHashed({ css, hash }))
    return () => void (live = false)
  }, [css])
  useEffect(() => {
    let live = true
    void getCssAllowed().then((l) => live && useAllowed.setState({ list: l }))
    return () => void (live = false)
  }, [])
  useEffect(() => {
    useProblems.setState({ problems })
  }, [problems])

  const hash = hashed?.css === css ? hashed.hash : null
  const ok = cssAllowed(kind, hash ?? '', hash ? (allowed ?? []) : [])
  const on = !!sheet && ok
  // Gated on the raw text: CSS that sanitizes to nothing (unbalanced, too long) is still someone else's text.
  const waiting = !!raw.trim() && !ok
  const empty = !css
  useEffect(() => {
    useGate.setState({ waiting, hash, empty })
  }, [waiting, hash, empty])
  useLayoutEffect(() => adopt(on && sheet ? { sheet, text: css } : null), [on, sheet, css])
  useEffect(() => () => adopt(null), [])

  if (!sheet || on || !hash || !allowed || keptOff.has(hash)) return null
  const allow = async () => {
    try {
      await allowCollectionCss(hash)
    } catch {
      toast.error('Could not save that choice on this device. Try again.')
    }
  }
  return (
    <div className="banner" role="region" aria-label="Custom CSS">
      <span>This library includes custom CSS from {src?.name}. It stays off until you allow it on this device.</span>
      {/* the pair wraps as one unit, never split across lines (P3-011) */}
      <span className="banner-acts">
        <Tooltip label="Apply its styles here; see them first in Appearance">
          <button type="button" className="btn pri" onClick={() => void allow()}>
            Allow on this device
          </button>
        </Tooltip>
        <Tooltip label="Don't apply them; ask again next visit">
          <button type="button" className="btn" onClick={() => (keptOff.add(hash), rerender((n) => n + 1))}>
            Keep off
          </button>
        </Tooltip>
      </span>
    </div>
  )
}
