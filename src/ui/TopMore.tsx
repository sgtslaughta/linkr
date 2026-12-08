import { TIPS } from '../help/tips'
import { Ellipsis } from 'lucide-react'
import { MenuButton, type MenuItem } from './kit/Menu'
import { setDensity } from './DensityControl'
import { DENSITIES } from './views/density'
import { useResolvedTheme } from '../theme/useTheme'
import type { FoldId } from './topFold'
import { requestWelcome } from './welcomeRequest'
import { addExtras } from './addExtras'
import { DEMO_TIP } from './DemoChip'

interface Act {
  run(): void
  off: boolean
}
interface Props {
  folded: Set<FoldId>
  readOnly: boolean
  undo: Act
  redo: Act
  yamlOpen: boolean
  onToggleYaml(): void
  onAppearance(): void
  onSources(): void
  /** No source yet: the demo chip is shown (or folded here). */
  demo: boolean
  onImport(): void
  /** Why importing is off, or null. */
  importWhy: string | null
}

/** The top bar's overflow: whichever tools topFold.ts has folded, always in the bar's own order. */
export function TopMore({ folded, readOnly, undo, redo, yamlOpen, onToggleYaml, onAppearance, onSources, demo, onImport, importWhy }: Props) {
  const density = useResolvedTheme().layout.density
  const items: MenuItem[] = [
    ...(folded.has('history')
      ? [
          { label: 'Undo', title: undo.off ? 'Nothing to undo' : 'Undo the last change', onSelect: undo.run, disabled: undo.off },
          { label: 'Redo', title: redo.off ? 'Nothing to redo' : 'Redo the undone change', onSelect: redo.run, disabled: redo.off },
        ]
      : []),
    ...(folded.has('add') ? addExtras(onImport, importWhy) : []),
    ...(folded.has('density')
      ? DENSITIES.map(([d, name]) => ({
          label: `${name} density`,
          title: `Show the library at ${name.toLowerCase()} density${readOnly ? ' (this device only)' : ''}`,
          checked: d === density,
          radio: true,
          group: 'Density',
          onSelect: () => setDensity(d),
        }))
      : []),
    ...(folded.has('yaml')
      ? [{ label: 'YAML editor', title: yamlOpen ? 'Close the YAML editor' : 'Edit the library as YAML', checked: yamlOpen, onSelect: onToggleYaml }]
      : []),
    ...(folded.has('appearance') ? [{ label: 'Appearance…', title: 'Theme, colors, type and layout · changes show live', onSelect: onAppearance }] : []),
    ...(folded.has('sources') ? [{ label: 'Sources…', title: 'Where your library is saved: switch, add, encrypt or save to another place', onSelect: onSources }] : []),
    ...(demo && folded.has('demo') ? [{ label: 'Get started', title: DEMO_TIP, onSelect: requestWelcome }] : []),
  ]
  return <MenuButton label="More" title={TIPS.more.label} icon={<Ellipsis size={16} strokeWidth={1.5} aria-hidden />} items={items} />
}
