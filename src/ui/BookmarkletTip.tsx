import { useEffect, useRef } from 'react'
import { Bookmark, Copy, X } from 'lucide-react'
import { appUrl, bookmarkletSource } from '../capture/bookmarklet'
import { setTipsOff, useTips } from './bookmarkletTips'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

/**
 * The draggable "Save to Linkr" bookmarklet. React 19 blocks `javascript:` in the href prop, so the href is set
 * on the element directly. Clicked here it would run on Linkr itself: it explains instead.
 */
export function BookmarkletLink({ className = 'btn pri setup-bm', hint = 'Drag this to your bookmarks bar' }: { className?: string; hint?: string }) {
  const ref = useRef<HTMLAnchorElement>(null)
  useEffect(() => ref.current?.setAttribute('href', bookmarkletSource(appUrl())), [])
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

/**
 * "Save pages faster": the bookmarklet prompt (Welcome, the Add form, empty states). Always complete; the x hides
 * it on this device (Setup brings it back). Never rendered inside the bookmarklet-opened form (that passes `stay`).
 */
export function BookmarkletPrompt() {
  const off = useTips((s) => s.off)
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
    <div className={phone ? 'bm-tip' : 'bm-tip bm-tip-drag'} role="note">
      <div className="bm-tip-h">
        <p>
          <strong>Save pages faster:</strong> {phone ? 'add the Save to Linkr bookmark.' : 'drag ▣ Save to Linkr to your bookmarks bar.'} It fills in the title, description and icon.
        </p>
        <Tooltip label="Hide this tip on this device">
          <button type="button" className="btn icon bm-x" aria-label="Hide this tip" onClick={() => setTipsOff(true)}>
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </Tooltip>
      </div>
      {phone ? (
        <>
          <ol className="bm-steps">
            <li>Copy the code.</li>
            <li>Bookmark any page, then edit the bookmark.</li>
            <li>Paste the code as its address. Open that bookmark on a page to save it here.</li>
          </ol>
          <div className="bm-tip-r">{copyCode}</div>
        </>
      ) : (
        <>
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
        </>
      )}
    </div>
  )
}
