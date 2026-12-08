import type { ThemeSource } from '.'

export const indexGrid: ThemeSource = {
  id: 'index-grid',
  name: 'Index Grid',
  native: 'dark',
  slots: { header: 'monumental-count', shortname: 'catalog-number', shortPrefix: 'LR-', grid: 'faint', gridCell: 24, tags: 'colour-strip', icons: 'favicon', accentRule: 'active-path-only', detailPlot: 'stats', texture: 'none', titleMotion: 'rise' },
  common: {
    sans: "'Archivo', system-ui, sans-serif",
    display: "'Archivo Black', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
    radius: '0',
    rowH: '48px',
  },
  dark: {
    bg: '#0E0E0E', surface: '#121417', fg: '#F2F2F2', fg2: '#C9CDD3', fg3: '#9AA0A8',
    line: '#262A31', line3: '#5C636E', accent: '#FF4F1F', onAccent: '#000000',
    sel: 'rgba(255,79,31,.2)', onSel: '#F2F2F2', focus: '#00A3E0', gridLine: '#2C3442',
  },
  light: {
    bg: '#F2F1EC', surface: '#FFFFFF', fg: '#0E0E0E', fg2: '#2E3238', fg3: '#555A61',
    line: '#D9D7D0', line3: '#7E8188', accent: '#FF4F1F', onAccent: '#000000',
    sel: 'rgba(255,79,31,.16)', onSel: '#0E0E0E', focus: '#0069A6', gridLine: '#C9C6BD',
  },
}
