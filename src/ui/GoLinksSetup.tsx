import { useMemo } from 'react'
import { Copy } from 'lucide-react'
import { appUrl } from '../capture/bookmarklet'
import { HelpBody } from '../help/HelpBody'
import { HELP_TOPICS } from '../help/topics'
import { collectLinks } from '../model/tree'
import type { Collection } from '../model/types'
import { isSafeUrl } from '../model/url'
import { useShortcutHint } from '../keys/useShortcutHint'
import { useLibrary } from '../store/library'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const howTo = HELP_TOPICS.find((t) => t.id === 'go-links')

/** Shortnames a go-link can open (live, safe links), sorted; the first link wins a duplicate, like resolveGo. */
function shortnames(c: Collection): { short: string; title: string; url: string }[] {
  const seen = new Map<string, { short: string; title: string; url: string }>()
  for (const g of c.groups)
    for (const l of collectLinks(g, true)) {
      const short = l.short?.trim()
      if (short && isSafeUrl(l.url) && !seen.has(short.toLowerCase())) seen.set(short.toLowerCase(), { short, title: l.title, url: l.url })
    }
  return [...seen.values()].sort((a, b) => a.short.localeCompare(b.short))
}

/** A menu path: "Settings → Search", the arrow for the eye only (a screen reader hears a comma). */
function Path({ steps }: { steps: string[] }) {
  return steps.map((t, i) => (
    <span key={t}>
      {i > 0 && <><span aria-hidden> → </span><span className="sr-only">, </span></>}
      {t}
    </span>
  ))
}

/** "Go-links": the search URL to add to the browser, per-browser steps and the user's shortnames. */
export function GoLinksSetup() {
  const collection = useLibrary((s) => s.collection)
  const palette = useShortcutHint('palette') // Ctrl+K, or ⌘K on a Mac (follows rebinding)
  const rows = useMemo(() => shortnames(collection), [collection])
  const url = `${appUrl()}?go=%s`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Copied')
    } catch {
      toast.error('Couldn’t copy. Select the address and copy it yourself.')
    }
  }
  return (
    <section className="setup-s" aria-labelledby="setup-go">
      <h2 id="setup-go">Go-links</h2>
      <p>
        Type <kbd>lr</kbd> and a shortname in your address bar, e.g. <kbd>lr gh</kbd>. Linkr opens the link with that
        shortname straight away, using the copy of your library on this device. Anything else opens the command palette
        with your text typed in.
      </p>
      <div className="field go-url">
        <label htmlFor="go-url">Search URL</label>
        <div className="go-url-r">
          <Tooltip label="Use as the search engine URL; %s stands for the shortname">
            <input
              id="go-url"
              className="mono"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </Tooltip>
          <Tooltip label="Copy the search URL">
            <button type="button" className="btn" onClick={copy} aria-description="Puts the URL on the clipboard">
              <Copy {...I} />
              Copy URL
            </button>
          </Tooltip>
        </div>
      </div>
      <ul className="go-steps">
        <li>
          <strong>Chrome, Edge, Brave:</strong> <Path steps={['Settings', 'Search engine', 'Manage search engines', 'Site search', 'Add']} />. Name
          Linkr, shortcut <kbd>lr</kbd>, URL as above.
        </li>
        <li>
          <strong>Firefox:</strong> <Path steps={['Right-click the address bar', 'Add “Linkr”']} />, then{' '}
          <Path steps={['Settings', 'Search', 'Search Shortcuts', 'set the keyword to']} /> <kbd>lr</kbd>.
        </li>
        <li>
          <strong>Safari:</strong> Safari doesn't support custom search engines. Use the <kbd>{palette}</kbd> palette instead.
        </li>
      </ul>
      <h3 className="go-h">Your shortnames</h3>
      {rows.length === 0 ? (
        <EmptyState
          level={4}
          title="No shortnames yet"
          helper={<>Give a link a shortname in its edit form to open it with <code>lr &lt;shortname&gt;</code>.</>}
        />
      ) : (
        <table className="go-t" aria-label="Your shortnames">
          <thead>
            <tr>
              <th scope="col">Shortname</th>
              <th scope="col">Link</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.short} title={r.url}>
                <td className="mono">{r.short}</td>
                <td>{r.title}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {howTo && (
        <details className="setup-how">
          <Tooltip label="Show the go-links help topic">
            <summary>How go-links work</summary>
          </Tooltip>
          <HelpBody source={howTo.body} />
        </details>
      )}
    </section>
  )
}
