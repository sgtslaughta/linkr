/** Settings sections, in nav order. `id` is the deep link (`#/settings/<id>`) and the palette entry. */
export const SECTIONS = [
  { id: 'general', label: 'General', tip: 'Autosave, icons, opening many tabs and the default view' },
  { id: 'appearance', label: 'Appearance', tip: 'Theme, colors, type and layout; changes preview live' },
  { id: 'storage', label: 'Storage', tip: 'Where your library is saved: switch, add or encrypt a source' },
  { id: 'shortcuts', label: 'Shortcuts', tip: 'See and change every shortcut' },
  { id: 'tags', label: 'Tags', tip: 'Tag colors' },
  { id: 'types', label: 'Types', tip: 'Link types and the sites that make them' },
  { id: 'device', label: 'This device', tip: 'Bookmarklet tips, page title lookup, preview images and the tour' },
  { id: 'import-export', label: 'Import & export', tip: 'Bring links in, or download a copy of the library' },
] as const

export type SectionId = (typeof SECTIONS)[number]['id']

export const isSectionId = (s: unknown): s is SectionId => SECTIONS.some((x) => x.id === s)
