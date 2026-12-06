import { useCallback, useState } from 'react'
import { openTabs } from './openTabs'
import { Dialog } from './kit/Dialog'

export const POPUP_GUIDE_KEY = 'linkr:popup-guide-shown'

const BROWSERS: [string, string][] = [
  ['Chrome / Edge', 'Click the pop-up blocked icon in the address bar, choose "Always allow", then Done.'],
  ['Firefox', 'Click Options in the "prevented this site from opening a pop-up" bar, then Allow pop-ups.'],
  ['Safari', 'Settings > Websites > Pop-up Windows, set this site to Allow.'],
]

// Safari/Firefox on mac don't focus clicked buttons: fall back to the Open-all button.
const openAllButton = () => document.querySelector<HTMLElement>('.mh .btn.pri') ?? document.querySelector<HTMLElement>('main')

/** Modal explaining how to allow pop-ups. Esc or Done dismisses; focus returns to the opener. */
export function PopupGuide({ onClose }: { onClose(): void }) {
  return (
    <Dialog
      open
      title="Pop-ups blocked"
      onClose={onClose}
      fallbackFocus={openAllButton}
      footer={
        <button className="btn pri" onClick={onClose} title="Close this message (Esc)">
          Done
        </button>
      }
    >
      <p>Your browser blocked some tabs. Allow pop-ups for this site, then try again.</p>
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

/** Returns openAll plus the guide element (null unless a first block just happened). */
/** `urls` may be a function, to gather a large set only when the user asks. */
export function useOpenTabs(urls: string[] | (() => string[]), confirmAbove: number) {
  const [show, setShow] = useState(false)
  const openAll = useCallback(() => {
    const r = openTabs(typeof urls === 'function' ? urls() : urls, confirmAbove, (n) => window.confirm(`Open ${n} tabs?`))
    if (r === 'blocked' && !localStorage.getItem(POPUP_GUIDE_KEY)) {
      localStorage.setItem(POPUP_GUIDE_KEY, '1')
      setShow(true)
    }
  }, [urls, confirmAbove])
  return [openAll, show ? <PopupGuide onClose={() => setShow(false)} /> : null] as const
}
