# Linkr — Design

Date: 2026-12-05 · Status: approved 2026-12-05

## 1. Intent

A real home for bookmarks. One public static site (GitHub/GitLab Pages or any static host); every visitor brings **their own config** from **their own storage**. Fixes browser bookmarks being siloed per browser, metadata-poor, hard to search, messy. Must be highly organized, easy to manage (drag & drop), cross-device, modern, attractive, maximally customizable.

## 2. Goals

- Single YAML file per user is source of truth; human-readable and hand-editable.
- Unlimited nested groups; drag & drop reorganization.
- Rich link metadata, tags, types, timestamps.
- Open a group (incl. all descendants) in tabs.
- Load/save from pluggable storage; cross-device via remote storage.
- Fully offline after first load (PWA), including icons.
- In-app editing: visual panel and YAML editor, live two-way sync.
- Import/export browser bookmarks.
- Maximum visual customization.

## 3. Non-goals (v1)

Browser extension · two-way native browser-bookmark sync · dead-link checker · multi-user/accounts · i18n · visit stats/counts · any backend server · merged view of multiple configs.

## 4. Anti-goals (failure even if it "works")

- Bookmarks leak: tokens or config exposed to third-party scripts, or private links readable in a public repo without the user choosing so.
- Data loss: an edit silently overwritten by another device, or a destructive action that can't be undone.
- Clutter: UI that becomes a wall of links as the collection grows.
- Lock-in: YAML becomes opaque or non-portable.

## 5. Constraints (platform facts)

- Web pages cannot write browser bookmarks → export = Netscape bookmark HTML file.
- Cross-origin fetches blocked → no reading other pages' title/meta or HTTP status at runtime. `<img>` display of cross-origin favicons works.
- Popup blockers allow ~1 tab per click unless the site has popup permission.
- Static host has no write path → saving goes through client-side APIs (GitHub/GitLab REST, File System Access, IndexedDB).
- GitHub OAuth device flow needs CORS proxy → v1 auth is personal access tokens (PAT).
- Custom search engines unsupported in Safari; Web Share Target unsupported on iOS.
- Same static build serves all users → all per-user behavior is runtime.

## 6. Approaches considered

| # | Approach | Trade-off | Verdict |
|---|---|---|---|
| 1 | YAML canonical; plain in-memory tree; immer patches for undo; whole-file save; optimistic concurrency + id-based 3-way merge | Readable YAML, simple core; we own merge logic | **Chosen** |
| 2 | CRDT (Yjs/Automerge) local-first, YAML as export | Auto-merge, but stored blob not YAML; +100KB; overkill for 1 user | Rejected |
| 3 | Approach 1 + format/comment-preserving YAML Document round-trip | Comments always survive; ~2× data-layer work, fights restructures | Deferred, possible later |

## 7. Stack (decided)

Vite · React 19 · TypeScript · Tailwind v4 · Radix primitives · CodeMirror 6 (YAML) · dnd-kit · `yaml` lib · MiniSearch · vite-plugin-pwa (Workbox). State: Zustand + immer *(builder's call on exact store lib; immer patches required for undo)*. Scale target: ~10k links → virtualized lists.

## 8. Data model

One file `linkr.yaml`:

```yaml
version: 1
settings:
  view: cards            # default view; groups may override
  openTabsConfirmAbove: 15
  autosave: true
  iconService: duckduckgo   # duckduckgo | google | none
  types:                    # built-in + user-defined
    - { id: games, name: Games, icon: lucide:gamepad-2, color: "#9146ff", domains: [steampowered.com, itch.io] }
  tags:
    dev/rust: { color: "#f74c00" }
  shortcuts: { palette: "mod+k", openGroup: "o" }
  theme: {}                 # see §13 (parked)
  smart:                    # smart collections = saved queries
    - { id: s1, name: Work tools, query: "tag:work type:tool" }
groups:
  - id: g_7f3a
    name: Dev
    icon: lucide:code
    color: "#7aa2ff"
    desc: Daily dev links
    view: cards             # optional per-group override
    sort: manual            # manual|title|added|updated|domain
    added: 2026-12-05T21:00:00Z
    updated: 2026-12-05T21:00:00Z
    links:
      - id: l_91c2
        url: https://doc.rust-lang.org/std/
        title: Rust Docs
        short: rs
        desc: Standard library reference
        notes: "Use `s=` to search"   # markdown
        tags: [dev/rust]
        type: docs
        icon: simple:rust            # emoji | lucide:x | simple:x | URL | data URI
        color: null
        pinned: false
        archived: false
        preview: null                # og:image URL
        source: chrome-import-2026-12-05
        added: 2026-03-02T10:00:00Z
        updated: 2026-03-02T10:00:00Z
    groups: []              # unlimited nesting
trash:                      # soft-deleted, purged after 30 days
  - { item: {...}, from: g_7f3a, deleted: 2026-12-01T00:00:00Z }
```

- IDs: short random, stable; required for merge. Missing IDs (hand-written YAML) are assigned on load.
- `short` unique across collection; validated in editor.
- Tags hierarchical by `/` (`dev/rust` matches `tag:dev`).
- Types: built-ins (article, video, repo, docs, tool, forum, social, shop, music) + user-defined; auto-detected from domain via a built-in map plus each type's `domains`; user override wins.
- No visit counts/last-visited stored.
- Device-local (never in file): active source, saved sources list, tokens, device theme override, local background images, cached config.

## 9. Storage

Adapter interface: `load() → {text, version}`, `save(text, baseVersion) → {version} | Conflict`, `label`, `capabilities {write, sync}`.

v1 adapters: IndexedDB (device only) · Local file (File System Access in Chromium; upload/download fallback) · URL (read-only) · GitHub (secret Gist or repo file, PAT) · GitLab (snippet or repo file, PAT).
v1.1: S3, WebDAV. v2: Dropbox / Google Drive OAuth PKCE.

- Save target: current source by default, "Save to…" picks a saved source or adds one.
- Autosave on (toggle): 2s debounce, status chip saved/syncing/offline/conflict.
- Startup: render cached copy from IndexedDB instantly, then background refresh from source.
- Concurrency: `version` = git blob sha / ETag. On mismatch → fetch remote, 3-way merge (base = last loaded) by id; non-overlapping changes auto-merge; same-item conflicts → dialog keep mine / take theirs / per-item pick.
- Multiple saved sources; quick switcher; one active at a time.
- Tokens per device in IndexedDB; encrypted with passphrase when encryption enabled.

**Merge rules** *(assistant's call)*. Each item = id + parent + fields. Changes to parent (move) and to fields merge independently. Same field changed on both sides → conflict dialog. Delete vs edit → conflict dialog. Delete group vs child added elsewhere → keep the group (no data loss), flag it. Child order: if only one side reordered, take it; both → mine, then append their new items. Trash entries act as tombstones (an id in trash isn't re-added by merge).

**YAML round-trip** *(assistant's call)*. Unknown keys are preserved on every save. Comments are best effort: the editor shows a one-line notice that visual edits may drop comments. Schema `version`: older files are migrated on load; a newer file than the client knows opens read-only with a banner.

**Go-links / capture with no ready source** *(assistant's call)*. These use the active source's cached copy. No source → welcome screen, then continue the original action. Locked (encrypted) → passphrase prompt, then continue.

## 10. Encryption (opt-in, phase 1)

Defaults: new GitHub/GitLab sources create a **secret Gist / snippet** (unlisted, not private). Saving unencrypted to a public repo shows a warning first.


WebCrypto: PBKDF2-SHA256 (≥600k iters) → AES-GCM-256. Stored file is a small YAML/JSON envelope `{linkr-encrypted: 1, kdf, salt, iv, ciphertext}`. Passphrase prompted per session; optional "remember on this device". Lost passphrase = data unrecoverable (state this in UI).

## 11. Icons (offline-capable)

Resolution order per link:
1. explicit `icon`
2. bundled Simple Icons brand matched by domain (~3.3k, CC0)
3. service-worker-cached favicon
4. live `https://host/favicon.ico`, then icon service (DDG default; configurable; `none` disables)
5. colored letter avatar (color hashed from domain)

Lucide (~1.5k) bundled for group/link glyph picking. Icon sets code-split into chunks and precached by SW so first paint stays light.

## 12. Features

**Views.** v1: A = sidebar tree + card grid (default); D = dense table + detail panel. v1.1: B = start-page columns; C = Miller columns. View modes over the same data: Tree / By domain / By tag / By type / Flat. Density compact/comfortable. Per-group view memory.

**Auto-group (action).** On a scope (global / this group / this group + descendants): create real subgroups by domain or by type, move links into them. Single undo step. Builder's call: min 2 links per bucket, remainder stays in place.

**Open in tabs.** Group + descendants, depth-first, order as displayed. Confirm above `openTabsConfirmAbove`. Detect block (`window.open` null) → one-time guide to allow popups.

**Search & filter.** MiniSearch fuzzy over title, desc, notes, short, tags, url. Operators: `tag:` `type:` `domain:` `in:` `is:pinned|archived` `added:` `updated:` (`>`,`<`, dates or relative `30d`). Filter chips build same query. Saved queries = smart collections.

**Trash & archived** *(assistant's call)*. Trash is excluded everywhere except the Trash view. Archived links are hidden from views, the palette, smart collections and open-in-tabs unless the query has `is:archived`.

**Sort.** manual (drag) / title / added / updated / domain; per group.

**⌘K palette.** Search links/groups/commands; shortname exact match ranks first; Enter opens.

**Go-links.** Route `#/go?q=%s`. Setup page explains adding custom search engine (`lr gh`). Exact `short` → redirect; otherwise palette with query prefilled. Uses cached config so it's fast/offline. Safari noted unsupported.

**Bookmarklet capture.** Reads current page title, meta description, og:image, favicon; opens `#/add?...` prefilled. PWA share target on Android (bonus).

**Editing.** Visual panel and CodeMirror YAML side-by-side, live two-way; YAML validated (schema errors inline, invalid YAML never applied). Undo/redo (⌘Z / ⇧⌘Z) for session. Trash with 30-day retention.

**Drag & drop.** Reorder/move links and groups (dnd-kit, keyboard accessible). Drop URL/tab/bookmark-HTML from outside onto a group → add/import there.

**Import/export.** Import Netscape HTML (all browsers), linkr YAML/JSON. Export Netscape HTML (whole or a group), YAML, JSON. Duplicates: normalize (strip `utm_*`, `fbclid`, `gclid`, trailing slash, `www.`, lowercase host) → skip / merge / keep both.

**Keyboard.** ⌘K palette, j/k move, Enter open, o open group in tabs, e edit, `?` help. Rebindable.

**First run.** Welcome: Start fresh (device) / Connect GitHub Gist / Open URL or file / Import browser bookmarks. Sample collection preloaded for the empty state.

**Mobile.** Single column, sidebar drawer, long-press → Move to… instead of drag.

## 13. Theming (structure decided, defaults parked)

All theme values in `settings.theme` (synced), per-device override, per-group override (background, accent, view, layout). Knobs: background (solid/gradient/image URL/local image; blur, dim, tint) · surfaces (color + alpha, backdrop blur, border, shadow) · color (accent, text, muted; light/dark/system) · type (family, size, weight, tracking) · shape (radius, spacing, density, card size, icon size/style) · layout (sidebar left/right/floating/hidden, columns, card style tile/list/icon/preview, card fields) · presets (built-in + user, shareable YAML) · custom CSS.
Implement via CSS custom properties plus a small set of theme **slots** (see below). Every value is overridable in settings.

**Built-in themes (decided 2026-12-05).** Four, each with light and dark mode (light/dark/system), mockups in `docs/design/themes/`:

| Theme | Origin | Signature | Mockup |
|---|---|---|---|
| Index Grid | fusion of the two below | faint dot grid, monumental group link count, catalog numbers (`LR-RS`), orange reserved for the active path, density slider | `index-grid.html` |
| Construction Grid | Wim Crouwel specimens | visible line grid, cobalt header plane, grid-built numerals, link tiles | `construction-grid.html` |
| Catalog Number | Factory Records sleeves | catalog numbers lead rows, colour-code tag strips with names, hairline pulse plot | `catalog-number.html` |
| Terminal Yellow | airport wayfinding | yellow sign band with subgroup arrows, shortnames as gate codes, type pictograms | `terminal-yellow.html` |

Only the dark (Index Grid, Catalog Number) or light (Construction Grid, Terminal Yellow) half of each is mocked; the other mode is derived by the builder and must keep the signature.

**Theme slots** (structure a theme may set, beyond colours/type): group header style (`plain` / `monumental-count` / `sign-band` / `header-plane`), shortname display (`pill` / `catalog-number` with prefix / `gate-code`), background grid (`none` / `faint` / `visible`, cell size), tag display (`chip` / `colour-strip`), type icons (`favicon` / `pictogram`), accent rule (`everywhere` / `active-path-only`). Layout and controls stay the same across themes (navigation, panels, standard controls).

**Default theme: Catalog Number** (follows system light/dark).

**Keeping the themes distinct** (user requirement: Index Grid and Construction Grid must not read as the same theme):

| | Index Grid | Construction Grid | Catalog Number |
|---|---|---|---|
| Native mode | dark | light | dark |
| Ground | matte black | white | pure black |
| Grid | faint **dots** at cell corners | full visible **hairline lines** | none |
| Accent | orange, active path only | **cobalt** header plane + selection; red only for tiny markers | colour-code hues on tag strips |
| Type | Archivo / Archivo Black + JetBrains Mono | Rethink Sans only | Manrope + JetBrains Mono |
| Group header | solid monumental link count | count **built from grid cells** on the cobalt plane | plain, hairline pulse plot in detail panel |
| Links shown as | catalog index rows (`LR-RS`) | **tiles snapped to whole cells** | catalog index rows, dimmed except selected |
| Corners | square | square | square |

Rule for the builder: across built-in themes, no two may share ground + accent + link layout; the other mode of each theme keeps its grid, accent rule and header style.

**Default view vs theme (decided 2026-12-07, polish ruling R3).** The view (Cards / Table / Columns / Start) is the user's preference, stored in `settings.view`; a theme never changes it, and Cards stays the default in every theme. The "Links shown as" row above describes each theme's signature on the cards it draws (catalog numbers, tiles snapped to cells), not a different default view.

## 14. Security

Strict CSP (no third-party scripts; `img-src` allows `https:` + `data:` for favicons/backgrounds; `connect-src` limited to known storage APIs + user-configured URL/S3 origins *(builder: CSP is static; use `connect-src https:` if per-user origins can't be enumerated)*). Reject `javascript:`/`data:`/`vbscript:` link URLs on import/load/edit. Markdown notes rendered sanitized (no raw HTML). Custom CSS from non-own sources disabled until allowed. Tokens never leave the device except to their API.

## 15. Hosting & CI

One build works on GitHub Pages, GitLab Pages, any static host; relative base so subpath works. CI: typecheck, lint, unit tests, build, deploy (GitHub Actions + `.gitlab-ci.yml`). Semantic versioning; conventional commits.

Deploy target: `https://sgtslaughta.github.io/linkr/` (repo `github.com/sgtslaughta/linkr`). Origin is shared with the account's other Pages sites (currently docs only, no third-party scripts) — accepted. README notes: keep other Pages sites on this account free of third-party scripts; self-hosters should prefer a dedicated origin.

## 16. Phasing

1. Core: data model + validation, store + undo, storage adapters (IndexedDB, file, URL, GitHub, GitLab), merge, **encryption (config + stored tokens)**, view A, YAML editor, drag & drop, icons, first-run.
2. Import/export + dedup + trash.
3. Search operators, smart collections, ⌘K palette, go-links, bookmarklet, keyboard map.
4. Theming system + view D; then B, C, auto-group by scope.

## 17. Platform targets & scale *(assistant's call)*

Full support: current Chromium (Chrome, Edge, Brave) and Firefox, on desktop and Android. Supported with fallbacks: Safari macOS and iOS (no File System Access → upload/download; no go-link search engine; no share target). Virtualize a list only above ~200 visible items. Drag & drop works within the visible and auto-scrolled region; long moves go by dropping onto the sidebar tree or using "Move to…".

## 18. Left to the builder

File/module layout (keep files <500 lines) · exact store library · ID format · merge algorithm details (must have tests) · built-in type→domain map contents · icon chunking strategy · test tooling (Vitest + Playwright suggested).
