import { FORMAT_VERSION } from '../model/types'
import { VIEWS } from '../views/registry'
import type { SchemaField } from './types'

const ICON = 'Emoji, a bundled icon (`lucide:name`; `simple:name` brand in its color or `mono:name` in the text color; `logos:name` full-color logo; `fun:name` Fluent emoji; brand logos are trademarks of their owners), an http or https image URL on the link\'s own site (same scheme, host and port; other sites are ignored), or a base64 `data:image/…` URI (PNG, JPEG, GIF, WebP or AVIF; never SVG). Group and type icons cannot be http(s) URLs.'
const DATE = 'ISO 8601 date-time'

/** Every key of linkr.yaml. Source for the yaml-schema help topic. */
export const SCHEMA_FIELDS: SchemaField[] = [
  { path: 'version', type: 'number', default: String(FORMAT_VERSION), desc: 'File format version. A file newer than this app opens read-only.', example: `version: ${FORMAT_VERSION}` },

  { path: 'settings.view', type: VIEWS.map((v) => v.id).join(' | '), default: 'cards', desc: `View for every group, set by the view switcher: ${VIEWS.map((v) => `\`${v.id}\` (${v.label}: ${v.desc})`).join(', ')}. Any other value shows Cards.` },
  { path: 'settings.openTabsConfirmAbove', type: 'number', default: '3', desc: 'Ask before opening more than this many tabs at once.', example: 'openTabsConfirmAbove: 25' },
  { path: 'settings.autosave', type: 'boolean', default: 'true', desc: 'Save to the source 2 seconds after each change.' },
  { path: 'settings.iconService', type: 'direct | duckduckgo | google | none', default: 'direct', desc: 'Where link icons come from when a link has none. `direct` loads each site\'s own `/favicon.ico` (same scheme and port), so it works on an offline or airgapped network. `none` makes no icon requests: links show a letter, a bundled brand icon or an icon stored in the file. `duckduckgo` and `google` also ask that service, so the site\'s address leaves your network. Only settings you change are saved, and files from before version 2 that said `duckduckgo` are moved to `direct`. Any other value falls back to `direct`.' },
  { path: 'settings.types[]', type: 'list', default: '[]', desc: 'Your own link types, added to the built-in ones.' },
  { path: 'settings.types[].id', type: 'string', desc: 'Type id, used in `type:` on links and in searches.', example: 'id: games' },
  { path: 'settings.types[].name', type: 'string', desc: 'Display name.' },
  { path: 'settings.types[].icon', type: 'icon', desc: ICON },
  { path: 'settings.types[].color', type: 'color', desc: 'CSS color for this type.', example: 'color: "#9146ff"' },
  { path: 'settings.types[].domains', type: 'list of strings', desc: 'Links on these domains get this type automatically, unless the link sets its own.', example: 'domains: [itch.io]' },
  { path: 'settings.tags.<tag>.color', type: 'color', desc: 'Color for one tag.', example: 'dev/rust: { color: "#f74c00" }' },
  { path: 'settings.shortcuts', type: 'map', default: '{}', desc: 'Rebind keys by action name (`palette`, `search`, `next`, `prev`, `open`, `openGroup`, `edit`, `trash`, `help`, `undo`, `redo`, `save`). `mod` is ⌘ on Mac and Ctrl elsewhere; separate alternatives with a space.', example: 'shortcuts: { palette: "mod+k", openGroup: "o" }' },
  { path: 'settings.theme', type: 'map', default: '{}', desc: 'Theme settings, synced with the file.' },
  { path: 'settings.theme.base', type: 'string', default: 'catalog-number', desc: 'Built-in theme: `catalog-number`, `index-grid`, `construction-grid` or `terminal-yellow`.' },
  { path: 'settings.theme.mode', type: 'light | dark | system', default: 'system', desc: 'Color mode.' },
  { path: 'settings.theme.tokens', type: 'map', desc: 'Design token overrides for both modes (colors, fonts, radius, spacing).', example: 'tokens: { accent: "#ff6a00" }' },
  { path: 'settings.theme.light', type: 'map', desc: 'Token overrides for light mode only.' },
  { path: 'settings.theme.dark', type: 'map', desc: 'Token overrides for dark mode only.' },
  { path: 'settings.theme.slots', type: 'map', desc: 'Theme details (`slots`): group header, shortname style, background grid, tag display, type icons, accent rule.' },
  { path: 'settings.theme.layout', type: 'map', desc: 'Sidebar position, columns, card style, card fields and density.' },
  { path: 'settings.theme.background', type: 'map', desc: 'Background `kind` (`none`, `solid`, `gradient`, `image`, `local`), `value` (for `image`: an http or https URL), `blur`, `dim`, `tint`.' },
  { path: 'settings.theme.customCss', type: 'string', desc: 'Your own CSS, applied last. Off for files opened from a URL until you allow it.' },
  { path: 'settings.theme.presets', type: 'list', desc: 'Saved theme presets, each with `id`, `name` and `theme`.' },
  { path: 'settings.table', type: 'map', desc: 'The table view\'s column widths, sort and filters. Global: every group and search shares one table state. Written only once you change it; resizes are saved when the drag ends, or 0.4 s after the last key. A read-only file keeps them for this session only.', example: 'table: { widths: { domain: 180 }, sort: { key: added, dir: desc }, filters: { tags: dev } }' },
  { path: 'settings.table.widths', type: 'map', desc: 'Width in pixels per column: `short`, `domain`, `type`, `tags`, `added`, `updated` (each has a minimum, 48 to 80; the maximum is 640). The title column has none: it takes the room left. Unknown columns are removed on load and out-of-range widths clamped.' },
  { path: 'settings.table.sort', type: 'map', desc: '`key` (any column: `short`, `title`, `domain`, `type`, `tags`, `added`, `updated`) and `dir` (`asc` or `desc`). Absent: the group\'s own order.' },
  { path: 'settings.table.filters', type: 'map', desc: 'Filter per column, all combined with AND and with the search. `title` (also matches the description), `domain` (the whole URL) and `short`: case-insensitive text. `type`: a type name. `tags`: a tag, which also matches its subtags (`dev` matches `dev/rust`). `added`, `updated`: `7`, `30` or `365` (within that many days).' },
  { path: 'settings.smart[]', type: 'list', default: '[]', desc: 'Smart collections (saved searches).' },
  { path: 'settings.smart[].id', type: 'string', desc: 'Collection id.' },
  { path: 'settings.smart[].name', type: 'string', desc: 'Display name.' },
  { path: 'settings.smart[].query', type: 'string', desc: 'Search query with operators.', example: 'query: "tag:work type:tool"' },

  { path: 'groups[]', type: 'list', default: '[]', desc: 'Top-level groups.' },
  { path: 'groups[].id', type: 'string', desc: 'Stable id. Optional: assigned on load if missing.' },
  { path: 'groups[].name', type: 'string', default: 'Untitled', desc: 'Group name.' },
  { path: 'groups[].icon', type: 'icon', desc: ICON },
  { path: 'groups[].color', type: 'color', desc: 'Group color.' },
  { path: 'groups[].desc', type: 'string', desc: 'Short description.' },
  { path: 'groups[].sort', type: 'manual | title | added | updated | domain', default: 'manual', desc: 'Link order in this group, in every view. `manual` keeps the file order (your drag order). `title` is A to Z (numbers in order), `added` and `updated` put the newest first, `domain` sorts by site then title. Anything else is removed when the file loads. Change it with the Sort menu above the list; dragging to reorder works only in `manual`.' },
  { path: 'groups[].added', type: 'date', default: 'load time', desc: DATE },
  { path: 'groups[].updated', type: 'date', default: 'load time', desc: DATE },
  { path: 'groups[].links', type: 'list', default: '[]', desc: 'Links in this group.' },
  { path: 'groups[].groups', type: 'list', default: '[]', desc: 'Subgroups, same shape as `groups[]`. Nest as deep as you like.' },
  { path: 'groups[].theme', type: 'map', desc: 'Theme overrides for this group (background, accent, view, layout).' },

  { path: 'groups[].links[].id', type: 'string', desc: 'Stable id. Optional: assigned on load if missing.' },
  { path: 'groups[].links[].url', type: 'string', desc: "Required. Links whose URL isn't http, https, ftp, mailto or file are removed on load.", example: 'url: https://doc.rust-lang.org/std/' },
  { path: 'groups[].links[].title', type: 'string', default: 'the URL', desc: 'Link title.' },
  { path: 'groups[].links[].short', type: 'string', desc: 'Shortname for go-links. Must be unique across the whole file.', example: 'short: rs' },
  { path: 'groups[].links[].desc', type: 'string', desc: 'One-line description.' },
  { path: 'groups[].links[].notes', type: 'string', desc: 'Longer notes in markdown. Raw HTML is shown as text.' },
  { path: 'groups[].links[].tags', type: 'list of strings', desc: 'Tags. Use `/` for hierarchy: `dev/rust` also matches `tag:dev`.', example: 'tags: [dev/rust]' },
  { path: 'groups[].links[].type', type: 'string', desc: 'Type id. Detected from the domain when missing.', example: 'type: docs' },
  { path: 'groups[].links[].icon', type: 'icon', desc: ICON, example: 'icon: simple:rust' },
  { path: 'groups[].links[].color', type: 'color | null', desc: 'Link color.' },
  { path: 'groups[].links[].pinned', type: 'boolean', default: 'false', desc: 'Show first.' },
  { path: 'groups[].links[].archived', type: 'boolean', default: 'false', desc: 'Hide everywhere except searches with `is:archived`.' },
  { path: 'groups[].links[].preview', type: 'http or https URL | null', desc: 'Preview image (og:image).' },
  { path: 'groups[].links[].source', type: 'string', desc: 'Where the link came from, such as an import.', example: 'source: chrome-import-2026-12-05' },
  { path: 'groups[].links[].added', type: 'date', default: 'load time', desc: DATE },
  { path: 'groups[].links[].updated', type: 'date', default: 'load time', desc: DATE },

  { path: 'trash[]', type: 'list', default: '[]', desc: 'Deleted links and groups, kept 30 days.' },
  { path: 'trash[].item', type: 'link or group', desc: 'The deleted item, unchanged.' },
  { path: 'trash[].from', type: 'string', desc: 'Id of the group it was in (`__root__` for a top-level group). Restore puts it back there.' },
  { path: 'trash[].deleted', type: 'date', desc: 'When it was deleted. Purged 30 days later.' },
]

const SECTIONS: [string, (p: string) => boolean][] = [
  ['Top level', (p) => p === 'version'],
  ['Settings', (p) => p.startsWith('settings.') && !p.startsWith('settings.theme.')],
  ['Theme', (p) => p.startsWith('settings.theme.')],
  ['Groups', (p) => p.startsWith('groups[]') && !p.startsWith('groups[].links[]')],
  ['Links', (p) => p.startsWith('groups[].links[]')],
  ['Trash', (p) => p.startsWith('trash[]')],
]

function line(f: SchemaField): string {
  const meta = [f.type, f.default !== undefined && `default \`${f.default}\``].filter(Boolean).join(', ')
  const ex = f.example ? ` Example: \`${f.example}\`` : ''
  return `- \`${f.path}\` (${meta}): ${f.desc}${ex}`
}

/** Field reference, one section per area of the file. */
export function schemaMarkdown(): string {
  return SECTIONS.map(([title, match]) => {
    const rows = SCHEMA_FIELDS.filter((f) => match(f.path)).map(line)
    return `### ${title}\n\n${rows.join('\n')}`
  }).join('\n\n')
}
