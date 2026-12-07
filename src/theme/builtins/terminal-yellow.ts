import type { ThemeSource } from '.'

const hanken = "'Hanken Grotesk', system-ui, sans-serif"

export const terminalYellow: ThemeSource = {
  id: 'terminal-yellow',
  name: 'Terminal Yellow',
  native: 'light',
  slots: { header: 'sign-band', shortname: 'gate-code', shortPrefix: '', grid: 'none', gridCell: 24, tags: 'chip', icons: 'pictogram', accentRule: 'everywhere', detailPlot: 'stats', texture: 'topo', titleMotion: 'type' },
  common: { sans: hanken, display: hanken, mono: hanken, radius: '6px', rowH: '64px', fontSize: '14px', borderW: '1.5px' },
  light: {
    bg: '#F5F5F2', surface: '#FFFFFF', fg: '#111111', fg2: '#2A2A27', fg3: '#4D4D47',
    line: '#DCDCD6', line3: '#7D7D77', accent: '#FFCE00', onAccent: '#111111',
    sel: '#FFCE00', onSel: '#111111', focus: '#8A6D00', nav: '#1E1E1E', onNav: '#FFFFFF',
  },
  dark: {
    bg: '#141414', surface: '#1C1C1C', fg: '#F5F5F2', fg2: '#DADAD4', fg3: '#B0B0A8',
    line: '#2E2E2B', line3: '#85857F', accent: '#FFCE00', onAccent: '#111111',
    sel: '#FFCE00', onSel: '#111111', focus: '#FFCE00', nav: '#000000', onNav: '#F5F5F2',
  },
}
