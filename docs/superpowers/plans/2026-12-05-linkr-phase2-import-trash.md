# Linkr Phase 2 (Import/Export, Dedup, Trash) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring bookmarks in and out of Linkr (Netscape HTML, linkr YAML/JSON, dropped URLs and files) with duplicate handling, and make every delete recoverable through a 30-day Trash.

**Architecture:** Pure model modules (`model/dedup.ts`, `model/trash.ts`, `import/*`, `export/*`) do all the work on a `Collection` draft; UI dialogs call them inside one `store.edit` so each import, merge or delete is a single undo step. A small shared UI kit (Dialog, Menu, toast, EmptyState) gives every new surface the same keyboard, tooltip and empty-state behaviour.

**Tech Stack:** As Phase 1 (React 19, TS strict, zustand + immer, `yaml`, Vitest + Testing Library + jsdom). No new runtime dependencies: HTML import uses the browser `DOMParser`.

**Spec:** `docs/superpowers/specs/2026-12-05-linkr-design.md` (read §8 data model incl. `trash`, §9 merge rules, §12 "Import/export", "Trash & archived", "Drag & drop", "First run", §14). Phase 1 plan: `docs/superpowers/plans/2026-12-05-linkr-phase1-core.md` (its Interfaces blocks for Tasks 14–17 are assumed landed as written).

## Waves

Start only after Phase 1 Tasks 11–17 are merged. Tasks in the same wave are independent and can run in parallel worktrees branched from the merged result of the previous wave. Merge a wave fully before starting the next.

| Wave | Tasks | Notes |
|---|---|---|
| 1 | 1 UI kit · 2 Dedup · 3 HTML/linkr import parsing · 4 Exporters · 5 Trash model | All independent. Only Task 1 touches `src/ui/`. |
| 2 | 6 Import apply · 7 Trash UI · 8 Duplicates dialog | 6 needs 2+3; 7 needs 1+5; 8 needs 1+2. 7 edits `Shell.tsx`/`GroupTree.tsx`; 8 creates only its own files (wired in 9). |
| 3 | 9 Import/Export dialogs, Library menu, Welcome import | Needs 1, 4, 6, 8. Sequential. |
| 4 | 10 External drop + paste, release 0.2.0 | Needs 6, 9. Sequential, last. |

## Global Constraints

- Every source file under 500 lines; one responsibility per file. If `Shell.tsx` would pass ~300 lines, extract a hook/component in the same task.
- Conventional commits (`feat:`, `fix:`, `test:`, `chore:`), each body ending with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Semantic versioning: this phase ends at `0.2.0`.
- `npm run check` (typecheck + lint + test) passes before every commit; CI (`.github/workflows/ci.yml`) runs `npm run check` and `npm run build`.
- No backend, no new runtime dependencies, no third-party scripts. Never execute imported content (DOMParser `text/html` only, never `innerHTML` into the live document).
- Reject link URLs whose scheme is not `http:`, `https:`, `ftp:`, `mailto:`, `file:` (use `isSafeUrl` from `src/model/url.ts`) on import, drop and paste.
- Duplicate normalization (spec §12): strip `utm_*`, `fbclid`, `gclid` params, trailing slash, `www.`, lowercase host. Strategies: skip / merge / keep both.
- Trash retention: 30 days (`TRASH_DAYS = 30`). Trash is excluded from every view except the Trash view; archived links stay hidden as in Phase 1.
- No visit counts or last-visited data anywhere.
- **Every new surface ships tooltips and an empty state.** Every interactive control has a `title` (icon-only controls also an `aria-label`; where a visible label already says it all, use `aria-description` for the consequence, e.g. "Moves to Trash for 30 days"). Every list/view/dialog that can be empty renders `<EmptyState title helper />` with a one-line helper that tells the user how to fill it.
- Accessibility: WCAG 2.2 AA (text 4.5:1, UI parts 3:1, visible focus ring from `src/ui/theme/tokens.css`, targets ≥ 24px), everything keyboard operable, dialogs trap focus and return it to the opener, live results announced via `role="status"`. Motion respects `prefers-reduced-motion`.
- Tone: serious tool, never toy-like. No emoji, no exclamation marks, no celebratory copy or animation. Sentence-case labels; numbers formatted with `toLocaleString()`.
- Styling: follow Phase 1 — CSS classes in `src/ui/theme/*.css` using the tokens in `tokens.css`; no hard-coded colours.
- All edits to the collection go through `useLibrary.getState().edit(recipe)` (one call = one undo step). Read-only collections (`readOnly: true`) disable every mutating control with `title="This file was made by a newer Linkr. Read-only."`.

## Review Focus

1. A restore on device A while device B still has the item in Trash → after sync the restored item must still be live (merge tombstones must not delete it). Test in Task 5.
2. Chrome/Firefox exports with links at the root, `javascript:` bookmarklets and Firefox `place:` queries → loose links land in an "Unsorted" group, unsafe entries are skipped and counted, never a crash. Test in Task 3.
3. Titles containing `<`, `&`, `"` → exported HTML is escaped, re-importing gives the identical title. Test in Task 4.
4. Importing a linkr YAML/JSON whose ids already exist in the library → every imported item gets a new id, no duplicate ids. Test in Task 6.
5. Choosing an encrypted linkr file in Import → clear message "This file is encrypted. Open it as a source instead.", nothing imported. Test in Task 3.

---

## File Map

```
src/ui/kit/Dialog.tsx        modal dialog (native <dialog>), title, Esc, focus return
src/ui/kit/Menu.tsx          menu button: role=menu, arrow keys, Esc
src/ui/kit/toast.tsx         toast() + <Toaster/> (role=status, optional action)
src/ui/kit/EmptyState.tsx    heading + helper line
src/ui/theme/kit.css         styles for the kit
src/model/dedup.ts           normalizeUrl, findDuplicates, mergeLinkInto
src/model/trash.ts           trashItem, restoreItem, deleteForever, emptyTrash, purgeExpired
src/import/types.ts          ImportLink, ImportGroup, ImportResult
src/import/netscape.ts       parseNetscape
src/import/file.ts           parseImportFile, fromCollection
src/import/apply.ts          applyImport, planImport, importSourceTag
src/import/drop.ts           acceptsDrop, readDrop, readPaste
src/export/netscape.ts       toNetscape
src/export/download.ts       toJson, exportFileName, downloadText
src/ui/TrashView.tsx         Trash view
src/ui/useTrashActions.ts    trash/restore helpers with toasts
src/ui/DuplicatesDialog.tsx
src/ui/ImportDialog.tsx, ExportDialog.tsx, LibraryMenu.tsx
src/ui/useExternalDrop.ts
Tests next to each file as *.test.ts(x)
```

---

### Task 1: Shared UI kit (Dialog, Menu, toast, EmptyState)

**Files:**
- Create: `src/ui/kit/Dialog.tsx`, `src/ui/kit/Menu.tsx`, `src/ui/kit/toast.tsx`, `src/ui/kit/EmptyState.tsx`, `src/ui/theme/kit.css`, `src/ui/kit/kit.test.tsx`
- Modify: `src/ui/theme.css` (import `kit.css`), `src/ui/Shell.tsx` (mount `<Toaster />`), `src/test-setup.ts` (dialog polyfill if needed)

**Interfaces — Produces:**
```ts
function Dialog(p: { open: boolean; title: string; onClose(): void; children: ReactNode; footer?: ReactNode; wide?: boolean }): JSX.Element | null
interface MenuItem { label: string; title: string; onSelect(): void; disabled?: boolean; shortcut?: string }
function MenuButton(p: { label: string; title: string; items: MenuItem[]; icon?: ReactNode }): JSX.Element
function toast(message: string, action?: { label: string; run(): void }): void   // auto-dismiss 6000 ms
function Toaster(): JSX.Element
function EmptyState(p: { title: string; helper: string; children?: ReactNode }): JSX.Element
```

- [ ] **Step 1: Check for Phase 1 equivalents.** `grep -rn "toast\|<dialog\|showModal\|role=\"dialog\"" src/ui`. If Phase 1 Tasks 15/17 created a toast or dialog, this task moves that behaviour into `src/ui/kit/` and switches its callers; there must be one implementation when this task ends.
- [ ] **Step 2: Write failing tests** in `src/ui/kit/kit.test.tsx`:
  - `Dialog` open → `getByRole('dialog', { name: 'Import bookmarks' })` exists; pressing Escape calls `onClose`; after close, focus returns to the button that opened it.
  - `MenuButton` with items A, B: click button → `getByRole('menu')`; ArrowDown moves focus A→B; Enter on B calls B's `onSelect` and closes the menu; Escape closes and refocuses the button; a `disabled` item has `aria-disabled="true"` and Enter does nothing; every item has its `title`.
  - `toast('Moved “X” to Trash', { label: 'Undo', run })` with `<Toaster />` rendered → `getByRole('status')` contains the text; clicking `Undo` calls `run` and removes the toast; with `vi.useFakeTimers()` the toast is gone after 6000 ms.
  - `EmptyState` renders a heading with `title` and a paragraph with `helper`.
- [ ] **Step 3:** Run `npx vitest run src/ui/kit` → FAIL.
- [ ] **Step 4: Implement.** `Dialog` uses native `<dialog>` + `showModal()`/`close()`, `aria-labelledby` on its `<h2>`, `onCancel` → `onClose`. If jsdom lacks `HTMLDialogElement.prototype.showModal`, add to `src/test-setup.ts`: `showModal(){this.open=true}` and `close(){this.open=false}` polyfills. `toast` keeps a tiny zustand store `{ items: {id, message, action}[] }`; `Toaster` renders them in one `role="status"` `aria-live="polite"` region. `Menu` follows the WAI-ARIA menu button pattern.
- [ ] **Step 5:** Run → PASS. `npm run check`.
- [ ] **Step 6:** Commit `feat(ui): add shared dialog, menu, toast and empty state`.

---

### Task 2: URL normalization and duplicate detection

**Files:** Create `src/model/dedup.ts`, `src/model/dedup.test.ts`

**Interfaces:**
- Consumes: `Collection`, `Link`, `Id` (`src/model/types.ts`).
- Produces:
```ts
function normalizeUrl(url: string): string
interface DupCluster { key: string; items: { link: Link; groupId: Id }[] }   // items in display order, length ≥ 2
function findDuplicates(c: Collection): DupCluster[]                        // live tree only (incl. archived), never trash
function mergeLinkInto(target: Link, src: Partial<Link>, shortFree: (s: string) => boolean): void
```
Rules: `normalizeUrl` for `http(s)`: lowercase host without leading `www.`, drop query params whose name matches `/^utm_/i`, `fbclid`, `gclid` (keep the rest in order), remove one trailing `/` from the path (root path becomes empty), keep the hash. Output `${protocol}//${host}${path}${search}${hash}`. Non-http(s) or unparsable → `url.trim()`. `mergeLinkInto`: `tags` = union (target order, then new); fill `desc`, `notes`, `type`, `icon`, `preview` only where target is empty; `short` only if target has none and `shortFree(src.short)`; `pinned` = either; `added` = earlier ISO string; title kept; `updated` = now.

- [ ] **Step 1: Write failing tests:**
  - `normalizeUrl('https://WWW.Example.com/a/?utm_source=x&b=1&fbclid=y#h')` → `'https://example.com/a?b=1#h'`.
  - `normalizeUrl('https://example.com/')` → `'https://example.com'`; `normalizeUrl('https://example.com/?gclid=1&UTM_Medium=2')` → `'https://example.com'`.
  - `normalizeUrl('https://example.com/A/b')` keeps `/A/b` (path case kept).
  - `normalizeUrl('http://a.com')` ≠ `normalizeUrl('https://a.com')`.
  - `normalizeUrl('mailto:X@y.z ')` → `'mailto:X@y.z'`.
  - `findDuplicates` on G1{`https://www.a.com/`}, G2{`https://a.com?utm_campaign=z`, `https://b.com`}, trash containing `https://b.com` → one cluster, key `https://a.com`, groupIds `[G1, G2]`.
  - `mergeLinkInto({tags:['a'], desc:''}, {tags:['b','a'], desc:'d', short:'rs'}, () => false)` → tags `['a','b']`, desc `'d'`, no `short`.
- [ ] **Step 2:** Run `npx vitest run src/model/dedup.test.ts` → FAIL.
- [ ] **Step 3:** Implement in `src/model/dedup.ts` (use `new URL`, `URLSearchParams`).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(model): add url normalization and duplicate detection`.

---

### Task 3: Import parsing (Netscape HTML, linkr YAML/JSON)

**Files:** Create `src/import/types.ts`, `src/import/netscape.ts`, `src/import/file.ts`, `src/import/netscape.test.ts`, `src/import/file.test.ts`

**Interfaces:**
- Consumes: `isSafeUrl` (`src/model/url.ts`), `parseCollection` (`src/model/yaml.ts`), `isEncrypted` (`src/crypto/crypto.ts`).
- Produces:
```ts
// types.ts
interface ImportLink { url: string; title: string; desc?: string; tags?: string[]; short?: string; added?: string; updated?: string; [k: string]: unknown }
interface ImportGroup { name: string; added?: string; updated?: string; links: ImportLink[]; groups: ImportGroup[]; [k: string]: unknown }
interface ImportResult { root: ImportGroup; skipped: { url: string; reason: 'Unsafe URL' }[]; format: 'html' | 'linkr' }
// netscape.ts
function parseNetscape(html: string): ImportResult
// file.ts
function fromCollection(c: Collection): ImportResult       // strips every `id`, keeps all other fields; root.links = []
function parseImportFile(name: string, text: string): ImportResult | { error: string }
```
Netscape rules: parse with `new DOMParser().parseFromString(html, 'text/html')`; start at the first `DL`; walk its element children: a `DT` with a direct `H3` child is a folder (name = H3 text, `ADD_DATE`/`LAST_MODIFIED` unix seconds → ISO, children = the first `DL` inside that `DT`, else the next sibling `DL`); a `DT` with an `A` is a link (`HREF`, text → title (empty → url), `ADD_DATE`→`added`, `LAST_MODIFIED`→`updated`, `TAGS` comma list → `tags` (trimmed, empty dropped), `SHORTCUTURL` → `short`; a following `DD` sibling → `desc` trimmed). Ignore `HR`, `P` and the `ICON`/`ICON_URI` attributes (data-URI icons bloat the YAML; icons resolve by domain). Links directly under the top `DL` are collected and, if any, placed in a new first subgroup `{ name: 'Unsorted', links, groups: [] }`. Unsafe URLs (`!isSafeUrl`, includes `javascript:`, `place:`) → `skipped`. Root `name` = `''` (Task 6 names it).
`parseImportFile`: `isEncrypted(text)` → `{ error: 'This file is encrypted. Open it as a source instead.' }`; extension `.html`/`.htm` or text starting (case-insensitive, after whitespace) with `<!DOCTYPE NETSCAPE` → `parseNetscape`; `.yaml`/`.yml`/`.json` → `parseCollection` (JSON is valid YAML) → `ok:false` gives `{ error: 'Not a valid Linkr file: ' + error }`, else `fromCollection` (unsafe links were already dropped by validation; count them from issues with message `Unsafe URL removed` into `skipped`); other → `{ error: 'Choose a bookmarks HTML file, or a Linkr .yaml or .json file.' }`.

- [ ] **Step 1: Write failing tests** with this fixture in `netscape.test.ts`:
```html
<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
 <DT><H3 ADD_DATE="1700000000" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
 <DL><p>
  <DT><A HREF="https://doc.rust-lang.org/std/" ADD_DATE="1700000000" TAGS="dev, rust" SHORTCUTURL="rs">Rust &amp; std</A>
  <DD>Standard library
  <DT><H3>Empty</H3>
  <DL><p></DL><p>
  <DT><A HREF="javascript:alert(1)">bad</A>
  <DT><A HREF="place:sort=8">recent</A>
  <HR>
 </DL><p>
 <DT><A HREF="https://example.com">Loose</A>
</DL><p>
```
  - `root.groups.map(g => g.name)` → `['Unsorted', 'Bookmarks bar']`; `root.links` → `[]`; Unsorted's link title `'Loose'`.
  - Bookmarks bar link 0 → `{ url: 'https://doc.rust-lang.org/std/', title: 'Rust & std', desc: 'Standard library', tags: ['dev','rust'], short: 'rs', added: '2023-11-14T22:13:20.000Z' }`.
  - Bookmarks bar `groups[0]` → name `'Empty'`, 0 links, 0 groups.
  - `skipped.map(s => s.url)` → `['javascript:alert(1)', 'place:sort=8']`.
  - `<A HREF="https://x.com"></A>` → title `'https://x.com'`.
  - `file.test.ts`: `parseImportFile('b.html', fixture)` equals `parseNetscape(fixture)`; YAML with group `{id: g_1, name: A, links: [{id: l_1, url: https://a.com, title: A}]}` → `root.groups[0].name 'A'`, no `id` key anywhere (`JSON.stringify(result)` does not contain `"id"`); JSON text of the same → same result; `parseImportFile('x.yaml', await encrypt('groups: []', 'pw'))` → error `'This file is encrypted. Open it as a source instead.'`; `parseImportFile('x.txt', 'hi')` → the "Choose a bookmarks HTML file…" error.
- [ ] **Step 2:** Run `npx vitest run src/import` → FAIL.
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(import): parse netscape html and linkr files`.

---

### Task 4: Exporters

**Files:** Create `src/export/netscape.ts`, `src/export/download.ts`, `src/export/export.test.ts`

**Interfaces — Produces:**
```ts
function toNetscape(groups: Group[]): string
function toJson(c: Collection): string                 // JSON.stringify with key order version, settings, groups, trash, rest; 2-space indent
function exportFileName(ext: 'html' | 'yaml' | 'json', now: Date): string   // 'linkr-2026-12-05.html' (UTC date)
function downloadText(name: string, text: string, mime: string): void      // Blob + temporary <a download>; revokes the object URL
```
`toNetscape` output starts exactly:
```
<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
```
Each group: `<DT><H3 ADD_DATE="s" LAST_MODIFIED="s">name</H3>` then `<DL><p>` own links first, then subgroups, `</DL><p>`. Each link: `<DT><A HREF="url" ADD_DATE="s" LAST_MODIFIED="s"[ TAGS="a,b"][ SHORTCUTURL="short"]>title</A>` plus `<DD>desc` when `desc` is set. Archived links are included (export is for portability). Escape `&`, `<`, `>`, `"` in every text and attribute. Indent 4 spaces per level. Seconds = `Math.floor(Date.parse(iso) / 1000)`; invalid date → omit the attribute.

- [ ] **Step 1: Write failing tests:**
  - Output starts with the header above; contains `<DT><H3` for `Dev`.
  - Link title `A <b> & "q"` → output contains `A &lt;b&gt; &amp; &quot;q&quot;` and not `<b>`.
  - Round trip: `parseNetscape(toNetscape(fixture.groups))` → same group names, link urls, titles, tags, short and desc as the fixture (fixture: Dev{rust: short rs, tags [dev/rust], desc 'Std'; Sub{a}}).
  - `toJson(c)` → `JSON.parse` deep-equals `c`; first key `version`.
  - `exportFileName('yaml', new Date('2026-12-05T23:00:00Z'))` → `'linkr-2026-12-05.yaml'`.
  - `downloadText`: stub `URL.createObjectURL`/`revokeObjectURL` (`vi.fn`), spy `HTMLAnchorElement.prototype.click` → click called once, anchor `download` = given name, revoke called.
- [ ] **Step 2:** Run `npx vitest run src/export` → FAIL.
- [ ] **Step 3:** Implement. (The round-trip test imports `parseNetscape` from Task 3; if Task 3 is not merged yet in this worktree, mark only that test `it.todo` and un-todo it during the Wave 2 merge.)
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(export): export netscape html, yaml and json`.

---

### Task 5: Trash model

**Files:** Create `src/model/trash.ts`, `src/model/trash.test.ts`; Modify (only if the merge test fails) `src/model/merge.ts`

**Interfaces:**
- Consumes: `locate` from `src/model/merge-flatten.ts`, `findGroup`, `findLink`, `addGroup` from `src/model/tree.ts`, `ROOT` from `types.ts`, `merge3` from `merge.ts`.
- Produces:
```ts
const TRASH_DAYS = 30
function trashItem(c: Collection, id: Id, now?: Date): void        // throws Error(`Item not found: ${id}`)
function restoreItem(c: Collection, id: Id): Id | null             // returns the parent group id it went to (null = top level)
function deleteForever(c: Collection, id: Id): void
function emptyTrash(c: Collection): void
function purgeExpired(c: Collection, now: Date): Collection        // pure; returns `c` itself when nothing expired
```
Rules: `trashItem` removes the link or group (with its whole subtree) from the live tree and inserts `{ item, from, deleted: now.toISOString() }` at index 0 of `c.trash`; `from` = parent group id, or `ROOT` for a top-level group. `restoreItem` removes the entry; if the id is already live, just drops the entry and returns the live parent; a group returns to `from` (`ROOT` or missing parent → top level, appended); a link returns to the end of `from`'s links, or — if that group no longer exists — to a top-level group named `Restored` (reuse an existing one with that exact name, else create it with `addGroup`). `purgeExpired` drops entries whose `deleted` is more than `TRASH_DAYS * 86_400_000` ms before `now`; unparsable `deleted` is kept.

- [ ] **Step 1: Write failing tests** (fixture G1{l1, l2}, G2{} at top level; `now = new Date('2026-12-05T00:00:00Z')`):
  - `trashItem(c, 'l1', now)` → G1 links `[l2]`, `c.trash[0]` = `{ item: l1, from: 'G1', deleted: '2026-12-05T00:00:00.000Z' }`.
  - `trashItem(c, 'G2')` → `c.trash[0].from === ROOT`; `trashItem(c, 'nope')` throws `Item not found: nope`.
  - restore l1 → back at end of G1, trash empty, returns `'G1'`.
  - trash l1, then trash G1, then restore l1 → a top-level group `Restored` contains l1; repeating with another link reuses that one `Restored` group.
  - `purgeExpired` with entries deleted `2026-11-04T00:00:00Z` (31 days) and `2026-11-06T00:00:00Z` (29 days) → only the second remains; with nothing expired returns the same object (`toBe`).
  - `deleteForever(c, 'l1')` removes only that entry; `emptyTrash(c)` → `c.trash` `[]`.
  - **Review Focus 1:** base = l1 in trash; mine = l1 restored to G1; theirs = base → `merge3(base, mine, theirs).merged` has l1 live in G1 and not in trash.
- [ ] **Step 2:** Run `npx vitest run src/model/trash.test.ts` → FAIL.
- [ ] **Step 3:** Implement `src/model/trash.ts`. If the merge test still fails, fix `merge.ts` so an id counts as a tombstone only when that side's trash gained it since `base` (an entry present in base trash and removed by one side = restore, which wins).
- [ ] **Step 4:** Run `npx vitest run src/model` → PASS (all existing merge tests too).
- [ ] **Step 5:** Commit `feat(model): add trash with restore and 30-day purge`.

---

### Task 6: Apply an import with duplicate strategy

**Files:** Create `src/import/apply.ts`, `src/import/apply.test.ts`

**Interfaces:**
- Consumes: `ImportResult`, `ImportGroup`, `ImportLink` (Task 3); `normalizeUrl`, `mergeLinkInto` (Task 2); `newId` (`ids.ts`); `findGroup` (`tree.ts`).
- Produces:
```ts
type DupStrategy = 'skip' | 'merge' | 'keep'
type ImportTarget = { kind: 'new'; name: string } | { kind: 'group'; groupId: Id }
interface ImportSummary { added: number; merged: number; skipped: number; groups: number; unsafe: number; shortsDropped: number }
function importSourceTag(format: ImportResult['format'] | 'drop', now: Date): string  // 'browser-import-2026-12-05' | 'linkr-import-…' | 'drop-…'
function applyImport(c: Collection, r: ImportResult, target: ImportTarget, strategy: DupStrategy, now?: Date): ImportSummary
function planImport(c: Collection, r: ImportResult, target: ImportTarget, strategy: DupStrategy): ImportSummary  // = applyImport on structuredClone(c)
function defaultImportName(now: Date): string   // 'Imported 2026-12-05'
```
Rules: target `new` → create one top-level group `name`; `root.links` go into it, `root.groups` become its subgroups. Target `group` → `root.links` appended to that group, `root.groups` appended as its subgroups. Every created group and link gets a fresh `newId`; imported `added`/`updated` kept when present, else `now`; each new link gets `source = importSourceTag(r.format, now)` unless it already has `source`. Build one `Map<normalizedUrl, Link>` of all live links (including archived, excluding trash) before starting, and add each newly added link to it, so duplicates inside the import are handled too. Duplicate → `skip`: not added, `skipped++`; `merge`: `mergeLinkInto(existing, imported, shortFree)`, `merged++`; `keep`: added. A `short` already used in the library or earlier in this import is removed from the imported link, `shortsDropped++`. `groups` counts created groups (including the new root). `unsafe = r.skipped.length`. Empty folders are kept.

- [ ] **Step 1: Write failing tests** (`now = new Date('2026-12-05T10:00:00Z')`; `r` = Task 3 fixture result built inline: root.groups `[Unsorted{Loose https://example.com}, Bookmarks bar{rust, Empty{}}]`, skipped 2, format `html`):
  - empty collection, target new `Imported 2026-12-05`, `skip` → `c.groups[0].name` `'Imported 2026-12-05'`, its groups `['Unsorted','Bookmarks bar']`; summary `{ added: 2, merged: 0, skipped: 0, groups: 4, unsafe: 2, shortsDropped: 0 }`.
  - every new link id matches `/^l_[0-9a-z]{8}$/` and has `source: 'browser-import-2026-12-05'`.
  - existing link `https://www.example.com/?utm_source=x` + `skip` → `skipped: 1`, only one example link in the collection.
  - existing link tags `['a']` + import of same URL with tags `['b']`, desc `'d'` + `merge` → existing tags `['a','b']`, desc `'d'`, `merged: 1`.
  - same with `keep` → two example links.
  - import containing the same URL twice, `skip` → `added: 1, skipped: 1`.
  - existing short `rs` on another URL → imported rust link has no `short`, `shortsDropped: 1`.
  - target `{ kind: 'group', groupId: 'G1' }` → G1's subgroups end with `['Unsorted','Bookmarks bar']`; no new top-level group.
  - **Review Focus 4:** collection containing `g_aaaaaaaa`/`l_aaaaaaaa`; import `fromCollection` of the same collection with `keep` → all ids in the result unique (collect every id, `new Set(ids).size === ids.length`).
  - `planImport` leaves `c` deep-equal to a `structuredClone` taken before the call.
- [ ] **Step 2:** Run `npx vitest run src/import/apply.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(import): apply imports with skip, merge or keep duplicates`.

---

### Task 7: Trash UI and recoverable deletes

**Files:**
- Create: `src/ui/TrashView.tsx`, `src/ui/useTrashActions.ts`, `src/ui/trash.test.tsx`
- Modify: `src/store/library.ts` (`load` runs `purgeExpired`), `src/ui/GroupTree.tsx` (Trash entry), `src/ui/Shell.tsx` (view switch, `Delete` key), every caller of `removeItem` in `src/ui/` (`grep -rn removeItem src/ui`)

**Interfaces:**
- Consumes: Task 5 functions; `Dialog`, `toast`, `EmptyState` (Task 1); `useLibrary`.
- Produces:
```ts
function useTrashActions(): {
  trash(id: Id): void          // one edit: trashItem; clears selection if it was selected; toast 'Moved “<title>” to Trash' with Undo (store.undo)
  restore(id: Id): void        // toast 'Restored “<title>” to <group name | Top level>'
  deleteForever(id: Id): void  // caller confirms first
  empty(): void
}
function TrashView(): JSX.Element
// Shell: local state view: 'library' | 'trash'; GroupTree gains props `trashCount: number; trashActive: boolean; onTrash(): void`
```
UI rules:
- `useLibrary.load(c, ro)` stores `purgeExpired(c, new Date())` (not an undo step; persisted with the next save).
- After this task no UI code calls `removeItem`; group deletes ask first when the group has links: dialog "Move “Dev” and its 12 links to Trash?" (count = all descendants incl. archived), buttons "Move to Trash" / "Cancel".
- Nav: last item "Trash" with count badge, `aria-label="Trash, N item(s)"` (`1 item`, `2 items`), `title="Deleted items, kept for 30 days"`.
- `Delete` or `Backspace` with a selected link (focus not in a text field) → `trash(linkId)`. (Phase 3 moves this binding into the keymap.)
- `TrashView`: heading "Trash"; table rows: kind icon + name/title, "From" (group path `Dev / Rust`, `Top level`, or `Deleted group` when gone), "Deleted" (relative date, `title` = full local date-time), "Removed in N days" (`max(0, 30 - floor(age days))`); per row buttons "Restore" (`title="Restore to Dev"`) and "Delete forever" (confirm dialog "Delete “X” forever? This can't be undone." with buttons "Delete forever" / "Cancel"); header button "Empty Trash" (confirm "Delete all N items forever? This can't be undone."; disabled when empty).
- Empty state: title "Trash is empty", helper "Deleted links and groups stay here for 30 days, then are removed for good."
- Read-only collection: all buttons disabled with the read-only title.

- [ ] **Step 1: Write failing tests** (render `<Shell />` with SAMPLE loaded):
  - select `Rust std docs`, press `Delete` → row gone; toast says `Moved “Rust std docs” to Trash`; click `Undo` → row back.
  - after delete, nav button named `Trash, 1 item` (plural `items` for 0 or ≥2); click it → TrashView row `Rust std docs`, From `Dev`, `Removed in 30 days`.
  - click `Restore` → row disappears from Trash, link back in Dev, toast `Restored “Rust std docs” to Dev`.
  - Delete forever → confirm → entry gone; `Empty Trash` disabled and EmptyState text `Trash is empty` visible.
  - deleting group `Games` asks `Move “Games” and its N links to Trash?` (N from SAMPLE); Cancel keeps it.
  - `useLibrary.getState().load(c)` where `c.trash` holds an entry deleted 31 days ago → `collection.trash` is empty and `canUndo` is false.
  - every button in TrashView has a non-empty `title` (`getAllByRole('button').every(b => b.title)`).
- [ ] **Step 2:** Run `npx vitest run src/ui/trash.test.tsx` → FAIL.
- [ ] **Step 3:** Implement. Keep `Shell.tsx` < 300 lines (move the view switch or keyboard handler into a hook if needed).
- [ ] **Step 4:** Run `npx vitest run src/ui src/store` → PASS (Phase 1 Shell tests too).
- [ ] **Step 5:** Commit `feat(ui): add trash view and recoverable deletes`.

---

### Task 8: Duplicates dialog

**Files:** Create `src/ui/DuplicatesDialog.tsx`, `src/ui/duplicates.test.tsx`

**Interfaces:**
- Consumes: `findDuplicates`, `mergeLinkInto` (Task 2); `trashItem` (Task 5); `Dialog`, `EmptyState`, `toast` (Task 1).
- Produces: `function DuplicatesDialog(p: { open: boolean; onClose(): void }): JSX.Element` (wired into the Library menu by Task 9).

Rules: one section per cluster: header = cluster key; one row per link: radio "Keep" (default the first), title, group path, added date. Per-cluster button "Merge into kept link" (`title="Copies tags and missing details into the kept link, moves the others to Trash"`); footer button "Merge all" (same for every cluster, one `store.edit`). Merging = `mergeLinkInto(kept, other, shortFree)` for each other, then `trashItem(other.id)` — so it is undoable and recoverable. After an action, toast `Merged N duplicates` with Undo. Empty state: title "No duplicates found", helper "Links count as duplicates when their addresses match after removing tracking parameters, www. and trailing slashes."

- [ ] **Step 1: Write failing tests:** collection with `https://a.com` (tags [x]) in G1 and `https://www.a.com/` (tags [y]) in G2 → dialog lists 1 cluster with 2 rows; choose second as Keep, click "Merge into kept link" → only the G2 link remains live with tags `['y','x']`, the G1 link is in `collection.trash`, one undo restores both; collection without duplicates → "No duplicates found".
- [ ] **Step 2:** Run `npx vitest run src/ui/duplicates.test.tsx` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(ui): add duplicates dialog`.

---

### Task 9: Import and Export dialogs, Library menu, Welcome import

**Files:**
- Create: `src/ui/ImportDialog.tsx`, `src/ui/ExportDialog.tsx`, `src/ui/LibraryMenu.tsx`, `src/ui/importExport.test.tsx`
- Modify: `src/ui/TopBar.tsx` (render `<LibraryMenu />`), `src/ui/Shell.tsx` (dialog open state), `src/ui/Welcome.tsx` (enable "Import browser bookmarks"), `src/App.tsx` (open ImportDialog after Welcome import)

**Interfaces:**
- Consumes: Tasks 1, 3 (`parseImportFile`), 4 (`toNetscape`, `toJson`, `exportFileName`, `downloadText`), 6 (`applyImport`, `planImport`, `defaultImportName`, `DupStrategy`), 8 (`DuplicatesDialog`); `serializeCollection`.
- Produces:
```ts
function ImportDialog(p: { open: boolean; onClose(): void; initialFile?: { name: string; text: string }; targetGroupId?: Id }): JSX.Element
function ExportDialog(p: { open: boolean; onClose(): void; groupId?: Id }): JSX.Element
function LibraryMenu(p: { onImport(): void; onExport(): void; onDuplicates(): void; onTrash(): void }): JSX.Element
```
ImportDialog: title "Import bookmarks". Button "Choose file…" (`accept=".html,.htm,.yaml,.yml,.json"`). Before a file: EmptyState title "No file chosen", helper "Export bookmarks from your browser as an HTML file, then choose it here." plus three lines: "Chrome, Edge, Brave: Bookmark manager ▸ ⋮ ▸ Export bookmarks" · "Firefox: Bookmarks ▸ Manage bookmarks ▸ Import and Backup ▸ Export Bookmarks to HTML" · "Safari: File ▸ Export ▸ Bookmarks". After a file: errors in `role="alert"`; otherwise a `role="status"` preview from `planImport`: "`added` links in `groups` folders · `skipped|merged` duplicates · `unsafe` unsafe links will be skipped" (recomputed when options change). Options: "Put into" select (default `New group “Imported 2026-12-05”`, then every group by path); "Duplicates" radio: Skip (default, `aria-description="Leave the existing link as it is"`), Merge (`"Add tags and missing details to the existing link"`), Keep both (`"Add a second copy"`). Button "Import" (disabled until a valid file) → one `store.edit(applyImport…)`, close, toast `Imported N links` with Undo.
ExportDialog: title "Export". Radio Format: "Browser bookmarks (HTML)", "Linkr YAML", "JSON". Scope (HTML only): "Whole library" / "Current group “<name>”" (shown when `groupId`). Note under the buttons: "Exported files are plain text, not encrypted." Button "Download" → `downloadText(exportFileName(...), text, mime)` with mimes `text/html`, `application/yaml`, `application/json`; YAML = `serializeCollection(collection)`.
LibraryMenu: `MenuButton` label "Library", items "Import bookmarks…", "Export…", "Find duplicates…", "Trash", each with a `title`. Import is disabled when read-only.
Welcome: "Import browser bookmarks" runs the same handler as "Start fresh", then App opens ImportDialog.

- [ ] **Step 1: Write failing tests:**
  - open Library menu → 4 menuitems in that order.
  - Import: upload Task 3 fixture via `userEvent.upload(input, new File([html], 'b.html', { type: 'text/html' }))` → status text contains `2 links` and `2 unsafe links will be skipped`; click Import → nav shows `Imported 2026-12-05` (fake date via `vi.setSystemTime`); toast `Imported 2 links`; Undo → that nav item gone.
  - Import with an invalid YAML file → `role=alert` contains `Not a valid Linkr file`, Import disabled.
  - Export HTML: spy `downloadText` (module mock) → called with `linkr-2026-12-05.html`, text starting `<!DOCTYPE NETSCAPE-Bookmark-file-1>`, `text/html`; Export JSON → `JSON.parse(text).version === 1`.
  - Welcome (no active source) → "Import browser bookmarks" enabled; clicking it shows dialog `Import bookmarks`.
- [ ] **Step 2:** Run `npx vitest run src/ui/importExport.test.tsx` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` → PASS.
- [ ] **Step 5:** Manual check: `npm run dev`; import a real Chrome and Firefox export of ~1–5k links; UI stays responsive, one Undo removes the import. Commit `feat(ui): add import, export and library menu`.

---

### Task 10: Drop and paste URLs or files onto groups; release

**Files:**
- Create: `src/import/drop.ts`, `src/import/drop.test.ts`, `src/ui/useExternalDrop.ts`, `src/ui/drop.test.tsx`
- Modify: `src/ui/GroupTree.tsx` (each group row is a drop target), `src/ui/LinkList.tsx` / `Shell.tsx` (main list is a drop target for the current group; window paste handler), `src/ui/theme/kit.css` (drop highlight), `package.json` (version)

**Interfaces:**
- Consumes: Task 6 `applyImport`, `importSourceTag`; Task 9 `ImportDialog` (`initialFile`, `targetGroupId`); `toast`.
- Produces:
```ts
type DropPayload = { kind: 'urls'; items: { url: string; title?: string }[] } | { kind: 'file'; name: string; text: string } | null
function acceptsDrop(types: readonly string[]): boolean      // 'Files' | 'text/uri-list' | 'text/x-moz-url' | 'text/plain'
async function readDrop(dt: DataTransfer): Promise<DropPayload>
function readPaste(text: string): DropPayload                // urls only
function useExternalDrop(groupId: Id | null, onFile: (f: { name: string; text: string }, groupId: Id) => void): {
  isOver: boolean; handlers: { onDragOver(e: DragEvent): void; onDragLeave(e: DragEvent): void; onDrop(e: DragEvent): void }
}
```
Rules: precedence Files (first file with `.html .htm .yaml .yml .json`; others ignored) → `text/x-moz-url` (lines alternate url, title) → `text/uri-list` (one url per line, skip `#` lines) → `text/plain` (each whitespace-separated token that `isSafeUrl` and starts with `http`). Unsafe URLs are dropped. URL drops/pastes on a group → one `store.edit(applyImport({root:{name:'',links,groups:[]},skipped:[],format:'html'}, {kind:'group',groupId}, 'skip'))` with source `importSourceTag('drop', now)`; toast `Added N links to <group>` plus ` · M already saved` when skipped > 0; titles default to the URL. File drops open `ImportDialog` with `initialFile` and `targetGroupId`. Drop target shows the highlight class and announces "Drop to add to <group>" via `aria-live`. Paste: `Ctrl/⌘+V` with focus outside text fields and a group selected → `readPaste(clipboardData.getData('text'))` → same as URL drop (the keyboard alternative to dropping). Read-only → drops and pastes ignored with toast "This file is read-only."

- [ ] **Step 1: Write failing tests:**
  - `readDrop` fake `DataTransfer` (`{ types, getData(t), files }`): `text/x-moz-url` = `https://a.com\nA\nhttps://b.com\nB` → 2 items with titles; `text/uri-list` = `#c\nhttps://a.com\njavascript:x` → `[{url:'https://a.com'}]`; files `[new File(['<!DOCTYPE NETSCAPE…'], 'b.html')]` → `{kind:'file', name:'b.html'}`; `text/plain` `see https://a.com now` → 1 url.
  - `readPaste('javascript:alert(1)')` → `null`.
  - UI: `fireEvent.drop(navRow('Games'), { dataTransfer })` with uri-list `https://new.example` → Games contains a link titled `https://new.example`; toast `Added 1 link to Games`; dropping a URL already saved → toast contains `1 already saved`, no new link.
  - dropping a `.html` file on `Games` opens `Import bookmarks` with Games preselected in "Put into".
  - paste `https://p.example` with Dev selected and focus on body → Dev gains it.
- [ ] **Step 2:** Run `npx vitest run src/import/drop.test.ts src/ui/drop.test.tsx` → FAIL.
- [ ] **Step 3:** Implement. Do not interfere with dnd-kit's internal drags (they use pointer events, not HTML5 drag events; check `acceptsDrop(e.dataTransfer.types)` before `preventDefault`).
- [ ] **Step 4:** Run `npm run check && npm run build` → both succeed.
- [ ] **Step 5:** Commit `feat(ui): add links by dropping or pasting urls and files`.
- [ ] **Step 6:** Bump `package.json` `version` to `0.2.0`; commit `chore: release 0.2.0`.

---

## Deferred (later plans)

Phase 3: search operators, smart collections, ⌘K palette, go-links, bookmarklet, keymap (the `Delete` key moves into the keymap there). Phase 4: theming, views D/B/C, auto-group by scope, PWA (share target).
