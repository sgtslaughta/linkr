# Linkr Phase 1 (Core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, deployable Linkr: load a `linkr.yaml` from IndexedDB, file, URL, GitHub or GitLab; browse nested groups; edit visually or as YAML with undo; drag to reorganize; open groups in tabs; autosave with conflict merge; optional encryption; offline icons; first-run screen; default theme Catalog Number.

**Architecture:** Client-only React SPA. The YAML file is canonical; it parses into a plain `Collection` tree held in a zustand store, edited through immer recipes whose inverse patches power undo. Storage adapters share one `load/save(baseVersion)` interface; a sync module does cache-first startup, debounced autosave, and 3-way merge on version conflicts.

**Tech Stack:** Vite, React 19, TypeScript (strict), Tailwind v4 (`@tailwindcss/vite`), zustand + immer, `yaml`, CodeMirror 6 via `@uiw/react-codemirror` + `@codemirror/lang-yaml`, `@dnd-kit/core` + `@dnd-kit/sortable`, `idb-keyval`, `simple-icons`, `lucide-react`, Vitest + Testing Library + jsdom + `fake-indexeddb`.

**Spec:** `docs/superpowers/specs/2026-12-05-linkr-design.md` (read §8–§12, §14, §17 before starting).

## Global Constraints

- Every source file under 500 lines. One responsibility per file.
- Conventional commits (`feat:`, `fix:`, `test:`, `chore:`, `ci:`), each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `npm run check` (typecheck + lint + test) must pass before every commit.
- No backend. No third-party scripts at runtime. Hash routing (`#/…`). Vite `base: './'` so subpath hosting works.
- Config file name `linkr.yaml`; top-level keys `version`, `settings`, `groups`, `trash`. `version: 1`.
- Link/Group fields exactly as spec §8. Unknown keys are preserved on save.
- IDs: `l_` + 8 lowercase base36 chars for links, `g_` + 8 for groups.
- Reject link URLs whose scheme is not `http:`, `https:`, `ftp:`, `mailto:`, `file:` (blocks `javascript:`, `data:`, `vbscript:`).
- Autosave debounce 2000 ms. `openTabsConfirmAbove` default 15. Icon service default `duckduckgo`.
- Encryption: PBKDF2-SHA256, 600000 iterations, 16-byte salt, AES-GCM 256, 12-byte IV. Envelope key `linkr-encrypted: 1`.
- Default theme Catalog Number: ground `#0E0E0E` (dark) / `#F7F7F5` (light), text `#F2F2F2` / `#111111`, tag hues `#E4002B #00A3E0 #FFC72C #00B140`, fonts Manrope + JetBrains Mono (self-hosted via `@fontsource`), square corners. Reference: `docs/design/themes/catalog-number.html`.
- Accessibility: every action reachable by keyboard; drag and drop has a "Move to…" alternative.

## Review Focus

1. Hand-edited YAML with duplicate ids, missing ids or duplicate shortnames → loads; ids reassigned, duplicate shortnames reported as issues, never a crash. (Task 3)
2. Invalid YAML typed in the editor → error shown under the editor, store unchanged, nothing saved. (Task 14)
3. Offline or remote failing (401/403/404/network) at startup → cached copy shown, status shows the reason, nothing overwritten. (Task 11)
4. Wrong passphrase → "Wrong passphrase" error, no save attempted, cache untouched. (Tasks 7, 11)
5. Popup blocker stops tab opening → one-time guide shown instead of silent failure. (Task 16)

---

## File Map

```
src/model/types.ts       Collection/Group/Link/Settings types + defaults
src/model/ids.ts         newId()
src/model/url.ts         isSafeUrl(), hostOf()
src/model/yaml.ts        parseCollection(), serializeCollection()
src/model/tree.ts        pure tree operations
src/model/merge.ts       merge3(), applyChoices()
src/store/library.ts     zustand store, edit/undo/redo
src/crypto/crypto.ts     encrypt/decrypt/isEncrypted
src/storage/types.ts     StorageAdapter, StorageError, SourceConfig
src/storage/local.ts     idb + url + file adapters
src/storage/github.ts    gist + repo-file adapters
src/storage/gitlab.ts    snippet + repo-file adapters
src/storage/registry.ts  createAdapter()
src/storage/sources.ts   saved sources, tokens, cache (idb-keyval)
src/storage/sync.ts      startup, autosave, conflict merge
src/icons/resolve.ts     resolveIcon()
src/icons/LinkIcon.tsx
src/ui/theme.css         Catalog Number tokens
src/ui/Shell.tsx, GroupTree.tsx, LinkList.tsx, DetailPanel.tsx, TopBar.tsx
src/ui/LinkForm.tsx, GroupForm.tsx, YamlEditor.tsx, MoveToMenu.tsx
src/ui/Welcome.tsx, SourceDialog.tsx, PassphraseDialog.tsx, ConflictDialog.tsx
src/ui/openTabs.ts
src/sample.ts            sample collection (labeled sample)
Tests: next to each file as *.test.ts(x)
```

---

### Task 1: Scaffold, tooling, CI

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/App.test.tsx`, `src/test-setup.ts`, `.github/workflows/ci.yml`, `.gitlab-ci.yml`, `README.md`

**Interfaces:** Produces npm scripts `dev`, `build`, `test`, `lint`, `typecheck`, `check` (= typecheck && lint && test).

- [ ] **Step 1:** `npm create vite@latest . -- --template react-ts` (keep existing files), then install deps listed in Tech Stack plus `@fontsource/manrope @fontsource/jetbrains-mono` and dev deps `vitest jsdom @testing-library/react @testing-library/jest-dom fake-indexeddb`.
- [ ] **Step 2:** `vite.config.ts`: plugins `react()`, `tailwindcss()`; `base: './'`; `test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'] }`. `src/test-setup.ts` imports `@testing-library/jest-dom/vitest` and `fake-indexeddb/auto`. `tsconfig` strict.
- [ ] **Step 3: Write failing test** `src/App.test.tsx`: `render(<App />)`; `expect(screen.getByText('Linkr')).toBeInTheDocument()`.
- [ ] **Step 4:** Run `npx vitest run src/App.test.tsx` → FAIL. Make `App` render `<h1>Linkr</h1>`. Run → PASS.
- [ ] **Step 5:** CI `.github/workflows/ci.yml`: on push/PR, Node 22, `npm ci`, `npm run check`, `npm run build`; on `main` push also deploy `dist/` with `actions/upload-pages-artifact` + `actions/deploy-pages`. `.gitlab-ci.yml`: `test` job (`npm ci && npm run check`) and `pages` job (build, copy `dist` to `public`, artifact `public`, only on main).
- [ ] **Step 6:** README: one paragraph what Linkr is; dev commands; "Self-hosting: give Linkr its own origin; on a shared github.io account keep other Pages sites free of third-party scripts."
- [ ] **Step 7:** `npm run check && npm run build` → both succeed. Commit `chore: scaffold vite react app with tests and ci`.

---

### Task 2: Model types, ids, URL safety

**Files:** Create `src/model/types.ts`, `src/model/ids.ts`, `src/model/url.ts`, `src/model/url.test.ts`, `src/model/ids.test.ts`

**Interfaces — Produces:**
```ts
type Id = string; type SortKey = 'manual'|'title'|'added'|'updated'|'domain'
interface Link { id: Id; url: string; title: string; short?: string; desc?: string; notes?: string; tags?: string[]; type?: string; icon?: string; color?: string|null; pinned?: boolean; archived?: boolean; preview?: string|null; source?: string; added: string; updated: string; [k: string]: unknown }
interface Group { id: Id; name: string; icon?: string; color?: string; desc?: string; view?: string; sort?: SortKey; added: string; updated: string; links: Link[]; groups: Group[]; [k: string]: unknown }
interface TypeDef { id: string; name: string; icon?: string; color?: string; domains?: string[] }
interface Settings { openTabsConfirmAbove: number; autosave: boolean; iconService: 'duckduckgo'|'google'|'none'; types: TypeDef[]; tags: Record<string,{color?: string}>; shortcuts: Record<string,string>; theme: Record<string,unknown>; smart: {id: string; name: string; query: string}[]; [k: string]: unknown }
interface TrashEntry { item: Link|Group; from: Id; deleted: string }
interface Collection { version: number; settings: Settings; groups: Group[]; trash: TrashEntry[]; [k: string]: unknown }
const DEFAULT_SETTINGS: Settings  // openTabsConfirmAbove 15, autosave true, iconService 'duckduckgo', rest empty
function emptyCollection(): Collection
function newId(kind: 'link'|'group'): Id            // ids.ts
function isSafeUrl(url: string): boolean             // url.ts
function hostOf(url: string): string                 // lowercase host without leading "www."; '' if invalid
```

- [ ] **Step 1: Failing tests:** `newId('link')` matches `/^l_[0-9a-z]{8}$/`, `newId('group')` matches `/^g_[0-9a-z]{8}$/`, 1000 calls give 1000 unique values. `isSafeUrl`: true for `https://a.com`, `http://a.com`, `mailto:x@y.z`; false for `javascript:alert(1)`, ` JavaScript:alert(1)`, `data:text/html,x`, `vbscript:x`, `not a url`. `hostOf('https://WWW.GitHub.com/x')` → `'github.com'`; `hostOf('nope')` → `''`.
- [ ] **Step 2:** Run → FAIL. Implement (ids via `crypto.getRandomValues`; URL checks via `new URL()` after trim). Run → PASS.
- [ ] **Step 3:** Commit `feat(model): add collection types, ids and url safety`.

---

### Task 3: YAML parse, validate, serialize

**Files:** Create `src/model/yaml.ts`, `src/model/yaml.test.ts`

**Interfaces:**
- Consumes: Task 2 types, `newId`, `isSafeUrl`.
- Produces:
```ts
interface Issue { path: string; message: string }
type ParseResult = { ok: true; collection: Collection; issues: Issue[]; readOnly: boolean } | { ok: false; error: string }
function parseCollection(text: string): ParseResult
function serializeCollection(c: Collection): string
```

Rules: YAML syntax error → `ok:false` with the parser message incl. line. Missing `settings` keys filled from `DEFAULT_SETTINGS`. Missing `groups`/`links`/`trash` → `[]`. Missing or duplicate id → new id + issue. Missing `added`/`updated` → now (ISO). Link with unsafe url → dropped + issue `Unsafe URL removed`. Duplicate `short` → kept, issue `Duplicate shortname "x"`. `version` > 1 → `readOnly: true`. Unknown keys kept. Serialize with `yaml` `stringify` (lineWidth 0), key order `version, settings, groups, trash`.

- [ ] **Step 1: Failing tests:**
  - `parseCollection('')` → ok, empty groups, settings equal `DEFAULT_SETTINGS`.
  - `'groups: [ {name: A'` → `ok:false`, error contains `line`.
  - group with two links both `id: x` → second id differs, one issue.
  - link `url: javascript:alert(1)` → link removed, issue message `Unsafe URL removed`.
  - two links `short: gh` → both kept, issue `Duplicate shortname "gh"`.
  - `version: 2` → `readOnly: true`.
  - group with `custom: 7` → `serializeCollection(parse(...))` contains `custom: 7`.
  - round trip: `parse(serialize(c))` deep-equals `c` for the sample collection (Task 13 adds `src/sample.ts`; for now inline a 2-group fixture).
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Commit `feat(model): parse and serialize linkr.yaml with validation`.

---

### Task 4: Tree operations

**Files:** Create `src/model/tree.ts`, `src/model/tree.test.ts`

**Interfaces — Produces** (all mutate a draft in place; used inside immer recipes):
```ts
function findGroup(c: Collection, id: Id): Group | undefined
function findLink(c: Collection, id: Id): { link: Link; group: Group } | undefined
function parentOf(c: Collection, groupId: Id): Group | null   // null = top level
function addLink(c: Collection, groupId: Id, link: Omit<Link,'id'|'added'|'updated'>): Id
function updateLink(c: Collection, id: Id, patch: Partial<Link>): void   // bumps updated
function addGroup(c: Collection, parentId: Id | null, name: string): Id
function updateGroup(c: Collection, id: Id, patch: Partial<Group>): void
function moveLink(c: Collection, id: Id, toGroupId: Id, index: number): void
function moveGroup(c: Collection, id: Id, toParentId: Id | null, index: number): void  // throws if moving into own descendant
function removeItem(c: Collection, id: Id): void   // phase 1: hard delete (trash is phase 2)
function collectLinks(g: Group, recursive: boolean): Link[]   // depth-first, display order, skips archived
```

- [ ] **Step 1: Failing tests:** add→find round trip; `updateLink` changes `updated`; `moveLink` to index 0 of another group; `moveGroup` into own child throws `Cannot move a group into itself`; `collectLinks(dev, true)` on fixture Dev{a, Rust{b, c(archived)}, d} returns `[a, d, b]` (own links first, then subgroups in order).
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(model): add tree operations`.

---

### Task 5: Store with undo/redo

**Files:** Create `src/store/library.ts`, `src/store/library.test.ts`

**Interfaces:**
- Consumes: Collection, tree ops.
- Produces:
```ts
type SaveStatus = 'idle'|'saving'|'saved'|'offline'|'conflict'|'error'|'locked'
interface LibraryState {
  collection: Collection; readOnly: boolean; rev: number          // rev++ on every edit/undo/redo
  selection: { groupId: Id | null; linkId: Id | null }
  status: SaveStatus; statusMessage: string
  load(c: Collection, readOnly?: boolean): void                    // clears history, rev unchanged
  edit(recipe: (draft: Collection) => void): void                  // no-op when readOnly
  undo(): void; redo(): void; canUndo: boolean; canRedo: boolean
  select(sel: Partial<LibraryState['selection']>): void
  setStatus(s: SaveStatus, message?: string): void
}
const useLibrary: UseBoundStore<StoreApi<LibraryState>>
```
Use immer `enablePatches()` + `produceWithPatches`; history stacks of `{patches, inverse}`, cap 200; `edit` clears redo.

- [ ] **Step 1: Failing tests:** edit adds group → undo removes it → redo restores; `rev` increments 3 times; edit when `readOnly` changes nothing; 201 edits → only 200 undos possible.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(store): add library store with undo and redo`.

---

### Task 6: Three-way merge

**Files:** Create `src/model/merge.ts`, `src/model/merge.test.ts`

**Interfaces — Produces:**
```ts
interface Conflict { key: string; id: Id; kind: 'field'|'delete-edit'; field?: string; mine: unknown; theirs: unknown }
function merge3(base: Collection, mine: Collection, theirs: Collection): { merged: Collection; conflicts: Conflict[] }
function applyChoices(merged: Collection, conflicts: Conflict[], choices: Record<string, 'mine'|'theirs'>): Collection
```

Algorithm (spec §9 merge rules):
1. Flatten each tree to `Map<id, {kind, parent, fields}>` (fields = everything except `links`/`groups`) plus per-parent child order arrays.
2. For each id in union: in all three → per field: if only one side changed vs base take it; both changed to different values → `field` conflict (merged keeps mine). Parent (move) merges the same way as a field but never conflicts: if both moved, mine wins.
3. Deleted on one side, unchanged on the other → delete. Deleted on one side, edited on the other → `delete-edit` conflict (merged keeps the item).
4. New on one side → add. A group deleted by one side while the other added children to it → keep the group (no conflict, spec says flag: add an issue-like conflict of kind `delete-edit`).
5. Child order per parent: if only one side reordered vs base, use that order; if both, use mine then append theirs' ids not present. Drop ids no longer present. Ids in `theirs.trash`/`mine.trash` (tombstones) are never re-added.
6. Settings: merge per top-level key as fields with id `settings`.
`Conflict.key` = `${id}:${field ?? kind}`.

- [ ] **Step 1: Failing tests** (fixture base with group G{l1,l2}):
  - mine edits l1.title, theirs edits l2.title → both applied, 0 conflicts.
  - both edit l1.title differently → 1 `field` conflict, merged title = mine; `applyChoices(..., {[key]:'theirs'})` → theirs title.
  - mine moves l1 to new group H, theirs edits l1.desc → l1 in H with new desc, 0 conflicts.
  - mine deletes l1, theirs edits l1 → `delete-edit` conflict, l1 still present.
  - mine deletes G, theirs adds l3 to G → G kept with l3.
  - theirs reorders G to [l2,l1], mine unchanged → order [l2,l1].
  - both add different links to G → both present, mine's first.
- [ ] **Step 2:** Run → FAIL. Implement (≤ ~250 lines; split helpers into `merge-flatten.ts` if larger). Run → PASS. Commit `feat(model): add three-way merge by id`.

---

### Task 7: Encryption

**Files:** Create `src/crypto/crypto.ts`, `src/crypto/crypto.test.ts` (first line `// @vitest-environment node`)

**Interfaces — Produces:**
```ts
interface Envelope { 'linkr-encrypted': 1; kdf: 'PBKDF2-SHA256'; iterations: number; salt: string; iv: string; ciphertext: string } // base64 fields
function isEncrypted(text: string): boolean            // parses YAML/JSON, checks 'linkr-encrypted' === 1
async function encrypt(plain: string, passphrase: string): Promise<string>   // returns YAML of Envelope
async function decrypt(text: string, passphrase: string): Promise<string>    // throws Error('Wrong passphrase') on failure
```
- [ ] **Step 1: Failing tests:** encrypt→decrypt round trip; `isEncrypted(await encrypt(...))` true, `isEncrypted('groups: []')` false; decrypt with wrong passphrase rejects with `Wrong passphrase`; two encryptions of same text differ (fresh salt/IV); envelope `iterations` = 600000.
- [ ] **Step 2:** Run → FAIL. Implement with `crypto.subtle` (PBKDF2 → AES-GCM 256). Run → PASS. Commit `feat(crypto): add passphrase encryption envelope`.

---

### Task 8: Storage interface and local adapters

**Files:** Create `src/storage/types.ts`, `src/storage/local.ts`, `src/storage/local.test.ts`

**Interfaces — Produces:**
```ts
interface Loaded { text: string; version: string | null }
interface StorageAdapter { label: string; canWrite: boolean; load(): Promise<Loaded>; save(text: string, baseVersion: string | null): Promise<{ version: string | null }> }
type StorageErrorCode = 'auth'|'not-found'|'network'|'conflict'|'readonly'|'unsupported'
class StorageError extends Error { constructor(public code: StorageErrorCode, message: string) }
type SourceConfig =
 | { id: string; name: string; kind: 'idb'; encrypted?: boolean }
 | { id: string; name: string; kind: 'file'; encrypted?: boolean }
 | { id: string; name: string; kind: 'url'; url: string; encrypted?: boolean }
 | { id: string; name: string; kind: 'gist'; gistId: string; encrypted?: boolean }
 | { id: string; name: string; kind: 'github-file'; owner: string; repo: string; path: string; branch: string; encrypted?: boolean }
 | { id: string; name: string; kind: 'gitlab-snippet'; host: string; snippetId: string; encrypted?: boolean }
 | { id: string; name: string; kind: 'gitlab-file'; host: string; projectId: string; path: string; branch: string; encrypted?: boolean }
function idbAdapter(sourceId: string): StorageAdapter      // idb-keyval key `doc:${sourceId}`, version = counter string
function urlAdapter(url: string): StorageAdapter           // fetch GET; canWrite false; save throws StorageError('readonly')
function fileAdapter(handle: FileSystemFileHandle | null): StorageAdapter  // null → save triggers download of linkr.yaml; load throws 'unsupported' (UI uses <input type=file>)
```
- [ ] **Step 1: Failing tests:** idb save→load round trip; idb save with stale baseVersion throws code `conflict`; url adapter maps fetch 404 → `not-found`, fetch rejection → `network` (mock `fetch` with `vi.stubGlobal`); url save throws `readonly`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(storage): add adapter interface and local adapters`.

---

### Task 9: GitHub adapters

**Files:** Create `src/storage/github.ts`, `src/storage/github.test.ts`

**Interfaces — Produces:**
```ts
function gistAdapter(gistId: string, token: string): StorageAdapter      // file 'linkr.yaml'; version = history[0].version
async function createGist(token: string, text: string): Promise<string>  // POST /gists public:false → id
function githubFileAdapter(cfg: { owner: string; repo: string; path: string; branch: string }, token: string): StorageAdapter // version = blob sha
```
API: base `https://api.github.com`, headers `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`. Gist save: GET first; if `history[0].version !== baseVersion` throw `conflict` (`// ponytail: check-then-write race window; gists have no If-Match`), else PATCH `/gists/{id}` `{files:{'linkr.yaml':{content}}}`. Repo file: GET `/repos/{o}/{r}/contents/{path}?ref={branch}` (base64 content); PUT with `{message:'chore: update linkr.yaml', content: base64, sha: baseVersion, branch}`; 409/422 → `conflict`. 401/403 → `auth`, 404 → `not-found`, fetch reject → `network`. Base64 must handle UTF-8 (use `TextEncoder`).
- [ ] **Step 1: Failing tests** (mock fetch): gist load returns content + version; gist save with stale version throws `conflict` and makes no PATCH; repo save sends `sha`; 409 → `conflict`; 401 → `auth`; content `"Café ☕"` round-trips through base64.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(storage): add github gist and repo file adapters`.

---

### Task 10: GitLab adapters

**Files:** Create `src/storage/gitlab.ts`, `src/storage/gitlab.test.ts`

**Interfaces — Produces:**
```ts
function gitlabSnippetAdapter(host: string, snippetId: string, token: string): StorageAdapter  // version = snippet updated_at
async function createSnippet(host: string, token: string, text: string): Promise<string>  // POST /api/v4/snippets visibility 'private', file linkr.yaml
function gitlabFileAdapter(cfg: { host: string; projectId: string; path: string; branch: string }, token: string): StorageAdapter  // version = last_commit_id
```
API: `${host}/api/v4`, header `PRIVATE-TOKEN`. Snippet: GET `/snippets/{id}` (meta) + `/snippets/{id}/files/main/linkr.yaml/raw`; save = check `updated_at` then PUT `/snippets/{id}` `{files:[{action:'update', file_path:'linkr.yaml', content}]}` (same ponytail race note). Repo file: GET `/projects/{id}/repository/files/{encodeURIComponent(path)}?ref={branch}`; PUT with `{branch, content, commit_message:'chore: update linkr.yaml', last_commit_id: baseVersion}`; 400 mentioning "changed" → `conflict`. Same error mapping as Task 9.
- [ ] **Step 1: Failing tests** mirroring Task 9 (load, stale version → `conflict`, 401 → `auth`, PUT body contains `last_commit_id`).
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(storage): add gitlab snippet and repo file adapters`.

---

### Task 11: Sources, tokens, cache, sync

**Files:** Create `src/storage/registry.ts`, `src/storage/sources.ts`, `src/storage/sync.ts`, `src/storage/sync.test.ts`

**Interfaces:**
- Consumes: adapters (Tasks 8–10), crypto (7), yaml (3), merge (6), store (5).
- Produces:
```ts
// registry.ts
function createAdapter(cfg: SourceConfig, token: string | null): StorageAdapter
// sources.ts (idb-keyval keys: 'sources', 'activeSource', `token:${id}`, `cache:${id}`)
function listSources(): Promise<SourceConfig[]>; function saveSource(s: SourceConfig): Promise<void>; function removeSource(id: string): Promise<void>
function getActive(): Promise<string | null>; function setActive(id: string): Promise<void>
function getToken(id: string, passphrase?: string): Promise<string | null>   // decrypts when stored encrypted
function setToken(id: string, token: string, passphrase?: string): Promise<void>
function readCache(id: string): Promise<{ text: string; version: string | null } | null>; function writeCache(id: string, text: string, version: string | null): Promise<void>
// sync.ts
function openSource(cfg: SourceConfig, passphrase?: string): Promise<void>   // cache-first, then refresh
function scheduleSave(): void            // debounced 2000 ms; subscribe to store.rev in App
function saveNow(): Promise<void>
function resolveConflicts(choices: Record<string,'mine'|'theirs'>): Promise<void>
function getPendingConflicts(): Conflict[]
```
Behaviour:
- `openSource`: read cache → if present, decrypt if needed, `parseCollection`, `store.load`; then `adapter.load()` → if version differs from cached, load it, write cache, remember it as `base`. On `StorageError` keep cached copy and `setStatus('offline'|'error', message)` (`auth` → "Token rejected — check it in Sources"). Encrypted without passphrase → `setStatus('locked')`.
- `saveNow`: serialize → encrypt if `cfg.encrypted` → `adapter.save(text, baseVersion)` → write cache → status `saved`. On `conflict`: load remote, `merge3(base, current, remote)`; no conflicts → `store.load(merged)` and save again with remote version; conflicts → status `conflict`, keep them for `ConflictDialog`. Read-only collections never save. `network` → status `offline`, retry on `window` `online` event.
- [ ] **Step 1: Failing tests** (fake adapter object, fake-indexeddb): cache shown before remote resolves; remote 401 keeps cache and status `error` with message containing "Token"; save conflict with non-overlapping edits auto-merges and saves (adapter `save` called twice); overlapping edit → status `conflict`, `getPendingConflicts()` length 1; wrong passphrase → status `locked` with message `Wrong passphrase`, adapter `save` never called; 3 edits within 2000 ms → one save (use `vi.useFakeTimers()`).
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(storage): add sources, cache and sync with merge`.

---

### Task 12: Icons

**Files:** Create `src/icons/resolve.ts`, `src/icons/resolve.test.ts`, `src/icons/LinkIcon.tsx`

**Interfaces — Produces:**
```ts
type IconSpec =
 | { kind: 'emoji'; value: string } | { kind: 'lucide'; name: string } | { kind: 'brand'; path: string; hex: string; title: string }
 | { kind: 'img'; src: string; fallback: IconSpec } | { kind: 'letter'; letter: string; color: string }
function resolveIcon(link: Link, iconService: Settings['iconService'], online: boolean): IconSpec
function LinkIcon(props: { link: Link; size?: number }): JSX.Element   // reads iconService from store; img onError → fallback
```
Order (spec §11): explicit `icon` (`lucide:x`, `simple:x`, emoji, URL/data URI) → brand by domain → favicon img (`https://{host}/favicon.ico`, fallback service URL: duckduckgo `https://icons.duckduckgo.com/ip3/{host}.ico`, google `https://www.google.com/s2/favicons?domain={host}&sz=64`) when online or service `none` skipped → letter. Brand match: slug = first label of `hostOf` with non-alphanumerics removed (`github.com`→`github`, `doc.rust-lang.org`→ try `rust-lang`→`rustlang`, then each label); look up in a lazy-loaded map from `simple-icons` (`import('simple-icons')`, key = `slug`). Letter color = hash of host into the 4 tag hues.
- [ ] **Step 1: Failing tests:** `icon:'simple:github'` → brand; no icon + `github.com` → brand title `GitHub`; unknown host online → img with fallback letter; offline unknown host → letter; `icon:'🎮'` → emoji; same host → same letter color.
- [ ] **Step 2:** Run → FAIL. Implement (resolve must be sync: preload the brand map once in `main.tsx` before first render; tests await `loadBrands()` exported from resolve.ts). Run → PASS. Commit `feat(icons): resolve offline-first link icons`.

---

### Task 13: Shell UI in the Catalog Number theme

**Files:** Create `src/ui/theme.css`, `src/ui/Shell.tsx`, `src/ui/TopBar.tsx`, `src/ui/GroupTree.tsx`, `src/ui/LinkList.tsx`, `src/ui/DetailPanel.tsx`, `src/sample.ts`, `src/ui/Shell.test.tsx`; Modify `src/App.tsx`

**Interfaces:**
- Consumes: store, tree ops, LinkIcon.
- Produces: `SAMPLE: Collection` (groups Pinned, Dev{Rust, Frontend, Infra}, Games, Reading, Work; the 10 Dev links from `docs/design/themes/catalog-number.html`; settings.tags colours for dev/rust, dev/frontend, reference, work). `<Shell />` layout: nav 240px | main | detail 360px (detail hidden < 1100px, nav becomes a drawer < 768px).
- Visual reference: `docs/design/themes/catalog-number.html` (match it). Tokens as CSS variables in `theme.css` with `[data-mode=light]` and `[data-mode=dark]`; mode follows `prefers-color-scheme`. Catalog number shown as `LR-` + `short.toUpperCase()` (no short → no number). Theme the browser surfaces: `::selection`, focus ring (2px `#00A3E0`), scrollbars.
- [ ] **Step 1: Failing tests:** with SAMPLE loaded: nav shows `Dev`; clicking `Dev` lists `Rust std docs`; row shows `LR-RS`; clicking the row shows detail with `doc.rust-lang.org`; keyboard `j`/`k` moves selection; archived links hidden.
- [ ] **Step 2:** Run → FAIL. Implement components. Run → PASS.
- [ ] **Step 3:** `npm run dev`, open the app, compare against the reference at 1440×900 and 390×844; fix mismatches. Commit `feat(ui): add catalog number shell with nav, list and detail`.

---

### Task 14: Editing — forms and YAML editor

**Files:** Create `src/ui/LinkForm.tsx`, `src/ui/GroupForm.tsx`, `src/ui/YamlEditor.tsx`, `src/ui/editing.test.tsx`; Modify `Shell.tsx`, `TopBar.tsx`, `DetailPanel.tsx`

**Interfaces — Produces:** `<LinkForm linkId|groupId />` (fields: url, title, short, desc, notes, tags comma list, type, icon, pinned, archived); `<GroupForm />` (name, icon, color, desc); `<YamlEditor />` toggled by a top-bar "YAML" button, shown side by side with the list.
Rules: forms call `store.edit` with tree ops; URL field rejects unsafe URLs with message `Only http, https, ftp, mailto and file links are allowed`; duplicate short shows `Shortname "x" is already used by <title>`. YAML editor: text = `serializeCollection(store.collection)` (refreshes when `rev` changes and editor not focused); on change debounce 400 ms → `parseCollection` → ok: `store.edit(d => replace d with parsed)` (one undo step); not ok: show error under editor, store unchanged. ⌘Z / Ctrl+Z → undo, ⇧⌘Z / Ctrl+Y → redo when focus is not in a text field.
- [ ] **Step 1: Failing tests:** add link via form appears in list; `javascript:` url shows error and adds nothing; editing YAML `name: Dev` → `name: Code` renames the nav item; invalid YAML shows an error containing `line` and the nav is unchanged; Ctrl+Z after rename restores `Dev`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add link and group forms and live yaml editor`.

---

### Task 15: Drag and drop + Move to…

**Files:** Create `src/ui/MoveToMenu.tsx`, `src/ui/dnd.test.tsx`; Modify `LinkList.tsx`, `GroupTree.tsx`

**Interfaces:** Consumes `moveLink`, `moveGroup`. Rows sortable with `@dnd-kit/sortable` (keyboard sensor enabled); dropping a link on a nav group moves it there (end of list); groups sortable within the tree and droppable onto another group. Sorting other than `manual` disables row dragging. `<MoveToMenu itemId />`: searchable list of groups; Enter moves. Long-press (500 ms) on touch opens it.
- [ ] **Step 1: Failing tests** (test the handlers, not pointer physics): `onDragEnd({active:{id:l1}, over:{id:'group:g2'}})` moves l1 to g2; reorder within list updates order; MoveToMenu selecting `Games` moves the selected link; moving a group into its child shows the error toast `Cannot move a group into itself`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add drag and drop and move-to menu`.

---

### Task 16: Open group in tabs

**Files:** Create `src/ui/openTabs.ts`, `src/ui/openTabs.test.ts`; Modify `Shell.tsx` (button "Open all N in tabs", key `o`)

**Interfaces — Produces:** `function openTabs(urls: string[], confirmAbove: number, confirmFn: (n: number) => boolean): 'opened' | 'cancelled' | 'blocked'`. Opens with `window.open(url, '_blank', 'noopener')` in order; if any call returns `null` → `'blocked'`. Shell shows a one-time dialog on `'blocked'` (remembered in localStorage `linkr:popup-guide-shown`): "Your browser blocked some tabs. Allow pop-ups for this site, then try again." with browser-specific one-liners for Chrome/Edge, Firefox, Safari. Uses `collectLinks(group, true)`.
- [ ] **Step 1: Failing tests:** 3 urls → 3 `window.open` calls in order; 16 urls with confirmAbove 15 and confirm false → `'cancelled'`, 0 calls; second `window.open` returns null → `'blocked'`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): open a group and its subgroups in tabs`.

---

### Task 17: First run, sources, passphrase, conflicts, status

**Files:** Create `src/ui/Welcome.tsx`, `src/ui/SourceDialog.tsx`, `src/ui/PassphraseDialog.tsx`, `src/ui/ConflictDialog.tsx`, `src/ui/SaveStatus.tsx`, `src/ui/flows.test.tsx`; Modify `App.tsx`, `TopBar.tsx`

**Interfaces:** Consumes everything in `sources.ts`/`sync.ts`.
- `App`: on start `getActive()`; none → `<Welcome />` (with SAMPLE shown behind it); else `openSource`. Subscribes to `rev` → `scheduleSave()`.
- `Welcome` four actions (spec §12 First run): **Start fresh** (idb source, empty collection), **Connect GitHub Gist** (token field + "Create new secret Gist" or existing Gist id → `createGist`/`gistAdapter`), **Open URL or file** (URL field, or `<input type=file accept=.yaml,.yml>`; with File System Access use `showOpenFilePicker`), **Import browser bookmarks** (disabled with "Coming in the next update" — phase 2). Gist copy under the token field: "Secret Gists are unlisted, not private: anyone with the link can read them. Turn on encryption to keep links private."
- `SourceDialog` (top bar "Sources"): list/add/remove/switch sources incl. GitHub repo file and GitLab snippet/file forms; "Save to…" picks a target and calls `saveNow` against it; toggle "Encrypt this source" (asks passphrase twice); warns before first unencrypted save to a `github-file` in a public repo (check `GET /repos/{o}/{r}` `private === false`): "This repo is public. Anyone can read your bookmarks. Encrypt first?".
- `PassphraseDialog` when status `locked`; Passphrase kept in memory only; if "Remember on this device" is ticked, store it in idb `pass:${id}`. Copy: "If you lose this passphrase, your bookmarks cannot be recovered."
- `ConflictDialog` when status `conflict`: list each conflict (item title, field, mine vs theirs) with Mine/Theirs radio, buttons "Keep all mine", "Take all theirs", "Apply" → `resolveConflicts`.
- `SaveStatus` chip: Saved · <source name> | Saving… | Offline — will retry | Conflict — review | Error — <message> | Locked.
- [ ] **Step 1: Failing tests:** no active source → Welcome visible; "Start fresh" → empty library, status saved after 2 s (fake timers); status `conflict` opens ConflictDialog and "Keep all mine" calls `resolveConflicts` with all `'mine'`; status `locked` shows passphrase field; read-only collection shows banner "This file was made by a newer Linkr. Read-only."
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Manual check with `npm run dev`: create a real secret Gist with a test token, edit, reload page (cache appears instantly), edit the Gist on github.com, edit locally → auto-merge. Commit `feat(ui): add first run, sources, passphrase and conflict flows`.
- [ ] **Step 4:** `npm run check && npm run build`; bump `package.json` version to `0.1.0`; commit `chore: release 0.1.0`.

---

## Deferred to later plans (from spec §16)

Phase 2: import/export + dedup + trash + dropping URLs/tabs/bookmark files onto groups. Phase 3: search operators, smart collections, ⌘K palette, go-links, bookmarklet, keyboard map. Phase 4: theme system (all 4 built-ins, light/dark, overrides, slots), views D/B/C, auto-group, PWA/service worker icon caching.
