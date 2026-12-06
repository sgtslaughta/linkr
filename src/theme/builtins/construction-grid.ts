import type { ThemeSource } from '.'

const rethink = "'Rethink Sans', system-ui, sans-serif"

export const constructionGrid: ThemeSource = {
  id: 'construction-grid',
  name: 'Construction Grid',
  native: 'light',
  slots: { header: 'header-plane', shortname: 'pill', shortPrefix: '', grid: 'visible', gridCell: 24, tags: 'chip', icons: 'favicon', accentRule: 'everywhere', detailPlot: 'stats', texture: 'none' },
  cardStyle: 'tile',
  cardFields: ['short', 'icon', 'domain', 'type'], // 7×4 cells hold no tag row (mockup)
  common: { sans: rethink, display: rethink, mono: rethink, radius: '0', rowH: '48px' },
  light: {
    bg: '#FFFFFF', surface: '#FFFFFF', fg: '#111111', fg2: '#222222', fg3: '#444444',
    line: '#111111', line3: '#111111', accent: '#1F3FFF', onAccent: '#FFFFFF',
    sel: '#1F3FFF', onSel: '#FFFFFF', focus: '#FF2A1F', gridLine: '#D6DCFF', marker: '#FF2A1F',
  },
  dark: {
    bg: '#0A0C1A', surface: '#0A0C1A', fg: '#F5F6FF', fg2: '#DADDF5', fg3: '#B4BAD9',
    line: '#F5F6FF', line3: '#F5F6FF', accent: '#3D5AFF', onAccent: '#FFFFFF',
    sel: '#3D5AFF', onSel: '#FFFFFF', focus: '#FF5A4F', gridLine: '#1E2550', marker: '#FF5A4F',
  },
}
