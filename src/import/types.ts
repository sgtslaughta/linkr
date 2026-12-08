export interface ImportLink {
  url: string
  title: string
  desc?: string
  tags?: string[]
  short?: string
  added?: string
  updated?: string
  [k: string]: unknown
}
export interface ImportGroup {
  name: string
  added?: string
  updated?: string
  links: ImportLink[]
  groups: ImportGroup[]
  [k: string]: unknown
}
export interface ImportResult {
  root: ImportGroup
  skipped: { url: string; reason: 'Unsafe URL' }[]
  format: 'html' | 'linkr'
}
