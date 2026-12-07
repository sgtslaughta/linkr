import { useCallback, useEffect, useRef, useState } from 'react'
import { isSafeUrl } from '../model/url'
import { askBeforeOpen, openTabs, setAskBeforeOpen, type OpenCount } from './openTabs'
import { Dialog } from './kit/Dialog'
import { Tooltip } from './tooltip/Tooltip'
import { plural } from '../text/plural'

const BROWSERS: [string, string][] = [
  ['Chrome / Edge', 'Click the pop-up blocked icon at the right of the address bar, choose “Always allow”, then Done.'],
  ['Firefox', 'In the “prevented this site from opening pop-ups” bar, click Options, then Allow pop-ups.'],
  ['Safari', 'Open Settings › Websites › Pop-up Windows and set this site to Allow.'],
]

// Safari/Firefox on mac don't focus clicked buttons: fall back to the Open-all button.
const openAllButton = () => document.querySelector<HTMLElement>('.mh .btn.pri') ?? document.querySelector<HTMLElement>('main')
const tabs = (n: number) => plural(n, 'tab')

/** Modal explaining how to allow pop-ups. Esc or Done dismisses; focus returns to the opener. */
export function PopupGuide({ opened, blocked, onClose }: OpenCount & { onClose(): void }) {
  return (
    <Dialog
      open
      title="Pop-ups blocked"
      onClose={onClose}
      fallbackFocus={openAllButton}
      footer={
        <Tooltip label="Close this message (Esc)">
          <button type="button" className="btn pri" onClick={onClose}>
            Done
          </button>
        </Tooltip>
      }
    >
      <p>
        Opened {opened} of {tabs(opened + blocked)}. Your browser blocked {blocked}. Allow pop-ups for this site, then try again.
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
  const go = useRef<HTMLButtonElement>(null)
  // Runs after the Dialog's own first-focus (child effects run first): Enter opens.
  useEffect(() => go.current?.focus(), [])
  return (
    <Dialog
      open
      title={n === 1 ? 'Open 1 link in a new tab?' : `Open ${n} links in new tabs?`}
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
      <Tooltip label="Open without asking on this device">
        <label className="check">
          <input type="checkbox" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} />
          Don't ask again
        </label>
      </Tooltip>
    </Dialog>
  )
}

/**
 * Returns openAll, the dialog element (the confirm question, the pop-up guide after a block, or null) and openList.
 * `urls` may be a function, to gather a large set only when the user asks.
 */
export function useOpenTabs(urls: string[] | (() => string[]), confirmAbove: number) {
  const [ask, setAsk] = useState<string[] | null>(null)
  const [blocked, setBlocked] = useState<OpenCount | null>(null)
  // Synchronous from the gesture to the last window.open: no await, no state round-trip in between.
  const run = useCallback((list: string[]) => {
    const r = openTabs(list)
    if (r.blocked) setBlocked(r)
  }, [])
  /** Open these urls (asking first above `confirmAbove`): a nav row's Open all. */
  const openList = useCallback((all: string[]) => {
    const list = all.filter(isSafeUrl)
    if (list.length > confirmAbove && askBeforeOpen()) setAsk(list)
    else run(list)
  }, [confirmAbove, run])
  const openAll = useCallback(() => openList(typeof urls === 'function' ? urls() : urls), [urls, openList])
  const el = ask ? (
    <ConfirmOpen
      n={ask.length}
      onClose={() => setAsk(null)}
      onOpen={(dontAsk) => {
        if (dontAsk) setAskBeforeOpen(false)
        setAsk(null)
        run(ask)
      }}
    />
  ) : blocked ? (
    <PopupGuide {...blocked} onClose={() => setBlocked(null)} />
  ) : null
  return [openAll, el, openList] as const
}
