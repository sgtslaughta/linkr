import { useEffect, useRef } from 'react'
import { Bookmark } from 'lucide-react'
import { appUrl, bookmarkletSource } from '../capture/bookmarklet'
import { setTipsOff } from './bookmarkletTips'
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
        Save to Linkr
      </a>
    </Tooltip>
  )
}

/** Welcome's "Save from any page": the button and the three steps. */
export function BookmarkletSteps() {
  return (
    <div className="bm-steps">
      <BookmarkletLink className="btn pri bm-big" />
      <ol>
        <li>Drag the button to your bookmarks bar.</li>
        <li>Open any page you want to keep.</li>
        <li>Click Save to Linkr there. Title and description come along.</li>
      </ol>
    </div>
  )
}

/** Compact reminder in the Add dialog, until the bookmarklet is used or the tips are switched off. */
export function BookmarkletReminder() {
  return (
    <div className="bm-tip" role="note">
      <p>Tip: save pages in one click and fill title and description from any page.</p>
      <div className="bm-tip-r">
        <span className="bm-drag">
          Drag to bookmarks bar: <BookmarkletLink className="bm-chip" />
        </span>
        <Tooltip label="More about the Save to Linkr bookmarklet">
          <a href="#/setup">Set up</a>
        </Tooltip>
        <Tooltip label="Hide bookmarklet tips on this device">
          <button type="button" className="bm-off" onClick={() => setTipsOff(true)}>
            Don’t show again
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
