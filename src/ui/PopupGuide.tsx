import { useCallback, useEffect, useRef, useState } from 'react'
import { openTabs } from './openTabs'

export const POPUP_GUIDE_KEY = 'linkr:popup-guide-shown'

const BROWSERS: [string, string][] = [
  ['Chrome / Edge', 'Click the pop-up blocked icon in the address bar, choose "Always allow", then Done.'],
  ['Firefox', 'Click Options in the "prevented this site from opening a pop-up" bar, then Allow pop-ups.'],
  ['Safari', 'Settings > Websites > Pop-up Windows, set this site to Allow.'],
]

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** Modal explaining how to allow pop-ups. Esc or Close dismisses; focus returns to the opener. */
export function PopupGuide({ onClose }: { onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let back = document.activeElement as HTMLElement | null
    // Safari/Firefox on mac don't focus clicked buttons: fall back to the Open-all button.
    if (!back || back === document.body) back = document.querySelector<HTMLElement>('.mh .btn.pri') ?? document.querySelector<HTMLElement>('main')
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    return () => back?.focus()
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Tab') {
      const els = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
      const first = els[0]
      const last = els[els.length - 1]
      const wrap = e.shiftKey ? document.activeElement === first : document.activeElement === last
      if (wrap) {
        e.preventDefault()
        ;(e.shiftKey ? last : first)?.focus()
      }
    }
  }

  return (
    <div className="dlg-scrim" onKeyDown={onKeyDown}>
      <div ref={ref} className="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <h2 id="dlg-title">Pop-ups blocked</h2>
        <p>Your browser blocked some tabs. Allow pop-ups for this site, then try again.</p>
        <dl>
          {BROWSERS.map(([name, tip]) => (
            <div key={name}>
              <dt className="cap">{name}</dt>
              <dd>{tip}</dd>
            </div>
          ))}
        </dl>
        <button className="btn pri" onClick={onClose} title="Close this message (Esc)">
          Close
        </button>
      </div>
    </div>
  )
}

/** Returns openAll plus the guide element (null unless a first block just happened). */
export function useOpenTabs(urls: string[], confirmAbove: number) {
  const [show, setShow] = useState(false)
  const openAll = useCallback(() => {
    const r = openTabs(urls, confirmAbove, (n) => window.confirm(`Open ${n} tabs?`))
    if (r === 'blocked' && !localStorage.getItem(POPUP_GUIDE_KEY)) {
      localStorage.setItem(POPUP_GUIDE_KEY, '1')
      setShow(true)
    }
  }, [urls, confirmAbove])
  return [openAll, show ? <PopupGuide onClose={() => setShow(false)} /> : null] as const
}
