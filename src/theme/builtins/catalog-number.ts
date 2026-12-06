import type { ThemeSource } from '.'

export const catalogNumber: ThemeSource = {
  id: 'catalog-number',
  name: 'Catalog Number',
  native: 'dark',
  slots: { header: 'plain', shortname: 'catalog-number', shortPrefix: 'LR-', grid: 'none', gridCell: 24, tags: 'colour-strip', icons: 'favicon', accentRule: 'everywhere', detailPlot: 'pulse', texture: 'none' },
  cardStyle: 'list',
  common: {
    sans: "'Manrope', system-ui, sans-serif",
    display: "'Manrope', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
    radius: '2px',
    rowH: '48px',
  },
  dark: {
    bg: '#000000', surface: '#000000', fg: '#F2F2F2', fg2: '#CFCFCF', fg3: '#A3A3A3',
    line: 'rgba(242,242,242,.2)', line3: '#7A7A7A', accent: '#F2F2F2', onAccent: '#0E0E0E',
    sel: 'rgba(242,242,242,.08)', onSel: '#F2F2F2', focus: '#00A3E0',
  },
  light: {
    bg: '#F7F7F5', surface: '#F7F7F5', fg: '#111111', fg2: '#333333', fg3: '#5C5C5C',
    line: 'rgba(17,17,17,.2)', line3: '#7A7A78', accent: '#111111', onAccent: '#F7F7F5',
    sel: 'rgba(17,17,17,.07)', onSel: '#111111', focus: '#0077A8',
  },
}
