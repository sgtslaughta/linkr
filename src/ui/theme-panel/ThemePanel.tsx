import { useState, type KeyboardEvent } from 'react'
import { isMac, matchesCombo, resolveShortcuts } from '../../keys/keymap'
import { useLibrary } from '../../store/library'
import { pathTo } from '../../theme/groupOverride'
import { useDeviceTheme, useResolvedTheme } from '../../theme/useTheme'
import { Dialog } from '../kit/Dialog'
import { HelpLink } from '../help/HelpLink'
import { PanelCtx, type Scope } from './fields'
import { ColorsSection, ThemeSection, TypeSection } from './sections-look'
import { BackgroundSection, LayoutSection, ShapeSection } from './sections-layout'
import { CustomCssSection, PresetsSection, SlotsSection } from './sections-advanced'

/** Where typing owns Ctrl+Z (the field's own text undo). */
const typing = (t: EventTarget) =>
  t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !['radio', 'checkbox', 'range', 'color', 'file'].includes(t.type))

/** Opened from More (its item is gone on close): focus returns to the bar's Appearance button, else to More. */
const back = () =>
  document.querySelector<HTMLElement>('.top button[aria-label=Appearance]') ?? document.querySelector<HTMLElement>('.top button[aria-label=More]')

/** The Appearance panel: a non-blocking Dialog over the app's right edge; the app it leaves uncovered is the live
 *  preview, a press there closes it, and Tab stays inside it (it covers app controls). */
export function ThemePanel({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} title="Appearance" onClose={onClose} wide lightDismiss className="theme-panel" fallbackFocus={back}>
      <HelpLink topic="themes">About themes</HelpLink>
      <PanelBody />
    </Dialog>
  )
}

/** The panel's controls: also Settings → Appearance, so both edit the same theme with the same code. */
export function PanelBody() {
  const resolved = useResolvedTheme()
  const synced = useLibrary((s) => s.collection.settings.theme)
  const readOnly = useLibrary((s) => s.readOnly)
  const shortcuts = useLibrary((s) => s.collection.settings.shortcuts)
  const device = useDeviceTheme()
  const [picked, setScope] = useState<Scope>('synced')
  const scope: Scope = readOnly ? 'device' : picked // a read-only library can only change this device
  const [both, setBoth] = useState(false)
  const layer = scope === 'synced' ? synced : (device ?? {})
  // R14: the shown group (or the nearest group above it) with its own look, which wins over changes here.
  const owner = useLibrary((s) => {
    const id = s.selection.groupId
    return id ? (pathTo(s.collection.groups, id) ?? []).filter((g) => g.theme && Object.keys(g.theme).length > 0).at(-1)?.name : undefined
  })

  // The Shell's shortcuts pause under a modal: undo/redo theme edits here (one step per committed change).
  const onKeyDown = (e: KeyboardEvent) => {
    if (scope !== 'synced' || typing(e.target)) return
    const keys = resolveShortcuts(shortcuts ?? {})
    const { undo, redo } = useLibrary.getState()
    const act = matchesCombo(e, keys.undo, isMac()) ? undo : matchesCombo(e, keys.redo, isMac()) ? redo : null
    if (!act) return
    e.preventDefault()
    act()
  }
  return (
    <PanelCtx.Provider value={{ scope, layer, resolved, both }}>
      <div className="tp" onKeyDown={onKeyDown}>
        {owner && <p className="tp-note tp-own">{`${owner} has its own look, so some changes here don't show in it. Change it from the group's Edit group → Group appearance`}</p>}
        <ThemeSection device={device} onScope={setScope} />
        <ColorsSection both={both} onBoth={setBoth} />
        <TypeSection />
        <ShapeSection />
        <LayoutSection />
        <BackgroundSection />
        <SlotsSection />
        <PresetsSection />
        <CustomCssSection />
      </div>
    </PanelCtx.Provider>
  )
}
