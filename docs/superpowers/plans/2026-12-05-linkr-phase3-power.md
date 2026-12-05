# Linkr Phase 3 (Search, Palette, Go-links, Capture, Keymap) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any link within a keystroke or two: operator search with filter chips and smart collections, a ⌘K palette, `lr gh` go-links from the address bar, a bookmarklet that captures the current page, and a rebindable keyboard map with a help overlay.

**Architecture:** One query language (`search/query.ts`) feeds one engine (`search/engine.ts`: MiniSearch fuzzy text + operator filters), used by the search view, smart collections, the palette and go-link fallback. A tiny hash/query router (`app/route.ts`) handles `?go=`, `#/go`, `#/add`, `#/setup`. A keymap module (`keys/`) owns every shortcut; defaults are overlaid by `settings.shortcuts`.

**Tech Stack:** As Phase 1/2, plus `minisearch` (spec §7). Verify its API with context7 before use (`new MiniSearch({ fields, storeFields, extractField, searchOptions })`, `addAll`, `search`).

**Spec:** `docs/superpowers/specs/2026-12-05-linkr-design.md` (read §8 `settings.types`/`shortcuts`/`smart`, §9 "Go-links / capture with no ready source", §12 "Search & filter", "Trash & archived", "⌘K palette", "Go-links", "Bookmarklet capture", "Keyboard", §14, §17). Prior plans: `…/plans/2026-12-05-linkr-phase1-core.md`, `…/plans/2026-12-05-linkr-phase2-import-trash.md` (their Interfaces blocks are assumed landed).

## Waves

Start after Phase 2 is merged. Same-wave tasks are independent and can run in parallel worktrees branched from the merged previous wave.

| Wave | Tasks | Notes |
|---|---|---|
| 1 | 1 Type detection · 2 Query parser · 3 Keymap core · 4 Router + go resolver | Pure modules, no shared files. |
| 2 | 5 Search engine · 6 Bookmarklet + Add page | 5 needs 1+2; 6 needs 4. |
| 3 | 7 Search UI + smart collections · 8 ⌘K palette | 7 needs 5; 8 needs 3+5. Both touch `Shell.tsx`: merge 7 first, then rebase 8. |
| 4 | 9 Go-links (boot, setup, OpenSearch) · 10 Keyboard map wiring + help + rebinding | 9 needs 4, 6, 8; 10 needs 3, 8. 9 edits `main.tsx`/`App.tsx`/`SetupPage.tsx`, 10 edits `Shell.tsx`; parallel is fine. Release step runs after both merge. |

## Global Constraints

- Every source file under 500 lines; one responsibility per file. Keep `Shell.tsx` < 300 lines by moving logic into hooks (`useShellKeys.ts`, `useSearchView.ts`).
- Conventional commits, each body ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Semantic versioning: this phase ends at `0.3.0`.
- `npm run check` passes before every commit; CI runs `npm run check` and `npm run build`.
- No backend, no third-party scripts. Only new dependency: `minisearch`.
- Operators exactly (spec §12): `tag:` `type:` `domain:` `in:` `is:pinned|archived` `added:` `updated:` with `>`/`<`, absolute dates (`YYYY-MM-DD`) or relative (`30d`; units `d`, `w`=7d, `m`=30d, `y`=365d). Tags are hierarchical by `/`: `tag:dev` matches `dev` and `dev/rust`.
- Trash never appears in search, palette, smart collections or go-links. Archived links are hidden from views, the palette, smart collections, go-links and open-in-tabs unless the query has `is:archived`.
- Shortname (`short`) exact match (case-insensitive, trimmed) ranks first in search and palette, and is the only thing a go-link redirects on.
- Go-links: user types `lr gh` in the address bar. Static site → the search-engine URL is `<app URL>?go=%s`; `#/go?q=%s` (spec route) is accepted too. Uses the active source's cached copy; no source → Welcome, locked → passphrase, then continue to the destination.
- Default shortcuts: palette `mod+k`, search `/`, next `j`, prev `k`, open `enter`, openGroup `o`, edit `e`, trash `delete`, help `?`, undo `mod+z`, redo `mod+shift+z ctrl+y`. `mod` = ⌘ on Apple platforms, Ctrl elsewhere. All rebindable; `settings.shortcuts` stores only overrides.
- Reject unsafe URLs (`isSafeUrl`) everywhere a URL enters: `#/add`, go-link redirect, bookmarklet params. `preview` and `icon` from capture must be `http(s)`.
- No visit counts; ranking never uses usage history.
- **Every new surface ships tooltips and an empty state.** Every interactive control has a `title` (icon-only: also `aria-label`; labelled controls: `aria-description` for the consequence). Every list/view/dialog that can be empty uses `EmptyState` (`src/ui/kit/EmptyState.tsx`) with a one-line helper saying how to fill it.
- Accessibility: WCAG 2.2 AA (4.5:1 text, 3:1 UI, visible focus, targets ≥ 24px); palette follows the WAI-ARIA combobox + listbox pattern; dialogs use `Dialog` from `src/ui/kit/`; results counts announced via `role="status"`; motion respects `prefers-reduced-motion`.
- Tone: serious tool, never toy-like. No emoji, no exclamation marks, sentence-case labels.
- Styling via `src/ui/theme/*.css` classes and tokens; no hard-coded colours.

## Review Focus

1. Go-link with no source, a locked (encrypted) source, or an unknown shortname → Welcome / passphrase / palette prefilled, never a blank page or a silent dead end. Tests in Task 9.
2. A crafted `#/add?url=javascript:…&preview=data:…` link from another site → URL rejected with a message, preview/icon dropped, nothing saved without the user pressing Save. Tests in Tasks 4 and 6.
3. Shortcut letters typed inside the search box, forms or the YAML editor (CodeMirror is `contenteditable`) → no action fires; only `mod+k` works there. Test in Task 3.
4. Rebinding to a combo another action uses, or to a bare modifier → refused with "Already used by …", nothing saved. Test in Task 10.
5. Queries with an unclosed quote, unknown operators, or URLs containing `:` (`https://x.com`) → treated as text, no crash, no silent filter. Test in Task 2.

---

## File Map

```
src/model/detect.ts          BUILTIN_TYPES, allTypes, effectiveType
src/model/ids.ts             (modify) newId('smart') → 's_…'
src/search/query.ts          parseQuery, addToken, removeToken
src/search/filter.ts         flattenLinks, matchesFilters
src/search/engine.ts         search()
src/keys/keymap.ts           actions, defaults, matching, formatting, conflicts
src/keys/useShortcuts.ts     window keydown hook
src/app/route.ts             parseRoute, useRoute, navigate, sanitizeDraft
src/app/go.ts                resolveGo
src/app/goBoot.ts            tryFastGo (before React renders)
src/app/opensearch.ts        opensearchXml()
src/capture/bookmarklet.ts   bookmarkletSource()
src/ui/AddFromPage.tsx       capture dialog for #/add
src/ui/SetupPage.tsx         #/setup: bookmarklet + go-links
src/ui/FilterChips.tsx, SmartList.tsx, useSearchView.ts
src/ui/Palette.tsx, src/ui/commands.ts
src/ui/KeyboardHelp.tsx, src/ui/useShellKeys.ts
```

---

### Task 1: Link type detection

**Files:** Create `src/model/detect.ts`, `src/model/detect.test.ts`

**Interfaces — Produces:**
```ts
const BUILTIN_TYPES: TypeDef[]   // ids in order: article, video, repo, docs, tool, forum, social, shop, music
function allTypes(s: Settings): TypeDef[]          // built-ins merged with s.types: same id → user name/icon/color win, domains = union; new ids appended
function effectiveType(link: Link, s: Settings): string | undefined   // link.type wins; else longest matching domain across allTypes
```
Built-in map (icons are `lucide:` names): article `newspaper` [medium.com, substack.com, dev.to] · video `play` [youtube.com, youtu.be, vimeo.com, twitch.tv] · repo `git-branch` [github.com, gitlab.com, bitbucket.org, codeberg.org] · docs `book-open` [developer.mozilla.org, docs.python.org, doc.rust-lang.org, docs.rs, readthedocs.io] · tool `wrench` [figma.com, notion.so, regex101.com] · forum `messages-square` [news.ycombinator.com, reddit.com, stackoverflow.com, stackexchange.com] · social `at-sign` [x.com, twitter.com, bsky.app, mastodon.social, linkedin.com] · shop `shopping-cart` [amazon.com, ebay.com, etsy.com] · music `music` [spotify.com, soundcloud.com, bandcamp.com, music.apple.com]. A domain `d` matches host `h` (from `hostOf`) when `h === d` or `h.endsWith('.' + d)`. The Phase 4 plan's `src/model/linkType.ts` must re-export these instead of duplicating the map.

- [ ] **Step 1: Write failing tests:** `https://youtu.be/x` → `video`; `https://gist.github.com/x` → `repo`; `https://music.apple.com/x` → `music`; `https://apple.com` → `undefined`; link with `type: 'docs'` on youtube → `docs`; settings type `{id:'games', name:'Games', domains:['steampowered.com']}` → `https://store.steampowered.com/app/1` → `games`; settings `{id:'video', name:'Watch', domains:['nebula.tv']}` → nebula → `video`, youtube still `video`, `allTypes(s).find(t => t.id === 'video').name === 'Watch'`; `allTypes(DEFAULT_SETTINGS).length === 9`.
- [ ] **Step 2:** Run `npx vitest run src/model/detect.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(model): detect link types from domains`.

---

### Task 2: Query parser

**Files:** Create `src/search/query.ts`, `src/search/query.test.ts`

**Interfaces — Produces:**
```ts
type Cmp = '>' | '<' | '='
interface DateFilter { field: 'added' | 'updated'; cmp: Cmp; date: Date }
interface Chip { key: string; value: string; raw: string }       // raw = token exactly as in the query
interface Query {
  text: string; tags: string[]; types: string[]; domains: string[]; inGroups: string[]
  is: ('pinned' | 'archived')[]; dates: DateFilter[]; chips: Chip[]; errors: string[]
}
function parseQuery(q: string, now: Date): Query
function addToken(q: string, key: string, value: string): string   // appends ` key:value`, quotes value containing spaces
function removeToken(q: string, raw: string): string               // removes that token, collapses whitespace, trims
```
Rules: tokens split on whitespace except inside `"…"`; an unclosed quote runs to the end of the string. A token is an operator only if it matches `^(tag|type|domain|in|is|added|updated):(.+)$` case-insensitively; anything else (incl. `https://x.com`, `foo:bar`) is text. Values are unquoted; `domain:` strips a leading `www.` and lowercases. `is:` values other than `pinned`/`archived` → error `Unknown filter “is:x”. Use is:pinned or is:archived.` Dates: optional `>`/`<` prefix; relative `^\d+[dwmy]$` → `now − n × unit` (cmp defaults to `>`); absolute `YYYY-MM-DD` → UTC midnight (cmp defaults to `=`); else error `Unrecognized date “x” in added:x` and no filter. Every operator token (valid or not) becomes a chip. `text` = remaining tokens joined by one space.

- [ ] **Step 1: Write failing tests** (`now = new Date('2026-12-05T00:00:00Z')`):
  - `parseQuery('rust tag:dev type:docs', now)` → text `'rust'`, tags `['dev']`, types `['docs']`, chips raws `['tag:dev','type:docs']`.
  - `'in:"Dev Tools" is:pinned'` → inGroups `['Dev Tools']`, is `['pinned']`.
  - `'added:>30d'` → dates `[{ field:'added', cmp:'>', date: new Date('2026-11-05T00:00:00Z') }]`; `'added:7d'` → cmp `'>'`; `'added:2w'` → date `2026-11-21`.
  - `'updated:<2026-01-01'` → cmp `'<'`, date `2026-01-01T00:00:00Z`; `'added:2026-03-02'` → cmp `'='`.
  - `'added:soon'` → errors `['Unrecognized date “soon” in added:soon']`, dates `[]`.
  - `'is:broken'` → 1 error, is `[]`.
  - **Review Focus 5:** `'https://x.com foo:bar'` → text `'https://x.com foo:bar'`, no filters; `'in:"Dev'` → inGroups `['Dev']`, no throw; `'DOMAIN:WWW.GitHub.com'` → domains `['github.com']`.
  - `addToken('a', 'in', 'Dev Tools')` → `'a in:"Dev Tools"'`; `removeToken('a tag:x  b', 'tag:x')` → `'a b'`.
- [ ] **Step 2:** Run `npx vitest run src/search/query.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(search): parse search operators`.

---

### Task 3: Keymap core and shortcut hook

**Files:** Create `src/keys/keymap.ts`, `src/keys/useShortcuts.ts`, `src/keys/keymap.test.ts`, `src/keys/useShortcuts.test.tsx`

**Interfaces — Produces:**
```ts
type Action = 'palette' | 'search' | 'next' | 'prev' | 'open' | 'openGroup' | 'edit' | 'trash' | 'help' | 'undo' | 'redo'
const ACTIONS: Action[]                         // the order above
const DEFAULT_SHORTCUTS: Record<Action, string> // values from Global Constraints
const ACTION_LABELS: Record<Action, string>     // 'Command palette','Focus search','Next link','Previous link','Open link','Open group in tabs','Edit','Move to Trash','Keyboard shortcuts','Undo','Redo'
type KeyLike = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>
const isMac: () => boolean                      // /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
function resolveShortcuts(user: Record<string, string>): Record<Action, string>   // defaults overlaid; unknown keys ignored
function matchesCombo(e: KeyLike, combo: string, mac: boolean): boolean            // combo may list alternatives separated by spaces
function comboFromEvent(e: KeyLike, mac: boolean): string | null                   // null for bare modifiers
function formatCombo(combo: string, mac: boolean): string                          // first alternative only
function findConflicts(map: Record<Action, string>): [Action, Action][]            // pairs sharing any alternative, in ACTIONS order
function useShortcuts(handlers: Partial<Record<Action, () => void>>): void         // reads settings.shortcuts from useLibrary
```
Combo grammar: lowercase parts joined by `+`; modifiers `mod`, `ctrl`, `alt`, `shift`, `meta`; last part = key (`e.key.toLowerCase()`; names `enter`, `delete`, `backspace`, `escape`, `arrowdown`, `space`). `mod` = `metaKey` on mac, `ctrlKey` otherwise; all other modifier states must match exactly, except that for a single printable non-letter key (`?`, `/`) `shiftKey` is not compared. `useShortcuts` listens on `window` `keydown`; when `e.target` is an `INPUT`/`TEXTAREA`/`SELECT` or `isContentEditable`, only `palette` may fire; on a match it calls `preventDefault()` and the handler. `formatCombo` mac: `⌘` `⌃` `⌥` `⇧` symbols, order `⌃⌥⇧⌘`, key uppercased (`⇧⌘Z`); otherwise `Ctrl+Shift+Z`, `Enter`, `Delete`.

- [ ] **Step 1: Write failing tests:**
  - `matchesCombo({key:'k', metaKey:true,…false}, 'mod+k', true)` true; same event with `mac=false` false; `{key:'k', ctrlKey:true}` with `mac=false` true.
  - `{key:'?', shiftKey:true}` matches `'?'`; `{key:'J', shiftKey:true}` does not match `'j'`; `{key:'Enter'}` matches `'enter'`; `{key:'y', ctrlKey:true}` matches `'mod+shift+z ctrl+y'` with `mac=false`.
  - `resolveShortcuts({ palette: 'mod+p', bogus: 'x' })` → palette `'mod+p'`, openGroup `'o'`, no `bogus` key.
  - `findConflicts({ ...DEFAULT_SHORTCUTS, edit: 'j' })` → `[['next','edit']]`.
  - `formatCombo('mod+shift+z', true)` → `'⇧⌘Z'`; `(…, false)` → `'Ctrl+Shift+Z'`.
  - `comboFromEvent({key:'k', ctrlKey:true}, false)` → `'mod+k'`; `({key:'Shift', shiftKey:true}, false)` → `null`.
  - **Review Focus 3** (`useShortcuts.test.tsx`): component with `useShortcuts({ next, palette })` and an `<input>` and a `<div contenteditable>`: `user.keyboard('j')` on body → `next` once; typing `j` in the input and in the contenteditable → `next` still once; `{Control>}k{/Control}` inside the input → `palette` called.
- [ ] **Step 2:** Run `npx vitest run src/keys` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(keys): add rebindable keymap and shortcut hook`.

---

### Task 4: Router and go-link resolver

**Files:** Create `src/app/route.ts`, `src/app/go.ts`, `src/app/route.test.ts`, `src/app/go.test.ts`

**Interfaces — Produces:**
```ts
interface AddDraft { url: string; title: string; desc: string; preview: string; icon: string; rejected: boolean }
type Route = { kind: 'home' } | { kind: 'go'; q: string } | { kind: 'add'; draft: AddDraft } | { kind: 'setup' }
function parseRoute(loc: { search: string; hash: string }): Route
function sanitizeDraft(p: URLSearchParams): AddDraft
function useRoute(): Route                         // re-parses on hashchange/popstate
function navigate(hash: string): void              // sets location.hash; '#/' clears ?go= via history.replaceState
function resolveGo(c: Collection, q: string): { kind: 'redirect'; url: string } | { kind: 'palette'; q: string }
```
Rules: `?go=` in `search` wins over the hash; `#/go?q=…` → go; `#/add?…` → add; `#/setup` → setup; anything else → home. `sanitizeDraft`: `url` kept only if `isSafeUrl` (else `''` and `rejected: true`); `preview`/`icon` kept only if `http(s)` and `isSafeUrl`; `title` ≤ 300 chars, `desc` ≤ 1000 chars, control characters (`/[\u0000-\u001f\u007f]/g`) removed from both. If `url` is missing, use the first `https?://` URL found in a `text` param (Phase 4 Android share target sends `title`, `text`, `url`). `resolveGo`: `q.trim().toLowerCase()`; the first live, non-archived link (display order, never trash) whose `short.toLowerCase()` equals it and whose url `isSafeUrl` → redirect; else palette with the original trimmed `q`.

- [ ] **Step 1: Write failing tests:**
  - `parseRoute({search:'?go=gh', hash:''})` → `{kind:'go', q:'gh'}`; `{search:'?go=gh+issues'}` → q `'gh issues'`; `{search:'', hash:'#/go?q=rs'}` → go `rs`; `{hash:'#/setup'}` → setup; `{hash:'#/whatever'}` → home.
  - `#/add?url=https%3A%2F%2Fa.com&title=A&preview=https%3A%2F%2Fa.com%2Fp.png` → draft `{ url:'https://a.com', title:'A', preview:'https://a.com/p.png', rejected:false }`.
  - **Review Focus 2:** `#/add?url=javascript%3Aalert(1)&preview=data%3Aimage%2Fpng%3Bbase64%2CAA&icon=javascript%3Ax` → url `''`, `rejected: true`, preview `''`, icon `''`; title of 400 chars → length 300; title `"a\u0007b"` → `'ab'`; `#/add?text=Look%20https%3A%2F%2Fs.example%2Fx` → url `'https://s.example/x'`.
  - `resolveGo` (fixture links: gh→github.com, rs archived→doc.rust-lang.org, trash link short `old`): `'gh'` → redirect `https://github.com`; `' GH '` → redirect; `'rs'` → palette `'rs'`; `'old'` → palette; `'gh issues'` → palette `'gh issues'`; `''` → palette `''`.
- [ ] **Step 2:** Run `npx vitest run src/app` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(app): add hash router and go-link resolver`.

---

### Task 5: Search engine

**Files:** Create `src/search/filter.ts`, `src/search/engine.ts`, `src/search/engine.test.ts`; Modify `package.json` (`npm i minisearch`)

**Interfaces:**
- Consumes: `parseQuery`, `Query` (Task 2); `effectiveType` (Task 1); `hostOf`.
- Produces:
```ts
interface LinkCtx { link: Link; groupId: Id; path: Group[] }       // path = ancestors root → own group
function flattenLinks(c: Collection): LinkCtx[]                       // display order (own links, then subgroups), includes archived, never trash
function matchesFilters(x: LinkCtx, q: Query, s: Settings): boolean
interface Hit { link: Link; groupId: Id; path: string }               // path 'Dev / Rust'
function search(c: Collection, query: string, now: Date, limit?: number): { hits: Hit[]; total: number; errors: string[] }
```
Filter rules (all AND): each `tags` value v matches a link tag t when `t === v` or `t.startsWith(v + '/')` (case-insensitive); `types`: `effectiveType` equals (case-insensitive); `domains`: host equals or ends with `'.' + d`; `inGroups`: some group in `path` has name equal (case-insensitive) or id equal; `is:pinned` → `pinned === true`; archived links pass only when `is` contains `archived`, and then only archived links pass; dates: `>` after, `<` before, `=` same UTC day; unparsable link date fails a date filter.
Engine: cache `{ ctx: LinkCtx[], mini: MiniSearch }` in a `WeakMap<Collection, …>` (immer gives a new object per edit). MiniSearch: id = link id, fields `title, short, tags, desc, notes, url` (`extractField` joins `tags` with spaces), search options `{ prefix: true, fuzzy: 0.2, combineWith: 'AND', boost: { short: 4, title: 2, tags: 1.5 } }`. Empty `text` → all filtered links in display order. Otherwise MiniSearch order, filtered; then the link whose `short` equals the whole text (case-insensitive) moves to index 0. `total` = count before `limit` (default `Infinity`).

- [ ] **Step 1: Write failing tests** (fixture: Dev{ rust: url `https://doc.rust-lang.org/std/`, title `Rust std docs`, short `rs`, tags `[dev/rust]`, added `2026-11-20T00:00:00Z`; mdn: `https://developer.mozilla.org`, title `MDN`, tags `[dev/frontend]`, pinned, added `2025-01-01T00:00:00Z`; Rust{ crates: `https://crates.io`, title `Crates`, tags `[dev/rust]`, added `2024-01-01T00:00:00Z` } }, Games{ steam: `https://store.steampowered.com`, title `Steam`, added `2023-05-01T00:00:00Z`; old: title `Old rust blog`, archived }, trash: link title `rust trash`; `now = 2026-12-05T00:00:00Z`; assert on `hits.map(h => h.link.title)`):
  - `'tag:dev'` → `['Rust std docs','MDN','Crates']`; `'tag:dev/rust'` → `['Rust std docs','Crates']`.
  - `'rs'` → first `'Rust std docs'`; `'rusr'` (one-letter typo) includes `'Rust std docs'`.
  - `'type:docs'` → `['Rust std docs','MDN']`; `'domain:steampowered.com'` → `['Steam']`.
  - `'in:Dev'` → `['Rust std docs','MDN','Crates']`; `'in:rust'` → `['Crates']`.
  - `'is:pinned'` → `['MDN']`; `'added:>30d'` → `['Rust std docs']`; `'added:<2025-06-01'` → `['MDN','Crates','Steam']`.
  - `'rust'` excludes `'Old rust blog'` and `'rust trash'`; `'rust is:archived'` → `['Old rust blog']`.
  - `'added:soon'` → `errors.length === 1`; `search(c,'tag:dev',now,1)` → 1 hit, `total` 3; `hits[2].path` for Crates → `'Dev / Rust'`.
- [ ] **Step 2:** Run `npx vitest run src/search` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(search): add fuzzy search with operator filters`.

---

### Task 6: Bookmarklet capture and Add page

**Files:**
- Create: `src/capture/bookmarklet.ts`, `src/capture/bookmarklet.test.ts`, `src/ui/AddFromPage.tsx`, `src/ui/SetupPage.tsx`, `src/ui/capture.test.tsx`
- Modify: `src/ui/LinkForm.tsx` (accept `initial?: Partial<Link>` and `groupPicker?: boolean`), `src/App.tsx` (render by route), `src/ui/LibraryMenu.tsx` (item "Capture and go-links…" → `navigate('#/setup')`)

**Interfaces:**
- Consumes: `useRoute`, `navigate`, `AddDraft` (Task 4); `normalizeUrl` (Phase 2); `Dialog`, `toast`, `EmptyState`.
- Produces:
```ts
function bookmarkletSource(appUrl: string): string        // 'javascript:' + encodeURIComponent(code)
function AddFromPage(p: { draft: AddDraft }): JSX.Element
function SetupPage(): JSX.Element                         // sections: "Save pages" (this task), "Go-links" (Task 9)
```
Bookmarklet code (exact; `APP` = `JSON.stringify(appUrl)`):
```js
(()=>{const d=document,m=n=>d.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.content||'',a=h=>{try{return h?new URL(h,location.href).href:''}catch(e){return''}},p=new URLSearchParams({url:location.href,title:d.title,desc:m('description')||m('og:description'),preview:a(m('og:image')),icon:a(d.querySelector('link[rel~="icon"]')?.getAttribute('href'))}),u=APP+'#/add?'+p;window.open(u,'_blank')||(location.href=u)})()
```
`appUrl` = `location.origin + location.pathname`.
AddFromPage: `Dialog` title "Save link"; `draft.rejected` → `role=alert` "This page's address can't be saved. Only http, https, ftp, mailto and file links are allowed." and no Save button; else `LinkForm` prefilled (`url, title, desc, preview, icon`) with a group picker defaulting to localStorage `linkr:capture-group` (if it still exists) else the first group. If `normalizeUrl` matches an existing live link: notice "Already saved in <group> as “<title>”" with button "Show it" (selects it, `navigate('#/')`); Save is still allowed. Save → `store.edit(addLink…)`, remember group, `navigate('#/')`, toast `Saved to <group>`. Cancel/Esc → `navigate('#/')`. Nothing is written before Save.
No source / locked (spec §9): App keeps the route while Welcome or PassphraseDialog is shown; once the collection is loaded the Add dialog appears.
SetupPage "Save pages": a link "Save to Linkr" whose `href` is set with `ref.current.setAttribute('href', bookmarkletSource(appUrl))` in an effect (React 19 blocks `javascript:` URLs in the `href` prop), `title="Drag to your bookmarks bar"`; text "Drag this button to your bookmarks bar. On any page, click it to save that page here." Button "Copy code" (`navigator.clipboard.writeText`) with helper "On mobile, create a bookmark and paste this code as its address." Page heading "Capture and go-links"; button "Back to library".

- [ ] **Step 1: Write failing tests:**
  - `bookmarkletSource('https://u.example/linkr/')` starts with `javascript:`; `new Function(decodeURIComponent(src.slice(11)))` does not throw (syntax check).
  - Execute it in jsdom: set `document.title = 'Page'`, add `<meta name="description" content="D">`, `<meta property="og:image" content="/img.png">`, `<link rel="icon" href="/f.ico">`; `vi.stubGlobal('open', vi.fn(() => ({})))`; run the function → `open` called once with a URL whose hash after `#/add?` parses to `title 'Page'`, `desc 'D'`, `preview` = `new URL('/img.png', location.href).href`, `url` = `location.href`.
  - `<AddFromPage draft={{url:'https://new.example',title:'New',desc:'',preview:'',icon:'',rejected:false}} />` with SAMPLE loaded: Save → link `New` in the first group, hash `#/`, toast `Saved to <first group>`.
  - draft with `rejected: true` → alert text `can't be saved`, no button named `Save`.
  - draft url equal (after normalization) to a SAMPLE link → text `Already saved in`.
  - **Review Focus 2:** rendering the add route alone writes nothing: `useLibrary.getState().rev` unchanged until Save.
  - App with no active source and hash `#/add?url=https%3A%2F%2Fa.com` → Welcome shown; after "Start fresh" → dialog `Save link` visible.
- [ ] **Step 2:** Run `npx vitest run src/capture src/ui/capture.test.tsx` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(capture): add bookmarklet and save-link page`.

---

### Task 7: Search view, filter chips, smart collections

**Files:**
- Create: `src/ui/useSearchView.ts`, `src/ui/FilterChips.tsx`, `src/ui/SmartList.tsx`, `src/ui/search.test.tsx`
- Modify: `src/ui/Shell.tsx` (replace `matches()` substring filter and the `tag` state with the engine), `src/ui/GroupTree.tsx` (render `SmartList`; tag click sets query `tag:<t>`), `src/model/ids.ts` + `src/model/ids.test.ts` (`newId('smart')` → `/^s_[0-9a-z]{8}$/`)

**Interfaces:**
- Consumes: `search` (Task 5), `parseQuery`, `addToken`, `removeToken` (Task 2), `allTypes` (Task 1), `MenuButton`, `Dialog`, `EmptyState`.
- Produces:
```ts
function useSearchView(query: string): { active: boolean; title: string; links: Link[]; total: number; errors: string[] }
function FilterChips(p: { query: string; onQuery(q: string): void }): JSX.Element
function SmartList(p: { activeId: string | null; onRun(s: { id: string; query: string }): void }): JSX.Element
```
Rules: search is active when the query has text or any chip. Title `Search: <query>` (smart collection → its name). Count announced in `role="status"`: "N links". FilterChips (below the top bar, only when active or on focus of the search box): one removable chip per `Query.chips` entry (button label = raw, `aria-label="Remove filter <raw>"`, invalid chips styled as error with `title` = its error); `MenuButton` "Add filter" with items: each tag (`tag:<t>`), each type from `allTypes` (`type:<id>`), "Pinned" (`is:pinned`), "Archived" (`is:archived`), "Added in last 7 days" (`added:>7d`), "Added in last 30 days" (`added:>30d`), "Added in last year" (`added:>1y`) — each item's `title` shows the token it adds. Errors listed under the chips. Button "Save search" (enabled when active, `title="Keep this search in Smart collections"`) → Dialog "Save search" with Name field → `store.edit(d => d.settings.smart.push({ id: newId('smart'), name, query }))`. SmartList (nav section "Smart collections"): each item runs its query; per-item `MenuButton` (aria-label "Options for <name>") with "Rename…" and "Delete" (delete = one edit, toast with Undo). Empty states: nav — title "No smart collections", helper "Search, then choose Save search to keep it here."; results — title "No links match", helper "Try fewer filters or check the spelling. Operators: tag: type: domain: in: is: added: updated:".

- [ ] **Step 1: Write failing tests** (Shell with SAMPLE):
  - type `tag:dev` in the search box → list shows every SAMPLE link tagged under `dev`; a chip `tag:dev` appears; clicking `Remove filter tag:dev` empties the search box.
  - Add filter ▸ `Pinned` → query becomes `is:pinned`.
  - `added:soon` → text `Unrecognized date “soon”` visible.
  - `zzzzqq` → `No links match`.
  - Save search `Dev links` for `tag:dev` → `collection.settings.smart` has one `{ name: 'Dev links', query: 'tag:dev' }` with id `/^s_/`; nav shows `Dev links`; clear search, click `Dev links` → title `Dev links`, same results.
  - Delete `Dev links` → gone; Undo → back.
  - clicking a tag in the nav sets the search box to `tag:<tag>`.
  - archived SAMPLE link never listed for a plain text search of its title.
- [ ] **Step 2:** Run `npx vitest run src/ui/search.test.tsx src/model/ids.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Update Phase 1 `Shell.test.tsx` expectations only where they relied on substring search semantics (fuzzy is broader); do not weaken unrelated assertions.
- [ ] **Step 4:** Run `npx vitest run src/ui` → PASS.
- [ ] **Step 5:** Commit `feat(ui): add operator search, filter chips and smart collections`.

---

### Task 8: ⌘K command palette

**Files:** Create `src/ui/Palette.tsx`, `src/ui/commands.ts`, `src/ui/palette.test.tsx`; Modify `src/ui/Shell.tsx` (palette state, `useShortcuts({ palette })`, pass commands)

**Interfaces:**
- Consumes: `search` (Task 5), `useShortcuts`, `formatCombo`, `resolveShortcuts`, `isMac` (Task 3), `openLink` (`LinkList.tsx`), `Dialog`, `EmptyState`.
- Produces:
```ts
interface Command { id: string; label: string; title: string; shortcut?: string; run(): void; disabled?: boolean }
function buildCommands(a: { newLink(): void; newGroup(): void; importFile(): void; exportFile(): void; duplicates(): void; trash(): void; toggleYaml(): void; help(): void; setup(): void; undo(): void; redo(): void }): Command[]
function Palette(p: { open: boolean; initialQuery?: string; commands: Command[]; onClose(): void; onGroup(id: Id): void }): JSX.Element
```
Command labels: "New link", "New group", "Import bookmarks…", "Export…", "Find duplicates…", "Open Trash", "Toggle YAML editor", "Keyboard shortcuts", "Capture and go-links", "Undo", "Redo". `help` is a no-op until Task 10 (it then opens KeyboardHelp).
Palette: `Dialog` title "Command palette" (visually hidden heading); input `role="combobox"` `aria-expanded` `aria-controls` `aria-activedescendant`, placeholder "Search links, groups and commands"; listbox with groups "Links" (≤ 8 from `search(c, q, now, 8)`, each option shows title, host, `LR-<SHORT>`), "Groups" (≤ 5, name contains q case-insensitive, label = path), "Commands" (≤ 5, label contains q). Empty `q`: pinned non-archived links (≤ 8) then all commands. The exact-shortname link is always the first option. ArrowDown/ArrowUp move (wrap), Enter runs: link → `openLink(url)`; group → `onGroup(id)`; command → `run()`; then close. Escape closes; focus returns to the opener. Disabled commands (e.g. read-only) show `aria-disabled` and their `title` explains why. Empty: title `Nothing matches “<q>”`, helper "Search covers titles, addresses, tags, notes and shortnames. Press Esc to close."

- [ ] **Step 1: Write failing tests** (Shell with SAMPLE, `vi.stubGlobal('open', vi.fn())`):
  - `{Control>}k{/Control}` → `getByRole('combobox')` focused.
  - type `rs` → first `option` is `Rust std docs`; Enter → `open` called with `https://doc.rust-lang.org/std/`; palette closed.
  - type `trash` → option `Open Trash`; Enter → Trash view heading visible.
  - type `Dev` → option `Dev` under Groups; Enter → nav item Dev has `aria-current`.
  - type `zzzzqq` → `Nothing matches “zzzzqq”`.
  - Escape → combobox gone, focus back on previously focused element.
  - archived SAMPLE link title not offered.
  - ArrowDown twice then ArrowUp → `aria-activedescendant` points at option 2.
- [ ] **Step 2:** Run `npx vitest run src/ui/palette.test.tsx` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(ui): add command palette`.

---

### Task 9: Go-links: boot path, setup instructions, OpenSearch

**Files:**
- Create: `src/app/goBoot.ts`, `src/app/goBoot.test.ts`, `src/app/opensearch.ts`, `src/app/opensearch.test.ts`, `src/ui/go.test.tsx`
- Modify: `src/main.tsx`, `src/App.tsx`, `src/ui/SetupPage.tsx` ("Go-links" section), `vite.config.ts` (emit `opensearch.xml`), `index.html` (`<link rel="search">`)

**Interfaces:**
- Consumes: `parseRoute`, `resolveGo`, `navigate` (Task 4); `getActive`, `readCache` (`storage/sources.ts`); `isEncrypted`; `parseCollection`; Palette `initialQuery` (Task 8).
- Produces:
```ts
async function tryFastGo(route: Route, go: (url: string) => void): Promise<boolean>   // true = redirected
function opensearchXml(siteUrl: string): string
```
Behaviour:
- `main.tsx`: `const route = parseRoute(location); if (route.kind === 'go' && await tryFastGo(route, (u) => location.replace(u))) return;` then render as before. `tryFastGo`: active id → `readCache` → not encrypted → `parseCollection` ok → `resolveGo` redirect → `go(url)`, `true`; every other case `false` (never throws).
- `App.tsx`: when the route is `go` and a collection has finished loading (after startup `openSource`, after Welcome, after PassphraseDialog — i.e. wherever `openSource` resolves without status `locked`): `resolveGo` → redirect with `location.replace`, or open the Palette with `initialQuery = q` and `navigate('#/')` (which also strips `?go=`).
- `opensearchXml(site)` returns exactly:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Linkr</ShortName>
  <Description>Open a Linkr go-link</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="text/html" method="get" template="SITE?go={searchTerms}"/>
</OpenSearchDescription>
```
  with `SITE` = `siteUrl` (XML-escaped, trailing `/` kept). `vite.config.ts` adds a plugin whose `generateBundle` emits `opensearch.xml` from `opensearchXml(process.env.LINKR_SITE_URL ?? 'https://sgtslaughta.github.io/linkr/')`; `index.html` gets `<link rel="search" type="application/opensearchdescription+xml" title="Linkr" href="./opensearch.xml">`. README: one line "Self-hosting: set `LINKR_SITE_URL` at build time so the go-link search engine points at your copy."
- SetupPage "Go-links" section: "Type `lr` and a shortname in your address bar, e.g. `lr gh`." Shows the search URL `<appUrl>?go=%s` in a read-only field with "Copy" button. Per browser: "Chrome, Edge, Brave: Settings ▸ Search engine ▸ Manage search engines ▸ Site search ▸ Add. Name Linkr, shortcut lr, URL as above." · "Firefox: Right-click the address bar ▸ Add “Linkr”, then Settings ▸ Search ▸ Search Shortcuts ▸ set the keyword to lr." · "Safari doesn't support custom search engines. Use the ⌘K palette instead." Then a table "Your shortnames" (short → title, sorted) with EmptyState title "No shortnames yet", helper "Give a link a shortname in its edit form to open it with lr <shortname>."

- [ ] **Step 1: Write failing tests:**
  - `opensearchXml('https://u.example/linkr/')` contains `template="https://u.example/linkr/?go={searchTerms}"`; `opensearchXml('https://a.example/?x&y')` contains `&amp;`.
  - `tryFastGo`: active `s1`, cache = YAML with link short `gh` → `go` called with `https://github.com`, returns `true`; unknown short → `false`, `go` not called; cache is an encrypted envelope → `false`; no active source → `false`; corrupt YAML → `false`.
  - **Review Focus 1** (`go.test.tsx`, App level): location `?go=zz` with a loaded collection → Palette open with input value `zz`, `location.search` no longer contains `go=`; no active source + `?go=gh` → Welcome shown, after "Start fresh" (empty library) Palette opens with `gh`; status `locked` → passphrase field shown, after a correct passphrase `location.replace` called with the `gh` URL (`vi.stubGlobal('location', …)` or spy on an injected `go` callback).
  - SetupPage shows `?go=%s` in the copy field and `No shortnames yet` for an empty library.
- [ ] **Step 2:** Run `npx vitest run src/app src/ui/go.test.tsx` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; `npm run build` → `dist/opensearch.xml` exists.
- [ ] **Step 5:** Manual check in Chrome and Firefox (`npm run build && npx vite preview`): add the search engine with keyword `lr`, type `lr <short>` → lands on the link; `lr zz` → palette prefilled. Commit `feat(app): add go-links with fast redirect and setup guide`.

---

### Task 10: Keyboard map wiring, help overlay, rebinding; release

**Files:**
- Create: `src/ui/useShellKeys.ts`, `src/ui/KeyboardHelp.tsx`, `src/ui/keys.test.tsx`
- Modify: `src/ui/Shell.tsx` (delete the inline `keydown` handler, including the Phase 2 `Delete` key, and any separate Phase 1 undo/redo key handler — `grep -rn "keydown" src/ui`; call `useShellKeys`), `src/ui/commands.ts` (`help` opens KeyboardHelp), `package.json` (version)

**Interfaces:**
- Consumes: Task 3 (`useShortcuts`, `ACTIONS`, `ACTION_LABELS`, `DEFAULT_SHORTCUTS`, `resolveShortcuts`, `comboFromEvent`, `formatCombo`, `findConflicts`, `isMac`); Phase 1 `openTabs`, `LinkForm`/`GroupForm`; Phase 2 `useTrashActions`.
- Produces:
```ts
function useShellKeys(a: { links: Link[]; openPalette(): void; openHelp(): void; editSelected(): void; openGroupInTabs(): void }): void
function KeyboardHelp(p: { open: boolean; onClose(): void }): JSX.Element
```
Rules: `useShellKeys` wires every `Action` through `useShortcuts`: next/prev move selection within `links` (same clamping as Phase 1), open → `openLink` for the selected link, openGroup → Phase 1 open-in-tabs for the current group, edit → link or group form for the selection, trash → `useTrashActions().trash(selected)`, search → focus `#search`, undo/redo → store. ArrowUp/ArrowDown inside the listbox stay as fixed (non-rebindable) aliases of prev/next. KeyboardHelp: `Dialog` title "Keyboard shortcuts"; table rows = `ACTIONS` with label and `formatCombo`; each row has "Change" (`title="Record a new shortcut for <label>"`) → row shows "Press keys… Esc to cancel" and captures the next `keydown` via `comboFromEvent` (Escape cancels; `null` ignored); if any other action already uses it → inline `role=alert` "Already used by <label>" and nothing is saved; else `store.edit(d => d.settings.shortcuts[action] = combo)` (store only values that differ from `DEFAULT_SHORTCUTS`; equal to default → delete the key). "Reset" per changed row and "Reset all" (`settings.shortcuts = {}`). Footer note: "Shortcuts sync with your library file." Shortcut hints across the app (palette commands, menu items) read from `resolveShortcuts(settings.shortcuts)` so they follow rebinding.

- [ ] **Step 1: Write failing tests** (Shell with SAMPLE, Dev opened):
  - `?` → dialog `Keyboard shortcuts` lists `Command palette` with `Ctrl+K` (jsdom is not mac).
  - `j` selects the first link (Phase 1 behaviour kept); `e` opens the edit form for it; `Delete` moves it to Trash (toast text `Moved`).
  - **Review Focus 4:** Change `Next link`, press `k` → alert `Already used by Previous link`, `settings.shortcuts` still `{}`; Change `Next link`, press `Shift` alone → still recording, nothing saved.
  - Change `Next link`, press `n` → `settings.shortcuts` deep-equals `{ next: 'n' }`; close, press `n` → selection moves; `j` → no movement.
  - `Reset all` → `settings.shortcuts` `{}`.
  - typing `e` in the search box does not open the edit form.
- [ ] **Step 2:** Run `npx vitest run src/ui/keys.test.tsx` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run` → PASS; `grep -c keydown src/ui/Shell.tsx` → `0`.
- [ ] **Step 5:** Commit `feat(ui): add rebindable keyboard map and shortcuts help`.
- [ ] **Step 6 (after Task 9 is merged too):** `npm run check && npm run build` → both succeed; bump `package.json` `version` to `0.3.0`; commit `chore: release 0.3.0`.

---

## Deferred (later plans)

Phase 4: theming system (all built-ins, slots, overrides), views D/B/C, auto-group by scope (global / group / group + descendants; real subgroups by domain or type; min 2 links per bucket; one undo step), PWA + Android share target (spec §12 "bonus").
