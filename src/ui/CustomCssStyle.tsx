import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { useSources } from '../storage/connect'
import { allowCss, getCssAllowed } from '../storage/sources'
import { cssAllowed, cssHash, sanitizeCss, scopeCss } from '../theme/customCss'
import { useResolvedTheme } from '../theme/useTheme'
import { parseUrlParams } from '../urlParams'

/**
 * The library's custom CSS, applied as a constructable stylesheet in document.adoptedStyleSheets: a strict
 * style-src CSP (no 'unsafe-inline') blocks an injected <style>, but not CSSOM.
 */
let adopted: { sheet: CSSStyleSheet; text: string } | null = null

function adopt(text: string | null) {
  if (adopted?.text === text) return
  if (adopted) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== adopted?.sheet)
  adopted = null
  if (!text) return
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(text)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  adopted = { sheet, text }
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
  const kind = demo || sample ? null : (src?.kind ?? null)
  const { css, problems } = useMemo(() => {
    const r = sanitizeCss(raw)
    return { css: r.css.trim() ? scopeCss(r.css) : '', problems: r.problems }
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
  const on = !!css && (kind !== 'url' || (hash !== null && cssAllowed(kind, hash, allowed ?? [])))
  useLayoutEffect(() => adopt(on ? css : null), [on, css])
  useEffect(() => () => adopt(null), [])

  if (!css || on || !hash || !allowed || keptOff.has(hash)) return null
  const allow = async () => {
    await allowCss(hash)
    setAllowed(await getCssAllowed())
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
