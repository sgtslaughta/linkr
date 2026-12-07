import { useUi } from '../store/ui'
import type { ThemeSettings } from '../theme/types'
import { BOTH, G, def, edit, fakeSource, show } from './state'
import { openPanelSection, press, showHeading } from './dom'

const theme = (t: ThemeSettings) => edit((d) => void (d.settings.theme = { ...d.settings.theme, ...t }))

/** Appearance docked open on one section, after `prep` shaped the library. */
const panel = (section: string, prep?: () => void) => async () => {
  show(G.dev)
  prep?.()
  await press('Appearance')
  // Theme & mode is open at the top already: scrolling to it would push the focused help link under the header
  if (section !== 'Theme & mode') await openPanelSection(section)
}

export const look = [
  def('appearance-theme', BOTH, panel('Theme & mode')),
  // fg2 fails against the background in both modes: the field shows its contrast hint
  def('appearance-colors', BOTH, panel('Colors', () => theme({ light: { fg2: '#c8c8c8' }, dark: { fg2: '#303030' } }))),
  // the theme's own colors, nothing flagged: what the help shows (appearance-colors above shows the warning)
  def('appearance-colors-default', BOTH, panel('Colors')),
  def('appearance-type', BOTH, panel('Type')),
  def('appearance-shape', BOTH, panel('Shape')),
  def('appearance-layout', BOTH, panel('Layout')),
  def('appearance-background', BOTH, panel('Background', () => theme({ background: { kind: 'solid', value: '#dfe8f5' } }))),
  def('appearance-slots', BOTH, panel('Theme details')),
  def('appearance-presets', BOTH, panel('Presets', () => theme({ presets: [{ id: 'p_demo', name: 'Quiet blue', theme: { base: 'index-grid', mode: 'light' } }] }))),
  def('appearance-css', BOTH, panel('Custom CSS')),
  // A remote source's CSS this device has not allowed yet: the consent gate (applied, it would frame every card)
  def('css-consent', BOTH, panel('Custom CSS', () => {
    fakeSource('saved', '', { kind: 'github-file' })
    theme({ customCss: '.tile { outline: 3px dashed currentColor; outline-offset: -3px; }' })
  })),
  def('group-override', BOTH, () => {
    edit((d) => void (d.groups[1].theme = { accent: '#e4002b', layout: { cardStyle: 'icon' } }))
    show(G.dev)
  }),
  // a section id opens it (phones: the section, not the list of sections)
  def('settings-general', BOTH, () => useUi.getState().openDialog('settings', 'general')),
  def('settings-types', BOTH, async () => (useUi.getState().openDialog('settings', 'types'), await showHeading('Types'))),
  def('settings-appearance', BOTH, async () => (useUi.getState().openDialog('settings', 'appearance'), await showHeading('Appearance'))),
  def('settings-storage', BOTH, async () => {
    fakeSource('saved')
    useUi.getState().openDialog('settings', 'storage')
    await showHeading('Storage')
  }),
]
