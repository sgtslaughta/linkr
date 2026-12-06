import { useEffect, useRef } from 'react'
import { ArrowLeft, Bookmark, Copy } from 'lucide-react'
import { appUrl, bookmarkletSource } from '../capture/bookmarklet'
import { navigate } from '../app/route'
import { HelpBody } from '../help/HelpBody'
import { HELP_TOPICS } from '../help/topics'
import { GoLinksSetup } from './GoLinksSetup'
import { toast, Toaster } from './kit/toast'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const howTo = HELP_TOPICS.find((t) => t.id === 'bookmarklet')

/** "Save pages": the bookmarklet, to drag or copy. */
function SavePages() {
  const ref = useRef<HTMLAnchorElement>(null)
  // React 19 blocks `javascript:` URLs in the href prop, so set it on the element directly.
  useEffect(() => ref.current?.setAttribute('href', bookmarkletSource(appUrl())), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletSource(appUrl()))
      toast.success('Copied')
    } catch {
      toast.error('Couldn’t copy. Drag the button to your bookmarks bar instead.')
    }
  }
  return (
    <section className="setup-s" aria-labelledby="setup-save">
      <h2 id="setup-save">Save pages</h2>
      <p>Drag this button to your bookmarks bar. On any page, click it to save that page here.</p>
      <div className="form-acts">
        <a
          ref={ref}
          className="btn pri setup-bm"
          title="Drag to your bookmarks bar"
          aria-description="A bookmarklet: drag it to the bookmarks bar, do not click it here"
          // Clicked (or Enter) here it would run on Linkr itself: explain instead.
          onClick={(e) => {
            e.preventDefault()
            toast('Drag this to your bookmarks bar, or use Copy code')
          }}
        >
          <Bookmark {...I} />
          Save to Linkr
        </a>
        <button type="button" className="btn" onClick={copy} title="Copy the bookmarklet code" aria-description="Puts the code on the clipboard">
          <Copy {...I} />
          Copy code
        </button>
      </div>
      <p className="note">On mobile, create a bookmark and paste this code as its address.</p>
      {howTo && (
        <details className="setup-how">
          <summary title="Show the bookmarklet help topic">How the bookmarklet works</summary>
          <HelpBody source={howTo.body} />
        </details>
      )}
    </section>
  )
}

/** The `#/setup` page: capture tools (bookmarklet) and address-bar go-links. */
export function SetupPage() {
  return (
    <main className="setup">
      <div className="setup-h">
        <button type="button" className="btn" onClick={() => navigate('#/')} title="Return to your links" aria-description="Shows the library">
          <ArrowLeft {...I} />
          Back to library
        </button>
        <h1>Capture and go-links</h1>
      </div>
      <SavePages />
      <GoLinksSetup />
      <Toaster />
    </main>
  )
}
