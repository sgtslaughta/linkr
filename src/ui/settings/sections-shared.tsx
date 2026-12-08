import { useId, type ReactNode } from 'react'
import { Palette } from 'lucide-react'
import { useUi } from '../../store/ui'
import { PanelBody } from '../theme-panel/ThemePanel'
import { requestAppearance } from '../welcomeRequest'
import { Tooltip } from '../tooltip/Tooltip'
import { Section, useLockedWhy } from './Section'

/** Settings → Appearance: the Appearance panel's own controls (same code, same state), without the library showing beside it. */
export function AppearanceSection() {
  const id = useId()
  const why = useLockedWhy() // the panel still changes this device's look; say why the library's is off
  const openPanel = () => {
    useUi.getState().closeDialog()
    requestAppearance()
  }
  return (
    <Section title="Appearance" id={id} why={why} help="themes">
      <div className="st-lead">
        <p className="st-note">Changes apply live. To watch them on your library, open the Appearance panel instead.</p>
        <Tooltip label="Close Settings and open the Appearance panel">
          <button type="button" className="btn" onClick={openPanel}>
            <Palette size={16} strokeWidth={1.5} aria-hidden />
            Open the Appearance panel
          </button>
        </Tooltip>
      </div>
      <PanelBody />
    </Section>
  )
}

/** Settings → Storage: the Sources dialog's content (useSourcesView), passed in by the panel that owns its state. */
export function StorageSection({ title, listing, children }: { title: string; listing: boolean; children: ReactNode }) {
  const id = useId()
  return (
    <Section title="Storage" id={id} help="storage-overview">
      {listing ? (
        <p className="st-note">Where your library is saved, and how. Sources in the top bar opens the same list.</p>
      ) : (
        <h4 className="st-sub">{title}</h4>
      )}
      <div className="st-src">{children}</div>
    </Section>
  )
}
