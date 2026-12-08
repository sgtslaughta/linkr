# Spec traceability

Spec: `docs/superpowers/specs/2026-12-05-linkr-design.md` (§2, §8–§14, §17). Audited 2026-12-06.

Evidence is `file :: test name` (under `src/`), or `manual: <step>` where only a browser shows it.
Status: **done** (tested or verified), **partial** (works, part untested or reduced), **ruling** (changed by a
recorded ruling; the code follows the ruling), **gap** (see Open gaps).

## §2 Goals

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 2.1 | One YAML file is the source of truth, hand-editable | model/yaml.test.ts :: parseCollection, keeps unknown keys at all levels | done |
| 2.2 | Unlimited nested groups | ui/groupTree.test.tsx :: a flat DOM with ARIA tree semantics: levels, positions…; model/tree.test.ts :: moveGroup into own child throws | done |
| 2.3 | Drag & drop reorganization | ui/dnd.test.tsx :: dropping a link on a nav group moves it…, dropping a group on a sibling reorders | done |
| 2.4 | Rich metadata, tags, types, timestamps | model/yaml.test.ts :: fills missing timestamps and ids; model/tree.test.ts :: updateLink bumps updated | done |
| 2.5 | Open a group incl. descendants in tabs | ui/Shell.test.tsx :: open group in tabs; ui/openTabs.test.ts :: opens each url in order | done |
| 2.6 | Pluggable storage, cross-device remote | storage/registry.ts; storage/local, file, github, gitlab, s3 tests | done |
| 2.7 | Fully offline after first load, icons included | pwa-options.test.ts; checkOffline.test.ts; `npm run check:offline:dist` | done |
| 2.8 | Visual panel + YAML editor, live two-way | ui/editing.test.tsx :: Ctrl+Z after a YAML rename restores Dev, Ctrl+Y redoes | done |
| 2.9 | Import/export browser bookmarks | import/netscape.test.ts :: parseNetscape; export/export.test.ts :: toNetscape | done |
| 2.10 | Maximum visual customization | ui/theme-panel/panel.test.tsx; theme/*.test.ts | done |

## §8 Data model

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 8.1 | `version`; older files migrate, newer open read-only | model/yaml.test.ts :: migrates v1 files…, files newer than FORMAT_VERSION stay read-only and unmigrated | done |
| 8.2 | `settings.view` default view | views/registry.test.ts :: rememberView sets settings.view…; model/yaml.test.ts :: round-trips settings.view and group.view | done |
| 8.3 | `openTabsConfirmAbove` | ui/navContextMenu.test.tsx :: smart collection menu: open, open all, rename, delete (threshold set to 100 is honoured); ui/Shell.test.tsx :: confirming opens them all inside the click | done |
| 8.4 | `autosave` toggle | ui/sources/wizard.test.tsx :: …Continue read-only, which turns autosave off; storage/file.test.ts :: …skips autosave | done |
| 8.5 | `iconService` duckduckgo / google / none | model/yaml.test.ts :: iconService defaults to direct…; icons/resolve.test.ts :: google stays opt-in second source | ruling (airgap: default `direct`, no third party; .superpowers/sdd/2026-12-06-ui-feedback/progress.md line 2, F) |
| 8.6 | Types: built-in + user-defined with `domains` | model/detect.test.ts :: detects built-in types from domain, matches user-defined types from settings | done |
| 8.7 | Tags hierarchical by `/`, with colors | search/engine.test.ts :: filters by hierarchical tag; ui/views/tableFilter.test.ts :: tags match hierarchically | done |
| 8.8 | `shortcuts` in settings, rebindable | keys/useShortcuts.test.tsx :: user overrides rebind; ui/keys.test.tsx :: rebinding next to n… | done |
| 8.9 | `theme` in settings | theme/edit.test.ts; ui/theme-panel/panel.test.tsx | done |
| 8.10 | `smart` saved queries | ui/search.test.tsx (Save search); ui/navMenu.test.ts :: smart: open, open all, rename, delete | done |
| 8.11 | Group fields (icon, color, desc, view, sort, dates) | model/yaml.test.ts :: validates group and type icons, groups[].sort (unknown value dropped with an issue); ui/groupAppearance.test.tsx | done |
| 8.12 | Link fields (short, notes, tags, type, icon, pinned, archived, preview, source) | model/yaml.test.ts :: validates preview, validates icon; import/apply.test.ts :: assigns ids and source | done |
| 8.13 | Trash entries `{item, from, deleted}`, 30-day purge | model/trash.test.ts :: moves a link to the front of trash…, drops entries older than 30 days | done |
| 8.14 | Missing IDs assigned on load; duplicates regenerated | model/yaml.test.ts :: fills missing timestamps and ids, regenerates duplicate ids | done |
| 8.15 | `short` unique, validated in editor | ui/editing.test.tsx :: duplicate shortname is rejected; model/yaml.test.ts :: keeps duplicate shortnames with issue | done |
| 8.16 | Type auto-detect by domain; user override wins | model/detect.test.ts :: prefers explicit link.type over domain match | done |
| 8.17 | No visit counts / last-visited stored | model/types.ts has no such fields; model/yaml.test.ts :: writes only settings that differ… | done |
| 8.18 | Device-local data never in the file | ui/theme-panel/panel.test.tsx :: This device only…; ui/readOnlyView.test.tsx :: density… kept on this device, never saved | done |

## §9 Storage

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 9.1 | Adapter `load/save/label/capabilities` | storage/types.ts; ui/sources/readOnly.test.tsx :: a read-only source can never write: its adapter says so | done |
| 9.2 | IndexedDB adapter | storage/local.test.ts :: idbAdapter round-trips and bumps version | done |
| 9.3 | Local file: File System Access, download fallback | storage/file.test.ts :: saves back to the same file, labels download fallback when the API is missing | done |
| 9.4 | URL (read-only) | storage/checks.test.ts :: URL: write is not applicable (read-only) | done |
| 9.5 | GitHub (Gist / repo file, PAT) | storage/github.test.ts :: gistAdapter, save sends sha… | done |
| 9.6 | GitLab (snippet / repo file, PAT) | storage/gitlab.test.ts :: gitlabSnippetAdapter | done |
| 9.7 | v1.1 S3 (WebDAV not built) | storage/s3.test.ts | partial (S3 only; WebDAV is v1.1) |
| 9.8 | "Save to…" a saved source or a new one | storage/switch.test.ts :: saveTo; storage/sync.draft.test.ts :: saveTo… | done |
| 9.9 | Autosave 2 s debounce, status chip | ui/flows.test.tsx :: Start fresh → empty library; edits save after 2 s; ui/saveStatus.test.tsx | done |
| 9.10 | Cache-first startup, background refresh | storage/sync.test.ts :: shows the cached copy before the remote resolves | done |
| 9.11 | Version = blob sha / ETag; mismatch → conflict | storage/github.test.ts :: stale save conflicts without PATCH; storage/s3.test.ts :: HEAD pre-check… | done |
| 9.12 | 3-way merge by id; conflict dialog | model/merge.test.ts (24 tests); ui/flows.test.tsx :: conflict status opens ConflictDialog… | done |
| 9.13 | Merge rules (move vs field, delete vs edit, group kept + flagged, order, trash tombstones) | model/merge.test.ts :: merges a move and a field edit independently, keeps a group deleted by one side… flags it, never re-adds an id that is in the other side trash | done |
| 9.14 | Multiple saved sources, quick switcher | storage/switch.test.ts :: switching never loses edits; ui/switchGuard.test.tsx | done |
| 9.15 | Tokens per device, sealed with the passphrase | storage/sync.test.ts :: encrypted token without passphrase locks | done |
| 9.16 | Unknown keys preserved | model/yaml.test.ts :: keeps unknown keys at all levels | done |
| 9.17 | Comments best effort; one-line notice in the editor | ui/yamlEditor.test.tsx :: says up front that comments are not kept…, Format… keeps comments | done |
| 9.18 | Go-links / capture with no source → welcome, then continue; locked → passphrase | ui/go.test.tsx :: no source: Welcome first, then Start fresh opens the palette…; ui/flows.test.tsx :: locked status asks for the passphrase | done |
| 9.19 | Unreadable device copies set aside, sealed on encryption, restorable | storage/aside.test.ts; ui/sources/asideCopies.test.tsx :: Restore asks first…one undo step, a sealed copy asks for the passphrase; a wrong one is refused…, Download saves decrypted YAML only after the passphrase | done |

## §10 Encryption

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 10.1 | New Gist/snippet is secret by default | ui/flows.test.tsx :: Connect GitHub Gist creates a secret Gist… | done |
| 10.2 | Unencrypted save to a public repo warns first | ui/flows.test.tsx :: adding an unencrypted repo file in a public repo warns first, the public-repo check fails closed | done |
| 10.3 | PBKDF2-SHA256 ≥600k → AES-GCM-256 envelope | crypto/crypto.test.ts :: uses 600000 iterations, round trips; derived key cached per source for the session (non-extractable, fresh IV per save, cleared on close/removal/re-encrypt): crypto/keyCache.test.ts; storage/sync.test.ts :: saves of an opened encrypted source reuse its derived key…; storage/switch.test.ts :: removing a source forgets its cached key | done |
| 10.4 | Passphrase per session; optional remember on device | ui/openFile.test.tsx :: …passphrase not stored; ui/passphraseRemember.test.tsx :: 10.4 (Remember ticked → unlock(pass, true) plus stored-unencrypted warning; unticked → false) | done |
| 10.5 | Lost passphrase = unrecoverable, stated in UI | ui/passphraseRemember.test.tsx :: 10.5 (warning renders in PassphraseDialog and sources/PassForm); ui/passphrase.test.tsx | done |

## §11 Icons

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 11.1 | Explicit `icon` first | icons/resolve.test.ts :: resolveIcon, simple: prefix gives brand | done |
| 11.2 | Bundled brand by domain | icons/resolve.test.ts; icons/glyphs.test.ts :: finds lucide and brand glyphs | done |
| 11.3 | SW-cached favicon | pwa-options.test.ts :: favicons: cache-first, 500 entries, 200 only… | done |
| 11.4 | Live favicon, then icon service (`none` disables) | icons/resolve.test.ts :: service direct…, service none: no icon requests | ruling (airgap: direct favicon default; .superpowers/sdd/2026-12-06-ui-feedback/progress.md line 2, F) |
| 11.5 | Letter avatar fallback | icons/setsFail.test.tsx :: …shows the letter avatar… | done |
| 11.6 | Lucide bundled for glyph picking | ui/glyphPicker.test.tsx | done |
| 11.7 | Icon sets code-split and precached | icons/glyphs.test.ts :: appends Logos and Fun sections once their chunks land; pwa-options (12 MB precache limit) | done |

## §12 Features

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 12.1 | View A: sidebar tree + card grid | ui/views/cards.test.tsx | done |
| 12.2 | View D: dense table + detail panel | ui/views/table.test.tsx | done |
| 12.3 | v1.1 views B (start page) and C (Miller) | ui/views/startShell.test.tsx; ui/views/miller.test.tsx | done |
| 12.4 | View modes Tree / By domain / By tag / By type / Flat | views/lens.test.ts :: domain buckets…, tag buckets…, type buckets… | done |
| 12.5 | Density compact/comfortable | ui/readOnlyView.test.tsx :: read-only: density is choosable…; ui/topFold.test.tsx | done |
| 12.6 | Per-group view memory | views/registry.test.ts :: effectiveView… group.view is ignored | ruling (one library view, group overrides dropped; .superpowers/sdd/2026-12-06-ui-feedback/progress.md line 107) |
| 12.7 | Auto-group by domain/type on a scope, one undo, min 2 per bucket | model/autogroup.test.ts; ui/autogroup.test.tsx :: preview, apply, toast, undo | done |
| 12.8 | Open in tabs: depth-first, confirm above N, popup-block guide | ui/openTabs.test.ts; ui/Shell.test.tsx :: blocked pop-ups show the guide… | done |
| 12.9 | MiniSearch fuzzy over title/desc/notes/short/tags/url | search/engine.test.ts :: ranks short first and tolerates typos | done |
| 12.10 | Operators tag/type/domain/in/is/added/updated | search/engine.test.ts :: filters by type and domain, by group name, by pinned and dates; search/query.test.ts | done |
| 12.11 | Filter chips build the same query | search/query.test.ts :: parses tag/type with text and chips; ui/search.test.tsx :: tag:dev… shows a chip | done |
| 12.12 | Smart collections | ui/navContextMenu.test.tsx :: smart collection menu…; ui/search.test.tsx | done |
| 12.13 | Trash excluded everywhere but Trash view; archived hidden unless `is:archived` | search/engine.test.ts :: hides archived and trash unless is:archived; ui/Shell.test.tsx :: archived links are hidden; ui/palette.test.tsx :: archived links are not offered | done |
| 12.14 | Sort manual/title/added/updated/domain per group | model/sort.test.ts (every mode); ui/views/groupSort.test.tsx (Sort control, one undo, hint, read-only, j/k, Columns/Start/Table); ui/dnd.test.tsx :: non-manual sort shows no Drag buttons. Applied in Cards, Table (column sort wins), Columns and Start via model/sort.ts | done |
| 12.15 | ⌘K palette: links/groups/commands, exact short first, Enter opens | ui/palette.test.tsx :: the exact-shortname link comes first and Enter opens it, a command runs on Enter | done |
| 12.16 | Go-links `#/go?q=`, setup page, exact short redirects, else palette; Safari noted | app/go.test.ts; ui/go.test.tsx; app/opensearch.test.ts; manual: #/setup names Safari | done |
| 12.17 | Bookmarklet: title, description, og:image, favicon → `#/add?…` | capture/bookmarklet.test.ts; ui/capture.test.tsx :: Save adds the link… | done |
| 12.18 | PWA share target | app/route.test.ts :: share target…; pwa-options.ts share_target | done |
| 12.19 | Editing: YAML validated inline, invalid never applied | ui/editing.test.tsx :: a newer version is refused in the editor; ui/yamlEditor.test.tsx :: Format on invalid YAML… | done |
| 12.20 | Undo/redo for the session | store/library.test.ts :: edit, undo, redo; ui/editing.test.tsx | done |
| 12.21 | Trash with 30-day retention | model/trash.test.ts; ui/trash.test.tsx :: load purges entries older than 30 days…; ui/DetailPanel.test.tsx :: notes that Delete keeps the link in Trash for 30 days… | done |
| 12.22 | DnD reorder/move links and groups, keyboard accessible | ui/dnd.test.tsx; ui/views/tableSidebarDrag.test.tsx :: keyboard: a table row dropped on a sidebar group moves there | done |
| 12.23 | Drop URL / bookmark HTML from outside onto a group | ui/drop.test.tsx :: dropping a url on a group adds it there as one undo step | done |
| 12.24 | Import Netscape HTML, YAML/JSON | import/netscape.test.ts; import/file.test.ts :: parses yaml and json | done |
| 12.25 | Export HTML (whole or group), YAML, JSON | ui/importExport.test.tsx :: export downloads HTML and JSON, export scope offers the current group for HTML only | done |
| 12.26 | Duplicates: normalize; skip / merge / keep both | model/dedup.test.ts :: strips www, tracking params, trailing slash; ui/importExport.test.tsx :: Keep both…; ui/duplicates.test.tsx | done |
| 12.27 | Keyboard: ⌘K, j/k, Enter, o, e, ?, rebindable; Home/End | ui/Shell.test.tsx :: j/k move the selection; ui/keys.test.tsx :: j selects, e edits…, Home / End in the link list… | done |
| 12.28 | First run: Start fresh / Connect / Open URL or file / Import | ui/flows.test.tsx :: Start fresh…, right after setup the empty library offers Import browser bookmarks | done |
| 12.29 | Sample collection for the empty state | App.test.tsx :: renders the shell with the sample library; demo.test.tsx | done |
| 12.30 | Mobile: single column, sidebar drawer | ui/theme/headerLayout.test.ts :: …nothing scrolls sideways at 390px; ui/views/miller.test.tsx :: phones…; link details under 1100px open as a sheet (side sheet 420px, full screen under 768px): ui/DetailSheet.test.tsx :: a tap…opens its details as a sheet, j/k move the cursor without opening; i opens; Esc closes and focus goes back, the row menu offers Details, wide: … never opens a sheet; manual: 390 and 900 light/dark screenshots | partial (drawer manual: 390px) |
| 12.31 | Mobile: long-press → Move to… instead of drag | ui/navContextMenu.test.tsx :: touch long-press opens the menu; rows: long-press starts the selection, bulk bar has Move to (ui/selection/bulk.test.tsx :: Move to… moves every selected link) | done |

## §13 Theming

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 13.1 | `settings.theme` synced, per-device override, per-group override | ui/theme-panel/panel.test.tsx :: This device only…; theme/useTheme.test.tsx :: device override applies…; theme/groupOverride.test.ts | done |
| 13.2 | Background solid/gradient/image URL/local; blur, dim, tint | theme/background.test.ts; ui/BackgroundLayer.test.tsx; ui/theme-panel/rulings.test.tsx :: image URL field: http intranet address applies… | ruling (Image URL takes http: as well as https: for airgapped intranets; data: only via the file picker; .superpowers/sdd/2026-12-05-linkr-finish/progress.md line 51) |
| 13.3 | Surfaces, color, type, shape, layout knobs | ui/theme-panel/panel.test.tsx; theme/resolve.test.ts | done |
| 13.4 | Presets built-in + user, shareable YAML | theme/presets.test.ts :: has one builtin preset per theme, round-trips through yaml; ui/theme-panel/rulings.test.tsx :: presets: import pasted YAML | done |
| 13.5 | Custom CSS | ui/theme-panel/rulings.test.tsx :: custom CSS Apply…; theme/customCss.test.ts | done |
| 13.6 | Four built-in themes, light + dark each, default Catalog Number | theme/builtins.test.ts :: has four themes, default Catalog Number; theme/resolve.test.ts :: every built-in x mode resolves… | done |
| 13.7 | Theme slots (header, shortname, grid, tags, type icons, accent rule) | ui/slots/header.test.tsx; ui/slots/slots.test.tsx; ui/theme/slotsContrast.test.ts | done |
| 13.8 | Themes distinct (ground + accent + link layout) | ui/theme/themes/themes.test.tsx | done |

## §14 Security

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 14.1 | Strict CSP, no third-party scripts | spec.test.ts (CSP directives, build-only injection, no unsafe-inline); manual: production preview, zero `securitypolicyviolation` events (below) | done |
| 14.2 | `img-src` https: + data: (+ http:, blob: for intranet and local backgrounds) | spec.test.ts :: img-src | done |
| 14.3 | `connect-src` https: (+ http: intranet title lookups) | spec.test.ts :: connect-src; model/url.test.ts :: secureHost (storage stays https) | done |
| 14.4 | Reject javascript:/data:/vbscript: link URLs on import/load/edit | model/url.test.ts :: isSafeUrl; model/yaml.test.ts :: drops unsafe urls; ui/editing.test.tsx :: javascript: url shows an error | done |
| 14.5 | Markdown notes rendered sanitized (no raw HTML) | ui/notesMarkdown.test.tsx (tokens, `<script>`/`<img onerror>`/`javascript:`/`data:` stay text, pathological input under 50ms); ui/DetailPanel.test.tsx :: notes render as safe markdown…; cards keep the stripped snippet (ui/views/cardText.ts) | done |
| 14.6 | Custom CSS from non-own sources off until allowed | ui/customCss.test.tsx :: url source: banner until allowed…; ui/theme-panel/consent.test.tsx | done |
| 14.7 | Tokens never leave the device except to their API | ui/flows.test.tsx :: …never shows the token; pwa-options.test.ts :: git host APIs are network-only | done |
| 14.8 | `frame-ancestors` (cannot be set in a meta tag) | README.md "Content Security Policy": hosts add it as a header | done (documented) |

## §17 Platform targets & scale

| # | Requirement | Evidence | Status |
|---|---|---|---|
| 17.1 | Chromium + Firefox desktop/Android | manual: Chromium headless preview; Firefox file source fix (FFSAVE ledger). Browser floor: Firefox 110+, Chrome 105+, Safari 16.4+ (container queries carry the shell layout; `document.adoptedStyleSheets` for the CSP). Without `:has()` (Firefox < 121) a docked panel covers the app instead of narrowing it. | partial (no Firefox automation) |
| 17.2 | Safari fallbacks: no FSA → upload/download; no go-link engine; no share target | storage/file.test.ts :: labels download fallback when the API is missing; GoLinksSetup.tsx names Safari. Browser floor: Firefox 110+, Chrome 105+, Safari 16.4+ (container queries carry the shell layout; `document.adoptedStyleSheets` for the CSP). Without `:has()` (Firefox < 121) a docked panel covers the app instead of narrowing it. | done |
| 17.3 | Virtualize a list above ~200 visible items | table: ui/views/table.test.tsx :: windowRange…, ui/views/tableColumns.test.tsx :: a filtered 10k table still windows; groups: ui/groupFind.test.tsx :: 1000 groups render windowed. Cards: ui/views/tileWindow.test.tsx (10k links render <100 cards, selected/focused/dragged stay mounted, aria-setsize/posinset, j to the 500th, Home/End, drag), dev surface `cards-10k`; production build, 10k cards: scroll p95 17.8 ms, no long tasks, scroll height constant. Lens buckets, Columns and Start render whole (Start caps its columns) | done |
| 17.4 | DnD within visible + auto-scroll; long moves via sidebar or Move to… | ui/views/tableSidebarDrag.test.tsx; ui/dnd.test.tsx :: Move to… from the detail panel… | done |

## Finish-ledger items checked

| Item | Result |
|---|---|
| `vite.config.ts` `base: './'` | spec.test.ts :: vite.config.ts sets base: './' |
| Vite native-config warning (imports without extension) | fixed: `.ts` extensions + `allowImportingTsExtensions` (tsconfig.node.json); build log clean |
| Home/End in main list/tiles | fixed (fix(keys)); ui/keys.test.tsx :: Home / End in the link list… |
| DetailPanel "Moves to Trash for 30 days" note | added (feat(detail)) |
| Toasts over the list footer at 1440 | already resolved: toasts sit bottom-right, above the footer (measured: toast bottom 836 < footer top 848 at 1440×900; 704 < 716 at 1366×768) |
| Save status truncating at 1366 | fixed (fix(topbar)): one status word in 1020–1599px, chip never shrinks; measured 1020–1920, no truncation, no top-bar overflow |
| G3: settings.view, groups[].theme, PWA | 8.2, 13.1, 2.7 above |
| sync.ts size | 486 lines (under 500; split before more storage work) |

## CSP verification (production build)

`npm run build && npx vite preview`, Chromium headless, `securitypolicyviolation` listener + console:
`?demo=1` (service worker registered, 58 inline SVGs), `#/help`, `#/setup` (bookmarklet `javascript:` link renders),
`#/add?url=http://intranet.local/x`, theme panel with all four themes, custom CSS applied (adopted sheet),
background image (data: URL) and local file (blob: URL), YAML editor (CodeMirror styled through an adopted sheet, zero
`<style>` elements). Result: 0 violations, 0 console messages.

## Open gaps

None. G1–G4 are closed; see rows 8.11, 10.3, 12.14, 13.2, 14.5, 17.3 and 9.19 above.

## Manual screen reader check (release item)

jsdom and axe can't hear a screen reader, so the link grids need one manual pass before each release. Cards and Table
rows are grid rows: the grid keeps focus and points at the selected row with aria-activedescendant. Columns (id
`start`) focuses the list itself. Start (id `miller`) columns are grids with roving focus on their rows. Check each pair, and note any miss here.

How to run it: `npm run build && npx vite preview` (the production build, so the service worker and CSP are in play), then open `?demo=1` with NVDA + Chrome (Windows) and VoiceOver + Safari (macOS). Work down the table; in each cell replace ☐ with ✓ when the screen reader says what the row asks for, or with ✗ plus a one-line note of what it said instead.

| Check | NVDA + Chrome | VoiceOver + Safari |
| --- | --- | --- |
| Cards: j/k and arrows read the new row's title and "selected" | ☐ | ☐ |
| Cards grouped by a lens: a row also reads its bucket name | ☐ | ☐ |
| Cards: Shift+j and Ctrl+A read the selection change; Tab reaches the row's buttons | ☐ | ☐ |
| Columns (id `start`): j/k read the row; Enter opens; `i` opens details | ☐ | ☐ |
| Start (id `miller`): arrows move between rows and columns, reading each row | ☐ | ☐ |
| Table: j/k read the row; Home/End reach the first and last row | ☐ | ☐ |
| Add link: Tab into an auto-filled title reads it as selected | ☐ | ☐ |

If VoiceOver doesn't read the row as focus moves, point aria-activedescendant at the row's gridcell instead (give it
`cell-<id>`) and keep aria-selected on the row.
