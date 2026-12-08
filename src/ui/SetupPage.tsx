import { useEffect, useRef } from 'react'
import { ArrowLeft, Copy } from 'lucide-react'
import { appUrl, bookmarkletSource } from '../capture/bookmarklet'
import { navigate } from '../app/route'
import { HelpBody } from '../help/HelpBody'
import { HELP_TOPICS } from '../help/topics'
import { BookmarkletLink, copyText, DRAG_BOTH, LinkrBookmarkLink } from './BookmarkletTip'
import { setTipsOff, useTips } from './bookmarkletTips'
import { GoLinksSetup } from './GoLinksSetup'
import { Toaster } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const howTo = HELP_TOPICS.find((t) => t.id === 'bookmarklet')
const PHONE = '(max-width: 767px), (pointer: coarse)'

/** "Save pages": the bookmarklet, to drag or copy. */
function SavePages() {
  const off = useTips((s) => s.off)
  const copy = () => copyText(bookmarkletSource(appUrl()), 'Couldn’t copy. Drag the button to your bookmarks bar instead.')
  const copyLink = () => copyText(appUrl(), 'Couldn’t copy. Drag the button to your bookmarks bar instead.')
  // phones can't drag to a bookmarks bar: lead with Copy code there (P1-112)
  const phone = !!window.matchMedia?.(PHONE).matches
  const copyBtn = (
    <Tooltip label="Copy the bookmarklet code">
      <button type="button" className={phone ? 'btn pri' : 'btn'} onClick={copy} aria-description="Puts the code on the clipboard">
        <Copy {...I} />
        Copy code
      </button>
    </Tooltip>
  )
  return (
    <section className="setup-s" aria-labelledby="setup-save">
      <h2 id="setup-save">Save pages</h2>
      {phone ? (
        <p>Copy the code, then create a bookmark and paste the code as its address. On any page, open that bookmark to save the page here.</p>
      ) : (
        <p>{DRAG_BOTH}</p>
      )}
      <div className="form-acts">
        {phone && copyBtn}
        <BookmarkletLink className={phone ? 'btn setup-bm' : undefined} hint="Drag this to your bookmarks bar, or use Copy code" />
        {!phone && copyBtn}
      </div>
      <div className="form-acts">
        <LinkrBookmarkLink />
        <Tooltip label="Copy Linkr’s address">
          <button type="button" className="btn" onClick={copyLink} aria-description="Puts Linkr’s address on the clipboard">
            <Copy {...I} />
            Copy link
          </button>
        </Tooltip>
      </div>
      {!phone && <p className="note">On mobile, create a bookmark and paste this code as its address.</p>}
      {off && (
        <div className="form-acts">
          <Tooltip label="Bring back the tip in Welcome, the Add form and empty states">
            <button type="button" className="btn" onClick={() => setTipsOff(false)}>
              Show bookmarklet tips again
            </button>
          </Tooltip>
        </div>
      )}
      {howTo && (
        <details className="setup-how">
          <Tooltip label="Show the bookmarklet help topic">
            <summary>How the bookmarklet works</summary>
          </Tooltip>
          <HelpBody source={howTo.body} />
        </details>
      )}
    </section>
  )
}

/** The `#/setup` page: capture tools (bookmarklet) and address-bar go-links. */
export function SetupPage() {
  const h1 = useRef<HTMLHeadingElement>(null)
  // arriving from "Set up": focus the page, not <body>. Welcome closes as this opens and hands focus back to its
  // opener, so wait for open dialogs to go first (a few frames at most)
  useEffect(() => {
    let raf = 0
    let n = 0
    const go = () => {
      if (document.querySelector('dialog[open]') && n++ < 60) raf = requestAnimationFrame(go)
      else h1.current?.focus()
    }
    go()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <main className="setup">
      <div className="setup-h">
        <Tooltip label="Return to your links">
          <button type="button" className="btn" onClick={() => navigate('#/')} aria-description="Shows the library">
            <ArrowLeft {...I} />
            Back to library
          </button>
        </Tooltip>
        <h1 ref={h1} tabIndex={-1}>Capture and go-links</h1>
      </div>
      <SavePages />
      <GoLinksSetup />
      <Toaster />
    </main>
  )
}
