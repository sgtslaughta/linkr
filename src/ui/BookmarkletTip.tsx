import { useEffect, useId, useRef, useState } from 'react'
import { Bookmark, Copy, X } from 'lucide-react'
import { appUrl, bookmarkletSource } from '../capture/bookmarklet'
import { navigate } from '../app/route'
import { markTipSeen, setTipsOff, tipSeen, useTips } from './bookmarkletTips'
import { focusAfterHide } from './tipFocus'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

/**
 * The draggable "Save to Linkr" bookmarklet. React 19 blocks `javascript:` in the href prop, so the href is set
 * on the element directly. Clicked here it would run on Linkr itself: it explains instead.
 */
export function BookmarkletLink({ className = 'btn pri setup-bm', hint = 'Drag this to your bookmarks bar' }: { className?: string; hint?: string }) {
  const ref = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    ref.current?.setAttribute('href', bookmarkletSource(appUrl()))
  }, [])
  return (
    <Tooltip label="Drag to your bookmarks bar">
      <a
        ref={ref}
        className={className}
        aria-description="A bookmarklet: drag it to the bookmarks bar, do not click it here"
        onClick={(e) => {
          e.preventDefault()
          toast(hint)
        }}
      >
        <Bookmark size={16} strokeWidth={1.5} aria-hidden />
        {/* ▣ marks it in the bookmarks bar (bookmarklets get no favicon); screen readers skip it */}
        <span aria-hidden>▣ </span>Save to Linkr
      </a>
    </Tooltip>
  )
}

/** The plain "Linkr" bookmark: an ordinary link to this app, so the browser shows the Linkr favicon for it. */
export function LinkrBookmarkLink({ className = 'btn setup-bm' }: { className?: string }) {
  return (
    <Tooltip label="Drag to your bookmarks bar">
      <a
        className={className}
        href={appUrl()}
        aria-description="A bookmark to Linkr: drag it to the bookmarks bar"
        onClick={(e) => {
          e.preventDefault()
          toast('Drag this to your bookmarks bar')
        }}
      >
        <Bookmark size={16} strokeWidth={1.5} aria-hidden />
        Linkr
      </a>
    </Tooltip>
  )
}

export const DRAG_BOTH = 'Drag both to your bookmarks bar. Linkr opens your library and shows the Linkr icon; Save to Linkr saves the page you’re on.'

/** Copy `text` to the clipboard, with a toast either way (the keyboard route to what is otherwise dragged). */
export async function copyText(text: string, failed: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copied')
  } catch {
    toast.error(failed)
  }
}

/** A phone or touch screen: nothing to drag to, so the prompt gives copy-and-paste steps. */
export const isTouch = () => !!window.matchMedia?.('(max-width: 767px), (pointer: coarse)').matches

const SEEN_AFTER_MS = 1500

/**
 * "Save pages faster": the bookmarklet prompt (Welcome, the Add form, empty states). Always complete; the x hides
 * it on this device (Setup brings it back). Never rendered inside the bookmarklet-opened form (that passes `stay`).
 */
export function BookmarkletPrompt() {
  const off = useTips((s) => s.off)
  const [seen] = useState(tipSeen) // shown in full before: one line with a toggle (P3-062)
  const [steps, setSteps] = useState(!seen)
  const bodyId = useId()
  const root = useRef<HTMLDivElement>(null)
  // seen once it has stayed on screen a moment: a dialog that mounts its content twice, or a form opened and closed, doesn't count
  // and only while at least half of it is in view (a tip below the fold, or scrolled out of a sheet, is not seen)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const start = () => (t ??= setTimeout(markTipSeen, SEEN_AFTER_MS))
    const stop = () => (clearTimeout(t), (t = undefined))
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      start()
      return stop
    }
    const io = new IntersectionObserver((es) => (es.at(-1)?.isIntersecting ? start() : stop()), { threshold: 0.5 })
    io.observe(el)
    return () => (io.disconnect(), stop())
  }, [])
  if (off) return null
  const phone = isTouch()
  const copyCode = (
    <Tooltip label="Copy the bookmarklet code">
      <button type="button" className="btn" onClick={() => void copyText(bookmarkletSource(appUrl()), 'Couldn’t copy. Try again, or open Capture and go-links.')}>
        <Copy size={16} strokeWidth={1.5} aria-hidden />
        Copy code
      </button>
    </Tooltip>
  )
  return (
    <div ref={root} className={phone ? 'bm-tip' : 'bm-tip bm-tip-drag'} role="note">
      <div className="bm-tip-h">
        <p>
          <strong>Save pages faster</strong>
          {steps ? <>: {phone ? 'add the Save to Linkr bookmarklet.' : 'drag the ▣ Save to Linkr bookmarklet to your bookmarks bar.'} It fills in the title, description and icon.</> : ' with the Save to Linkr bookmarklet.'}
        </p>
        <span className="bm-tip-b">
          {seen && (
            <Tooltip label={steps ? 'Hide the steps' : 'Show how to add the bookmarklet'}>
              <button type="button" className="btn bm-toggle" aria-expanded={steps} aria-controls={steps ? bodyId : undefined} onClick={() => setSteps(!steps)}>
                {steps ? 'Hide steps' : 'Show steps'}
              </button>
            </Tooltip>
          )}
          <Tooltip label="Hide this tip on this device">
            <button
              type="button"
              className="btn icon bm-x"
              aria-label="Hide this tip"
              onClick={(e) => {
                // focus moves first: the tip unmounts, and a removed focused control would drop it to <body>
                focusAfterHide(e.currentTarget.closest<HTMLElement>('.bm-tip')!)
                setTipsOff(true)
                toast('Turn tips back on in Capture and go-links', { label: 'Open Capture and go-links', run: () => navigate('#/setup') })
              }}
            >
              <X size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </Tooltip>
        </span>
      </div>
      {!steps ? null : phone ? (
        <div id={bodyId} className="bm-tip-body">
          <ol className="bm-steps">
            <li>Copy the code.</li>
            <li>Bookmark any page, then edit the bookmark.</li>
            <li>Paste the code as its address. Open that bookmark on a page to save it here.</li>
          </ol>
          <div className="bm-tip-r">{copyCode}</div>
        </div>
      ) : (
        <div id={bodyId} className="bm-tip-body">
          <div className="bm-tip-r">
            <span className="bm-drag">
              Drag to bookmarks bar: <BookmarkletLink className="bm-chip" /> <LinkrBookmarkLink className="bm-chip" />
            </span>
            {copyCode}
            <Tooltip label="Copy Linkr’s address, to paste as a bookmark’s address">
              <button type="button" className="btn" onClick={() => void copyText(appUrl(), 'Couldn’t copy. Try again, or open Capture and go-links.')}>
                <Copy size={16} strokeWidth={1.5} aria-hidden />
                Copy link
              </button>
            </Tooltip>
            <Tooltip label="More about the Save to Linkr bookmarklet">
              <a href="#/setup">Set up</a>
            </Tooltip>
          </div>
          <p className="bm-note">{DRAG_BOTH}</p>
        </div>
      )}
    </div>
  )
}
