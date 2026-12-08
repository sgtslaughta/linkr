import { useEffect, useMemo, type Dispatch, type SetStateAction } from 'react'
import { RotateCcw } from 'lucide-react'
import type { Id } from '../model/types'
import { useLibrary } from '../store/library'
import { withGroupThemeFields } from '../theme/edit'
import { groupOverride, normalizeGroupTheme } from '../theme/groupOverride'
import { clearGroupPreview, useGroupPreview } from '../theme/groupPreview'
import type { ResolvedTheme, ThemeSettings } from '../theme/types'
import { useResolvedTheme } from '../theme/useTheme'
import { ChoiceField, ColorField, PanelCtx, Section, type PanelState } from './theme-panel/fields'
import { BackgroundFields } from './theme-panel/sections-layout'
import { Tooltip } from './tooltip/Tooltip'

const CARD_STYLES = [
  { value: 'tile', label: 'Card' },
  { value: 'icon', label: 'Icon' },
  { value: 'preview', label: 'Preview' },
] as const

/**
 * A group's appearance override (group.theme, synced with the library): accent, background, card style.
 * Reuses the Appearance panel's fields. `theme` is GroupForm's draft: it previews live (theme/groupPreview.ts)
 * and is written only by the form's Save (one undo step). Cancel, Esc or an outside press write nothing.
 * Subgroups inherit it.
 */
export function GroupAppearance({ groupId, theme: raw, onTheme }: { groupId: Id; theme: unknown; onTheme: Dispatch<SetStateAction<unknown>> }) {
  const global = useResolvedTheme()
  const collection = useLibrary((s) => s.collection)
  useEffect(() => {
    useGroupPreview.setState({ groupId, theme: raw })
  }, [groupId, raw])
  useEffect(() => clearGroupPreview, [])
  const state = useMemo((): PanelState => {
    const own = normalizeGroupTheme(raw).theme
    const eff = groupOverride(collection, groupId, { groupId, theme: raw })
    // The panel fields read `resolved` (what is in effect for this group) and `layer` (what this group sets: Reset).
    const resolved: ResolvedTheme = {
      ...global,
      tokens: { ...global.tokens, accent: eff.accent ?? global.tokens.accent },
      layout: { ...global.layout, ...eff.layout },
      background: eff.background ?? (global.background.kind === 'local' ? { kind: 'none' } : global.background),
    }
    const layer = { tokens: own.accent ? { accent: own.accent } : undefined, background: own.background, layout: own.layout } as ThemeSettings
    return { scope: 'synced', layer, resolved, both: true, write: (entries) => onTheme((t: unknown) => withGroupThemeFields(t, entries)) }
  }, [raw, collection, groupId, global, onTheme])
  const issues = useMemo(() => normalizeGroupTheme(raw).issues, [raw])
  return (
    <PanelCtx.Provider value={state}>
      <div className="tp ga">
        <Section title="Group appearance">
          <p className="tp-note">Saved in your library file, on every device. Subgroups use it unless they set their own.</p>
          <p className="tp-note">Previewed now. Save keeps it; Cancel reverts.</p>
          <ColorField label="Accent" path="accent" against="bg" min={3} />
          <BackgroundFields group />
          <ChoiceField label="Card style" path="layout.cardStyle" options={[...CARD_STYLES]} />
          {issues.length > 0 && (
            <ul className="tp-hint" role="status">
              {issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
          {/* aria-disabled, not disabled: a disabled button would drop keyboard focus out of the form (Esc stops closing it) */}
          <Tooltip label={raw === undefined ? "Already the theme default" : "Remove this group's accent, background and card style"}>
            <button type="button" className="btn ga-reset" aria-disabled={raw === undefined} onClick={() => onTheme(undefined)}>
              <RotateCcw size={14} strokeWidth={1.5} aria-hidden />
              Reset group appearance
            </button>
          </Tooltip>
        </Section>
      </div>
    </PanelCtx.Provider>
  )
}
