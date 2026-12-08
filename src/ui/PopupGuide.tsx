import { useCallback, useEffect, useRef, useState } from 'react'
import { isSafeUrl } from '../model/url'
import { ALWAYS_ASK_ABOVE, mustAsk, openTabs, setAskBeforeOpen, type OpenCount } from './openTabs'
import { Dialog } from './kit/Dialog'
import { Tooltip } from './tooltip/Tooltip'
import { plural } from '../text/plural'
import { formatCount } from '../text/count'

const BROWSERS: [string, string][] = [
  ['Chrome / Edge', 'Click the pop-up blocked icon at the right of the address bar, choose “Always allow”, then the browser’s Done.'],
  ['Firefox', 'In the “prevented this site from opening pop-ups” bar, click Options, then Allow pop-ups.'],
  ['Safari', 'Open Settings › Websites › Pop-up Windows and set this site to Allow.'],
  ['Phone or tablet', 'Allow pop-ups for this site in the browser’s site settings, or open the links one at a time.'],
]

// Safari/Firefox on mac don't focus clicked buttons: fall back to the Open-all button.
const openAllButton = () => document.querySelector<HTMLElement>('.mh .btn.pri') ?? document.querySelector<HTMLElement>('main')
const tabs = (n: number) => plural(n, 'tab')

/** Modal explaining how to allow pop-ups. Esc or Done dismisses; focus returns to the opener. */
export function PopupGuide({ opened, blocked, onClose, onRetry }: OpenCount & { onClose(): void; /** Opens the blocked tabs again, in this click. */ onRetry?: () => void }) {
  return (
    <Dialog
      open
      title="Pop-ups blocked"
      onClose={onClose}
      fallbackFocus={openAllButton}
      footer={
        <>
          <Tooltip label="Close this message (Esc)">
            <button type="button" className="btn" onClick={onClose}>
              Done
            </button>
          </Tooltip>
          {onRetry && (
            <Tooltip label={`Open the ${tabs(blocked)} that were blocked`}>
              <button type="button" className="btn pri" onClick={onRetry}>
                Try again
              </button>
            </Tooltip>
          )}
        </>
      }
    >
      <p>
        Opened {formatCount(opened)} of {tabs(opened + blocked)}. Your browser blocked {formatCount(blocked)}. Allow pop-ups for this site, then try again.
      </p>
      <dl className="guide">
        {BROWSERS.map(([name, tip]) => (
          <div key={name}>
            <dt className="cap">{name}</dt>
            <dd>{tip}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}

/** Asks before a bulk open. "Open" runs the open loop inside its own click, so the browser sees a gesture. */
function ConfirmOpen({ n, onOpen, onClose }: { n: number; onOpen(dontAsk: boolean): void; onClose(): void }) {
  const [dontAsk, setDontAsk] = useState(false)
  const always = n > ALWAYS_ASK_ABOVE
  const go = useRef<HTMLButtonElement>(null)
  // Runs after the Dialog's own first-focus (child effects run first): Enter opens.
  useEffect(() => {
    go.current?.focus()
  }, [])
  return (
    <Dialog
      open
      title={n === 1 ? 'Open 1 link in a new tab?' : `Open ${formatCount(n)} links in new tabs?`}
      onClose={onClose}
      fallbackFocus={openAllButton}
      footer={
        <>
          <Tooltip label="Open nothing (Esc)">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          </Tooltip>
          <Tooltip label={`Open ${tabs(n)} (Enter)`}>
            <button type="button" className="btn pri" onClick={() => onOpen(dontAsk)} ref={go}>
              Open {tabs(n)}
            </button>
          </Tooltip>
        </>
      }
    >
      <p>Your browser may block all but the first tab until you allow pop-ups for this site.</p>
      {always ? (
        <p className="note">Linkr always asks before opening more than {ALWAYS_ASK_ABOVE} tabs.</p>
      ) : (
        <div>
          <Tooltip label="Open without asking on this device">
            <label className="check">
              <input type="checkbox" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} aria-describedby="ask-back" />
              Don't ask again
            </label>
          </Tooltip>
          <p className="note" id="ask-back">
            Turn it back on in Settings → This device
          </p>
        </div>
      )}
    </Dialog>
  )
}

/**
 * Returns openAll, the dialog element (the confirm question, the pop-up guide after a block, or null) and openList.
 * `urls` may be a function, to gather a large set only when the user asks.
 */
export function useOpenTabs(urls: string[] | (() => string[]), confirmAbove: number) {
  const [ask, setAsk] = useState<string[] | null>(null)
  const [blocked, setBlocked] = useState<(OpenCount & { urls: string[] }) | null>(null)
  // Synchronous from the gesture to the last window.open: no await, no state round-trip in between.
  const run = useCallback((list: string[]) => {
    const urls: string[] = []
    const r = openTabs(list, urls)
    setBlocked(r.blocked ? { ...r, urls } : null)
  }, [])
  /** Open these urls (asking first above `confirmAbove`): a nav row's Open all. */
  const openList = useCallback((all: string[]) => {
    const list = all.filter(isSafeUrl)
    if (mustAsk(list.length, confirmAbove)) setAsk(list)
    else run(list)
  }, [confirmAbove, run])
  const openAll = useCallback(() => openList(typeof urls === 'function' ? urls() : urls), [urls, openList])
  const el = ask ? (
    <ConfirmOpen
      n={ask.length}
      onClose={() => setAsk(null)}
      onOpen={(dontAsk) => {
        if (dontAsk && ask.length <= ALWAYS_ASK_ABOVE) setAskBeforeOpen(false)
        setAsk(null)
        run(ask)
      }}
    />
  ) : blocked ? (
    <PopupGuide opened={blocked.opened} blocked={blocked.blocked} onClose={() => setBlocked(null)} onRetry={() => run(blocked.urls)} />
  ) : null
  return [openAll, el, openList] as const
}
