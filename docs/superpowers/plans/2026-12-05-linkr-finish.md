# Linkr Finish (Onboarding, Help, Polish, Verification) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fully complete and verified Linkr 1.0: first-run onboarding tour, searchable in-app help (`?`), a tooltip on every control, helpful empty states and inline validation, a settings panel closing the last spec gaps, then three full polish passes over every surface in every theme and mode, and an end-to-end verification.

**Architecture:** Help, tips and tour are data (`src/help/*`) rendered by three small components (`Tooltip`, `HelpPanel`, `Tour`). A surface registry (`src/dev/surfaces.ts`) puts the app into any state from URL params (`?demo=1&theme=&mode=&surface=`), so a shell script can screenshot every surface × theme × mode × viewport with the impeccable tool. End-to-end flows run in Vitest + Testing Library against the real `<App />` with fake-indexeddb and a mocked `fetch`.

**Tech Stack:** As Phases 1–4. Screenshot tool: `/home/user/.claude/skills/impeccable/scripts/impeccable shot <url> [--viewport WxH[,WxH...]] [--full] [--out <dir>]`. Playwright is **not** installed and is not added. Only new dependency: `axe-core` (dev, Task 11, ledger note).

**Spec:** `docs/superpowers/specs/2026-12-05-linkr-design.md` (whole spec; §12 Keyboard `?` help, §12 First run, §14). `PRODUCT.md`. Mockups `docs/design/themes/*.html`. Prerequisite plans: Phase 1 core, Phase 2 (import/export/trash), Phase 3 (search operators, smart collections, ⌘K palette, go-links, bookmarklet, keyboard map), Phase 4 themes (`2026-12-05-linkr-phase4-themes.md`).

## Global Constraints

- Every source file under 500 lines; `npm run check` green before every commit; conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Adding any dependency requires a line in `docs/LEDGER.md` (`date · package · why (spec §) · alternatives rejected`).
- Copy: sentence case; buttons start with a verb; terms exactly `link`, `group`, `tag`, `shortname`, `source`, `theme`; errors say what happened and how to fix it; no "click here"; tooltip labels ≤ 60 chars, no trailing period.
- Keyboard: every control reachable and operable; Esc closes the topmost layer and returns focus to its opener; no focus traps except modal dialogs.
- Motion: UI transitions ≤ 200 ms ease-out; under `prefers-reduced-motion: reduce` no transitions or smooth scrolling (tooltip, tour, toasts, panels).
- WCAG 2.2 AA in every built-in theme × mode: 1.4.3 text 4.5:1, 1.4.11 non-text 3:1, 1.4.10 reflow at 390 px, 1.4.13 tooltip hoverable/dismissible/persistent, 2.4.7 focus visible, 2.4.11 focus not obscured, 2.5.8 targets ≥ 24×24 px.
- Viewports: desktop `1440x900`, mobile `390x844`. Themes `catalog-number index-grid construction-grid terminal-yellow`; modes `light dark`.
- Screenshots: `.impeccable/shots/…` (gitignored). Polish logs: `docs/polish/pass-<n>.md` (committed).
- Help content is bundled (works offline); no external fetches from help.

## Review Focus

1. Tour target missing (mobile hides the detail panel, a group is empty, sidebar `hidden`) → step shows centered, tour never stalls or points at nothing. (Task 5)
2. Tooltip on a control near the viewport edge or inside a scroll container → flips/clamps fully on screen; Esc hides it without moving focus; touch never shows one. (Task 1)
3. User pastes a Gist URL instead of an id, a token with whitespace, or `Example.com` as a URL → field offers the fix (extracted id, trimmed token, `https://example.com`), not a dead-end error. (Task 7)
4. `?` pressed while typing in an input or the YAML editor → types `?`, does not open help. (Task 4)
5. A surface setup that throws (Phase 2/3 component renamed) → screenshot run marks that surface `FAILED` in the contact sheet and continues; never silently shoots the wrong state. (Task 10)

---

## File Map

```
src/ui/tooltip/Tooltip.tsx, place.ts       shared tooltip + pure placement
src/help/tips.ts                           TIPS copy registry, tipFor() (uses Phase 3 keymap)
src/help/topics/*.ts                       HelpTopic data split by area; index.ts = HELP_TOPICS
src/help/schema.ts                         SCHEMA_FIELDS (YAML reference source)
src/help/search.ts                         searchHelp()
src/help/HelpBody.tsx                      safe markdown-subset renderer (no innerHTML)
src/ui/help/HelpPanel.tsx, HelpLink.tsx    `?` panel, inline "?" links
src/ui/tour/tourSteps.ts, Tour.tsx         onboarding tour
src/ui/kit/EmptyState.tsx                  (Phase 2) extended with icon, actions, help
src/ui/forms/Field.tsx                     label + hint + error/warning wiring
src/model/validate.ts                      field validators
src/ui/settings/SettingsPanel.tsx, TypesEditor.tsx, TagsEditor.tsx
src/store/ui.ts                            useUi: open dialog/panel state (extend if Phase 2/3 made one)
src/dev/surfaces.ts                        SURFACES registry (+ scripts/surfaces.txt mirror)
scripts/shots.sh, scripts/contact-sheet.mjs
src/e2e/harness.tsx, src/e2e/*.flow.test.tsx, src/e2e/a11y.ts
docs/polish/pass-1.md … pass-3.md
```

---

### Task 1: Shared Tooltip

**Files:** Create `src/ui/tooltip/place.ts`, `src/ui/tooltip/Tooltip.tsx`, `src/ui/tooltip/tooltip.css`, `src/ui/tooltip/tooltip.test.tsx`; Modify `src/ui/theme.css` (import)

**Interfaces — Produces:**
```ts
type Side = 'top' | 'bottom' | 'left' | 'right'
interface Rect { x: number; y: number; w: number; h: number }
function place(anchor: Rect, tip: { w: number; h: number }, side: Side, viewport: { w: number; h: number }, gap = 8, margin = 8): { x: number; y: number; side: Side }
function Tooltip(p: { label: string; shortcut?: string; side?: Side; children: React.ReactElement }): JSX.Element
```
Behaviour: tooltip node (`role="tooltip"`, id via `useId`) is always rendered (hidden when closed) and the child gets `aria-describedby` → it, so screen readers get label + shortcut. Opens immediately on keyboard focus (track last input modality with a module-level `keydown`/`pointerdown` listener), after 500 ms on mouse hover; never on touch (`pointerType === 'touch'`). Stays open while the pointer is over anchor or tooltip (100 ms grace to cross the gap). Closes on blur, pointer leave, Esc (focus stays on the anchor), scroll. Only one open at a time. Rendered in a portal inside the `[data-lr-root]` element (themes and custom CSS apply). Styling from tokens: `--fg` ground, `--bg` text, `--radius`, `--mono` for the shortcut in a `<kbd>`; 120 ms fade disabled under reduced motion.

- [ ] **Step 1: Failing tests** `place`: anchor `{x:100,y:100,w:40,h:20}`, tip `{w:80,h:24}`, `top`, viewport `1440×900` → `{x:80, y:68, side:'top'}`; anchor `y:10` with `top` → `{side:'bottom', y:38}`; anchor `x:0` → `x: 8`; `right` at `x:1420` flips to `left`.
- [ ] **Step 2: Failing tests** component (`vi.useFakeTimers()`, userEvent): Tab onto `<Tooltip label="Add link" shortcut="A"><button aria-label="Add link"/></Tooltip>` → `getByRole('tooltip')` visible with `Add link` and `A`; button `aria-describedby` equals tooltip id; Esc → hidden and `document.activeElement` still the button; hover → hidden at 499 ms, visible at 500 ms; `pointerdown` with `pointerType:'touch'` → never visible; opening a second tooltip closes the first; with `matchMedia('(prefers-reduced-motion: reduce)')` mocked true, tooltip has no `data-animate` attribute.
- [ ] **Step 3:** Run `npx vitest run src/ui/tooltip` → FAIL. Implement. Run → PASS. Commit `feat(ui): add accessible shared tooltip`.

---

### Task 2: Tips registry and tooltip coverage on every control

**Files:** Create `src/help/tips.ts`, `src/help/tips.test.ts`, `src/e2e/controls.ts` (audit helper), `src/e2e/controls.test.tsx`; Modify every component with buttons/toggles/selects/ranges (TopBar, GroupTree, LinkList/LinkTiles/views, DetailPanel, GroupHeader, ThemePanel fields, dialogs from all phases)

**Interfaces — Produces:**
```ts
interface Tip { label: string; action?: string; help?: string }   // action = keyboard-map action id (Phase 3); help = HelpTopic id
const TIPS: Record<string, Tip>
function tipFor(id: string): { label: string; shortcut?: string }  // shortcut from the current keyboard map, formatted per platform
// shortcut text = formatCombo(resolveShortcuts(settings.shortcuts)[action], isMac) from Phase 3 src/keys/keymap.ts (no new formatter)
function auditControls(root: HTMLElement): string[]                 // problems, [] = pass
```
Phases 2–3 put native `title` attributes on controls (not keyboard-accessible, not 1.4.13-compliant): replace each `title` with `<Tooltip>`; keep `aria-label`/`aria-description`.
Required TIPS (exact labels; add one entry per remaining control in the same style): `search` "Search links, groups and commands" (action `palette`), `openAll` "Open every link in this group in tabs" (`openGroup`), `addLink` "Add a link to this group", `autoGroup` "Sort links into subgroups by domain or type", `view.cards` "Cards view", `view.table` "Table view", `view.start` "Start page view", `view.miller` "Columns view", `density` "Row density", `yaml` "Edit this library as YAML", `sources` "Choose where your library is saved", `status` "Save status — select for details", `appearance` "Change theme, colours and layout", `help` "Help and keyboard shortcuts" (`help`), `undo` "Undo" (`undo`), `redo` "Redo" (`redo`), `copyUrl` "Copy link address", `edit` "Edit this link" (`edit`), `moveTo` "Move to another group", `delete` "Move to Trash (kept for 30 days)", `navToggle` "Show or hide groups", `reset` "Reset to theme default".
`auditControls` rules (problem strings name the element's outerHTML start): every `button`, `[role=button]`, `[role=tab]`, `[role=switch]`, `input[type=range]`, `select` must have an accessible name; must have `aria-describedby` pointing at a `[role=tooltip]` unless it is inside `[role=option]` (list rows) or carries `data-tip="none"` (allowed only on dialog footer confirm/cancel buttons that have visible text); every `input`/`textarea`/`select` must have a `<label>` or `aria-label`; icon-only buttons (no text content) must have `aria-label`.

- [ ] **Step 1: Failing tests** `tips.test.ts`: `tipFor('search').shortcut` is `'⌘K'` with `isMac` true and `'Ctrl+K'` with false; after `settings.shortcuts.palette = 'mod+p'` it is `'⌘P'`; every `TIPS` label ≤ 60 chars, no trailing `.`, first letter uppercase; every `help` value is a `HELP_TOPICS` id (import from Task 3; mark `it.todo` until Task 3 lands if run earlier).
- [ ] **Step 2: Failing tests** `controls.test.tsx`: `auditControls` returns `[]` for: `<App />` in demo with each view (`cards`, `table`, `start`, `miller`), ThemePanel (each section), SourceDialog, Import/Export dialogs (Phase 2), palette (Phase 3), AutoGroupDialog, SettingsPanel (Task 8), HelpPanel (Task 4; `it.todo` until it lands). A fixture `<button><svg/></button>` returns one problem containing `aria-label`.
- [ ] **Step 3:** Run → FAIL. Wrap every control in `<Tooltip {...tipFor(id)}>`. Run → PASS. Commit `feat(ui): add tooltips to every control`.

---

### Task 3: Help content — topics, YAML schema reference, storage guides, search

**Files:** Create `src/help/types.ts`, `src/help/topics/basics.ts`, `src/help/topics/features.ts`, `src/help/topics/storage.ts`, `src/help/topics/reference.ts`, `src/help/topics/index.ts`, `src/help/schema.ts`, `src/help/search.ts`, `src/help/HelpBody.tsx`, `src/help/help.test.ts`, `src/help/HelpBody.test.tsx`

**Interfaces — Produces:**
```ts
interface HelpTopic { id: string; title: string; keywords: string[]; body: string; related?: string[] }   // body = markdown subset
const HELP_TOPICS: HelpTopic[]
interface SchemaField { path: string; type: string; default?: string; desc: string; example?: string }
const SCHEMA_FIELDS: SchemaField[]
function schemaMarkdown(): string                         // table rendered into the yaml-schema topic body
function searchHelp(q: string): HelpTopic[]               // score: title word-prefix 3, keyword 2, body 1; ties by HELP_TOPICS order; '' → all
function HelpBody(p: { source: string }): JSX.Element     // ## h, paragraphs, - lists, `code`, ``` blocks, [t](#/help/id) and https links (rel="noopener noreferrer", target _blank); everything else is text
```
Topic ids (exact, in this order): `getting-started`, `tour` (replay button), `keyboard-shortcuts` (generated from the live keyboard map), `groups-and-links`, `views`, `search-operators`, `smart-collections`, `go-links`, `bookmarklet`, `import-export`, `trash-and-archive`, `auto-group`, `themes`, `custom-css`, `yaml-editor`, `yaml-schema`, `storage-overview`, `storage-device`, `storage-file`, `storage-url`, `storage-github`, `storage-gitlab`, `encryption`, `sync-and-conflicts`, `offline`, `privacy-security`, `troubleshooting`.
Content requirements (facts the writer may not invent; verify the token wording against docs.github.com / docs.gitlab.com with WebFetch at implementation time and adjust only if the providers renamed things):
- `storage-github`: Gist source → fine-grained token with account permission **Gists: Read and write**, or classic token scope `gist`. Repo file → fine-grained token limited to the one repository with **Contents: Read and write** (Metadata: Read is added automatically); classic `repo` (private) or `public_repo`. Recommend an expiry and a token used only for Linkr. Secret Gists are unlisted, not private (Phase 1 copy). Tokens stay on this device, encrypted when encryption is on, sent only to api.github.com. How to revoke.
- `storage-gitlab`: personal/project access token scope **`api`** (needed to write snippets and repository files); `read_api` is enough for read-only. Self-managed: enter the instance URL (`https://gitlab.example.com`). Where to find the numeric project id. Snippet visibility private.
- `yaml-schema`: intro + `schemaMarkdown()` + a full minimal example file. `SCHEMA_FIELDS` covers every key in spec §8 (`version`, `settings.view`, `settings.openTabsConfirmAbove` default `15`, `settings.autosave` default `true`, `settings.iconService` `duckduckgo|google|none`, `settings.types[]` (`id name icon color domains`), `settings.tags.<tag>.color`, `settings.shortcuts`, `settings.theme` (and its Phase 4 keys `base mode tokens light dark slots layout background customCss presets`), `settings.smart[]` (`id name query`), `groups[]` (`id name icon color desc view sort added updated links groups theme`), link fields (`id url title short desc notes tags type icon color pinned archived preview source added updated`), `trash[]` (`item from deleted`)), plus the rules: ids optional (assigned on load), unknown keys preserved, comments best effort, shortnames unique, tags hierarchical by `/`, icon forms `emoji | lucide:x | simple:x | URL | data URI`.
- `troubleshooting`: popup blocked, token rejected (401/403), not found (404), offline, conflict, newer-file read-only, wrong passphrase, custom CSS off for a URL source.

- [ ] **Step 1: Failing tests** `help.test.ts`: ids unique and equal to the list above; every `related` id exists; every `[t](#/help/x)` link in bodies targets an existing id; `SCHEMA_FIELDS.map(f=>f.path)` contains each of `version`, `settings.openTabsConfirmAbove`, `settings.iconService`, `settings.theme.customCss`, `groups[].links[].short`, `groups[].links[].archived`, `trash[].deleted`; `searchHelp('token')[0].id` is `storage-github` or `storage-gitlab` and both are in the first 3; `searchHelp('operators')[0].id === 'search-operators'`; `searchHelp('')` length = topic count; `storage-github` body contains `Gists` and `Contents`; `storage-gitlab` body contains `` `api` ``.
- [ ] **Step 2: Failing tests** `HelpBody.test.tsx`: `'<img src=x onerror=alert(1)>'` renders as text (no `img` element); `'[GitHub](https://github.com)'` → `a[rel="noopener noreferrer"]`; `'[x](javascript:alert(1))'` → plain text, no `a`; `'[Views](#/help/views)'` → link with `href="#/help/views"`; code fences render `<pre><code>`.
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS. Commit `feat(help): add help topics, yaml schema reference and storage guides`.

---

### Task 4: Help panel, `?` key, inline help links

**Files:** Create `src/ui/help/HelpPanel.tsx`, `src/ui/help/HelpLink.tsx`, `src/ui/help/help.test.tsx`; Modify (consumes `useUi.openHelp/closeHelp` from Task 8), Shell, TopBar (Help button), Phase 3 `src/ui/commands.ts` + `useShellKeys` (action `help` → `openHelp('keyboard-shortcuts')`), Phase 3 `KeyboardHelp` (its table + rebinding UI becomes the body of the `keyboard-shortcuts` topic instead of its own dialog), hash router (`#/help` and `#/help/<id>` open the panel)

**Interfaces — Produces:**
```ts
function HelpPanel(): JSX.Element | null       // reads useUi().help; Phase 2 `Dialog` (wide) docked right
function HelpLink(p: { topic: string; children?: React.ReactNode }): JSX.Element  // small "?" button, label "Help: <topic title>"
```
Panel: right-side dialog 440 px (full-screen sheet < 768 px), `aria-labelledby`, focus on the search field, results list updates as you type (`searchHelp`), Enter/click opens a topic, Back returns to results keeping the query, related topics at the end, footer `Take the tour` (Task 5) and `Keyboard shortcuts`. `?` opens it unless focus is in an input, textarea, select, contenteditable or CodeMirror (`.cm-editor`). Esc closes and restores focus. Opening a topic updates the hash to `#/help/<id>` (replaceState) so links are shareable; closing restores the previous hash.

- [ ] **Step 1: Failing tests:** press `?` on the library → dialog `Help` open and search focused; type `token` → first result `Storage: GitHub` or `Storage: GitLab`; Enter → topic heading visible, hash `#/help/storage-github` (or gitlab); `?` typed inside the link form URL input → input value contains `?`, no dialog; `?` inside YAML editor → no dialog; Esc → closed, focus back on the element focused before; loading `#/help/yaml-schema` opens the YAML schema topic; `<HelpLink topic="search-operators"/>` click opens that topic.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(help): add searchable help panel on the ? key`.

---

### Task 5: First-run onboarding tour

**Files:** Create `src/ui/tour/tourSteps.ts`, `src/ui/tour/Tour.tsx`, `src/ui/tour/tour.css`, `src/ui/tour/tour.test.tsx`; Modify components to carry `data-tour` attributes, `App.tsx` (auto-start), HelpPanel (`Take the tour`), palette commands (Phase 3: `Take the tour`)

**Interfaces — Produces:**
```ts
interface TourStep { id: string; target: string | null; title: string; body: string }   // target = data-tour value; null = centered
const TOUR_STEPS: TourStep[]
type TourState = { status: 'unseen' | 'active' | 'done' | 'skipped'; step: number }       // localStorage 'linkr:tour'
function startTour(): void; function useTour(): TourState
function Tour(): JSX.Element | null
```
Steps (exact copy):
1. `welcome` · null · "Welcome to Linkr" · "Your bookmarks live in one YAML file that you own. This short tour shows the essentials."
2. `nav` · `nav` · "Groups" · "Nest groups as deep as you like. Drag links onto a group, or use Move to… from the keyboard."
3. `search` · `search` · "Find anything" · "Press ⌘K to search links, groups and commands. Operators like tag:, type: and domain: narrow results." (shortcut via `tipFor('search').shortcut`)
4. `add` · `add` · "Add links" · "Add a link here, or capture any page with the bookmarklet."
5. `detail` · `detail` · "Shortnames" · "Give a link a shortname and open it from the address bar with lr <shortname>."
6. `views` · `views` · "Views" · "Cards, Table, Start page and Columns. Each group remembers its view."
7. `yaml` · `yaml` · "Edit as YAML" · "The visual editor and the YAML stay in sync. Invalid YAML is never applied."
8. `status` · `status` · "Saving and sync" · "Changes save automatically. Connect GitHub or GitLab in Sources to use the same library on every device."
9. `appearance` · `appearance` · "Make it yours" · "Four built-in themes in light and dark. Every colour, font and layout value can be changed."
10. `help` · `help` · "Help is one key away" · "Press ? any time. You can replay this tour from Help."
Behaviour: non-modal card (`role="dialog"`, `aria-modal="false"`, labelled by its title), focus moves to the card heading on each step; buttons `Back`, `Next` (last: `Finish`), `Skip tour`; progress `3 of 10`; keys → / Enter next, ← back, Esc skip. Target highlighted with a 2 px `--focus` outline + scrolled into view (`behavior: 'auto'` under reduced motion, else `'smooth'`); target missing or not visible (`getClientRects().length === 0`) → card centered. Auto-starts once when status is `unseen` and a library has been opened from Welcome (not in `?demo=1` unless `surface` asks). Finish/Skip → status `done`/`skipped`, focus returns to the element focused before the tour.

- [ ] **Step 1: Failing tests:** fresh localStorage + Welcome "Start fresh" → tour dialog `Welcome to Linkr` with `1 of 10`; Next ×2 → `Find anything`, the search box has `data-tour-active`; Esc → closed, `linkr:tour` status `skipped`; Help → `Take the tour` → step 1 again; with `detail` target removed from the DOM, step 5 renders with class `centered`; Finish on step 10 → status `done`; reload (remount App) → no tour; reduced motion → `scrollIntoView` called with `behavior:'auto'`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add skippable onboarding tour`.

---

### Task 6: Empty states and contextual helper text

**Files:** Create `src/ui/empty.test.tsx`; Modify `src/ui/kit/EmptyState.tsx` (Phase 2: `{title, helper, children}`), LinkList/LinkTiles/TableView/StartView/MillerView, GroupTree, Trash view (Phase 2), search results + smart collections (Phase 3), SourceDialog, YamlEditor, SaveStatus, App (loading)

**Interfaces — Produces:** `EmptyState` extended backwards-compatibly to `(p: { title: string; helper: string; icon?: LucideIcon; actions?: { label: string; onClick(): void }[]; help?: string; children?: ReactNode })` (`role="status"`, actions as buttons, `HelpLink` when `help`). Below, the second string of each state is `helper`; where Phases 2–3 already wrote copy for a state, keep theirs unless it breaks the copy rules.
States and copy (exact):
- Empty library: "No links yet" · "Add your first link, import your browser bookmarks, or explore the sample collection." · actions `Add link`, `Import bookmarks`, `Load sample` · help `getting-started`.
- Empty group: "{name} is empty" · "Drag links here or add one." · `Add link`.
- No search results: "No links match “{query}”" · "Check the spelling or remove a filter." · `Clear search` · help `search-operators`.
- Empty smart collection: "Nothing matches this collection yet" · "Its query is {query}." · `Edit query` · help `smart-collections`.
- Empty trash: "Trash is empty" · "Deleted links and groups stay here for 30 days."
- No tags (nav section): "No tags yet. Add tags to links to filter by them."
- Archived hidden (list footer): "{n} archived links hidden" + button `Show archived` (sets query `is:archived`).
- No sources (SourceDialog): "Not connected to any storage" · "This library is saved in this browser only. Connect GitHub, GitLab or a file to use it on other devices." · help `storage-overview`.
- YAML editor notice (spec §9): "Visual edits may drop comments in your YAML."
- Loading (cache miss at startup): skeleton of 8 rows with `aria-busy="true"` and visually hidden "Loading your library…"; background refresh shows status chip "Checking {source} for changes…".
- Each storage error message (status chip details) ends with a `HelpLink` to `troubleshooting`.

- [ ] **Step 1: Failing tests:** empty collection → `No links yet` with three buttons, `Load sample` loads SAMPLE; empty group `Games` (cleared) → `Games is empty`; search `zzzz` → `No links match “zzzz”`, `Clear search` empties the box; trash empty text; archived link in Dev → `1 archived link hidden` (2 → `2 archived links hidden`) and `Show archived` shows it; status `error` chip details contain a `Help: Troubleshooting` button; startup with no cache shows `aria-busy="true"` until load.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add empty states and contextual helper text`.

---

### Task 7: Inline validation hints

**Files:** Create `src/model/validate.ts`, `src/model/validate.test.ts`, `src/ui/forms/Field.tsx`, `src/ui/forms/field.test.tsx`; Modify LinkForm, GroupForm, SourceDialog (GitHub/GitLab/URL forms), PassphraseDialog, Welcome gist form, TypesEditor/TagsEditor (Task 8), ThemePanel ColorField

**Interfaces — Produces:**
```ts
interface Check { error?: string; warning?: string; fix?: string }   // fix = suggested value offered as a button
function validateUrl(v: string): Check
function validateShort(v: string, c: Collection, selfId: Id | null): Check
function validateTag(v: string): Check
function validateColor(v: string): Check
function validateGithubToken(v: string): Check; function validateGitlabToken(v: string): Check
function validateGistId(v: string): Check
function validateHost(v: string): Check
function validatePassphrase(p: string, confirm: string): Check
function Field(p: { label: string; hint?: string; check?: Check; onFix?(v: string): void; children: React.ReactElement }): JSX.Element
```
Values (exact):
- URL: `''` → error `Enter a URL`; `javascript:alert(1)` → error `Only http, https, ftp, mailto and file links are allowed`; `example.com` → error `Add https:// to the start`, fix `https://example.com`; `https://ex ample.com` → error `This URL contains a space`.
- Short (`^[a-z0-9][a-z0-9_-]{0,31}$`): `''` → `{}`; `Rust Docs` → error `Use lowercase letters, numbers, - or _ only`, fix `rust-docs`; 33 chars → error `Use 32 characters or fewer`; taken → Phase 1 copy `Shortname "rs" is already used by Rust std docs`.
- Tag: `dev//rust` → error `Remove the empty part between the slashes`; `my tag` → error `Use - instead of spaces`, fix `my-tag`; `/dev` → fix `dev`.
- Color: `#12345` → error `Use a hex colour like #1F3FFF`; `#abc`, `#AABBCC`, `#AABBCC80` → `{}`.
- GitHub token: `''` → error `Paste a token`; `' ghp_x '` → fix `ghp_x`; `abc` → warning `GitHub tokens usually start with github_pat_ or ghp_`.
- GitLab token: `abc` → warning `GitLab tokens usually start with glpat-`.
- Gist id: `https://gist.github.com/u/0123456789abcdef0123` → fix `0123456789abcdef0123`; `xyz` → error `Paste a Gist id or Gist URL`.
- Host: `gitlab.example.com` → fix `https://gitlab.example.com`; `http://x` → error `Use an https:// address`.
- Passphrase: `short` → warning `Use at least 12 characters`; mismatch → error `Passphrases don’t match`.
`Field`: hint always rendered; error/warning replaces the hint text (warning prefixed by a non-colour icon); `aria-invalid` only for errors; `aria-describedby` → hint/message id; the fix renders as a button `Use {fix}`. Forms validate on blur, then on every change once a field has shown an error; submit focuses the first field with an error.

- [ ] **Step 1: Failing tests** `validate.test.ts`: every value listed above.
- [ ] **Step 2: Failing tests** `field.test.tsx`: LinkForm type `example.com`, blur → `Add https:// to the start` and button `Use https://example.com` → click sets the field; field has `aria-invalid="true"` and `aria-describedby` pointing at the message; submit with empty URL focuses the URL input; Welcome gist form accepts a pasted Gist URL via its fix.
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add inline validation hints with suggested fixes`.

---

### Task 8: Settings panel (general, types, tags)

**Files:** Create `src/store/ui.ts` (if Phase 2/3 already made a UI/dialog store, extend it to this interface instead), `src/store/ui.test.ts`, `src/ui/settings/SettingsPanel.tsx`, `src/ui/settings/TypesEditor.tsx`, `src/ui/settings/TagsEditor.tsx`, `src/ui/settings/settings.test.tsx`; Modify TopBar (button `Settings`), palette commands, existing dialogs (open/close through `useUi`)
If Phase 3's keyboard map already created a settings dialog, add these sections to it instead of a second panel.

**Interfaces — Produces:**
```ts
type DialogId = 'sources'|'import'|'export'|'passphrase'|'conflict'|'appearance'|'settings'|'autogroup'|'move-to'|'link-form'|'group-form'|'palette'|'popup-guide'|'open-tabs-confirm'
interface UiState { dialog: { id: DialogId; arg?: unknown } | null; help: { open: boolean; topicId: string | null }; openDialog(id: DialogId, arg?: unknown): void; closeDialog(): void; openHelp(topicId?: string): void; closeHelp(): void }
const useUi: UseBoundStore<StoreApi<UiState>>
```
`function SettingsPanel(): JSX.Element | null` (reads `useUi().dialog?.id === 'settings'`). `ui.test.ts`: `openDialog('settings')` → `dialog.id==='settings'`; `openHelp('views')` → `help {open:true, topicId:'views'}`; `closeDialog()` → `null`. Sections: **General** — Autosave switch (`settings.autosave`), Icon service select (DuckDuckGo / Google / None, with help text "Favicons for links without a bundled icon are fetched from this service. None keeps all requests on your device."), "Ask before opening more than [n] tabs" (`openTabsConfirmAbove`, 1–200), Default view (`settings.view`). **Types** — built-ins listed read-only; user types add/edit/delete (`id name icon color domains`, id `^[a-z0-9-]+$` unique). **Tags** — every tag in use with colour field (`settings.tags[tag].color`), "Reset" per tag. **Shortcuts** — button `Keyboard shortcuts` → `openHelp('keyboard-shortcuts')` (Phase 3 rebinding UI lives there). Every change one `store.edit`.

- [ ] **Step 1: Failing tests:** toggle Autosave off → `settings.autosave === false` and Ctrl+Z restores; set tabs threshold `0` → error `Use a number from 1 to 200`, store unchanged; add type `games` with domain `itch.io` → `linkType` of an itch.io link is `games`; duplicate type id → error `A type with id "games" already exists`; tag colour `#E4002B` for `dev/rust` → nav swatch uses it.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add settings panel for general options, types and tags`.

---

### Task 9: Spec completeness audit and CSP

**Files:** Create `src/spec.test.ts` (traceability), `docs/polish/spec-trace.md`; Modify `index.html` (CSP meta if absent)

- [ ] **Step 1:** Write `docs/polish/spec-trace.md`: one row per requirement in spec §2, §8–§14, §17 (≈80 rows: requirement · test file::test name or "manual: <step>" · status). Any requirement without a test or working UI → implement it now if under ~1 hour, else list it under "Open gaps" and report to the user before Task 12.
- [ ] **Step 2: Failing test** `spec.test.ts` reads `index.html` and asserts a `Content-Security-Policy` meta containing `default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'` (theme `<style>` and style attributes), `img-src 'self' https: data: blob:`, `connect-src 'self' https:`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`; and that `vite.config.ts` has `base: './'`.
- [ ] **Step 3:** Run → FAIL (if CSP missing). Add the meta. `npm run build && npx vite preview --port 4173`, load `?demo=1` in a browser with devtools: zero CSP violations in the console. Run → PASS. Commit `chore: add spec traceability and content security policy`.

---

### Task 10: Surface registry and screenshot tooling

**Files:** Create `src/dev/surfaces.ts`, `src/dev/surfaces.test.tsx`, `scripts/surfaces.txt`, `scripts/shots.sh`, `scripts/contact-sheet.mjs`; Modify `src/App.tsx` (run `SURFACES[surface].setup` after first render when `?demo=1&surface=`)

**Interfaces:**
- Consumes: `useUi` (Task 8) to open dialogs/help; existing store `load`/`select`/`setStatus`.
- Produces:
```ts
interface Surface { id: string; viewports: ('desktop'|'mobile')[]; setup(): void | Promise<void> }
const SURFACES: Record<string, Surface>
```
After setup, App sets `document.body.dataset.surfaceReady = 'ok'`, or `'failed:<message>'` if setup throws (rendering an obvious red banner `Surface setup failed: …`).
Surface list (ids exact; `m` = mobile only; others both viewports):
- First run: `welcome`, `welcome-gist`, `welcome-url`.
- Library: `cards-list`, `cards-tiles`, `view-table`, `view-start`, `view-miller`, `lens-domain`, `lens-tag`, `detail-link`, `detail-group`, `empty-library`, `empty-group`, `archived-hidden`, `loading`, `mobile-drawer` (m), `mobile-move-to` (m), `table-10k`.
- Editing: `link-add`, `link-errors`, `group-edit`, `group-appearance`, `yaml-editor`, `yaml-error`, `move-to`, `undo-toast`.
- Search (Phase 3): `palette`, `palette-commands`, `search-results`, `search-empty`, `filter-chips`, `smart-collection`, `smart-empty`, `keyboard-map`.
- Data (Phase 2): `import`, `import-dedup`, `export`, `trash`, `trash-empty`.
- Sync: `sources`, `source-github`, `source-gitlab`, `passphrase`, `conflict`, `status-saving`, `status-offline`, `status-error`, `read-only`, `popup-guide`, `open-tabs-confirm`, `update-available`.
- Capture (Phase 3): `setup-page` (Phase 3 `#/setup`: bookmarklet + go-links), `go-miss`, `add-page` (`#/add`).
- Appearance (Phase 4): `appearance-theme`, `appearance-colors` (with a failing-contrast hint), `appearance-type`, `appearance-shape`, `appearance-layout`, `appearance-background`, `appearance-slots`, `appearance-presets`, `appearance-css`, `css-consent`, `group-override`, `autogroup`, `autogroup-empty`.
- Help: `help-index`, `help-search`, `help-yaml-schema`, `help-github`, `help-gitlab`, `tour-start`, `tour-mid`, `tooltip`, `settings-general`, `settings-types`.
`scripts/surfaces.txt`: one line `<id> <desktop,mobile|mobile>` per surface. `scripts/shots.sh <pass> [--only id,id] [--base http://localhost:4173]`: for each surface × theme × mode, runs `impeccable shot "$BASE/?demo=1&theme=$t&mode=$m&surface=$id" --viewport <1440x900,390x844 or 390x844> --out .impeccable/shots/pass-$pass/$id/$t-$m`, 4 in parallel (`xargs -P 4`), appending failures to `.impeccable/shots/pass-$pass/failures.txt`. `scripts/contact-sheet.mjs <pass>` writes `.impeccable/shots/pass-<pass>/index.html`: one row per surface, columns theme × mode × viewport, failed cells marked `FAILED`.

- [ ] **Step 1: Failing tests** `surfaces.test.tsx`: ids in `SURFACES` equal ids in `scripts/surfaces.txt` (read with `fs`); for every surface: render `<App />` with `?demo=1&surface=<id>` (stub `location.search`), await setup → `document.body.dataset.surfaceReady === 'ok'`; spot checks: `help-github` shows heading `Storage: GitHub`; `conflict` shows the conflict dialog; `tour-mid` shows `5 of 10`; `table-10k` renders fewer than 100 `tbody tr`; a fake surface whose setup throws → `surfaceReady` starts with `failed:`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Smoke the script: `npm run build && npx vite preview --port 4173 &` then `scripts/shots.sh 0 --only welcome,cards-list` → 2 surfaces × 8 theme-modes produce PNGs at both sizes; `node scripts/contact-sheet.mjs 0` → index.html opens and shows them. Commit `chore: add surface registry and screenshot tooling`.

---

### Task 11: End-to-end verification flows

**Files:** Create `src/e2e/harness.tsx`, `src/e2e/a11y.ts`, `src/e2e/firstrun.flow.test.tsx`, `src/e2e/sync.flow.test.tsx`, `src/e2e/data.flow.test.tsx`, `src/e2e/search.flow.test.tsx`, `src/e2e/appearance.flow.test.tsx`, `src/e2e/keyboard.flow.test.tsx`; Modify `package.json` (`axe-core` dev dep; script `"e2e": "vitest run src/e2e"`), `docs/LEDGER.md`

**Interfaces — Produces:**
```ts
function bootApp(opts?: { url?: string; routes?: Record<string, (req: Request) => Response | Promise<Response>>; reducedMotion?: boolean }): Promise<{ user: UserEvent; reboot(): Promise<void> }>   // reboot = unmount + remount keeping fake-indexeddb + localStorage (a page reload)
function mockApi(routes: Record<string, (req: Request) => Response | Promise<Response>>): { calls: Request[] }   // keys 'METHOD url-prefix'
async function expectNoA11yViolations(el: HTMLElement): Promise<void>   // axe-core, rule 'color-contrast' disabled (jsdom has no layout; contrast is covered by token tests + screenshots)
```
- [ ] **Step 1:** `npm i -D axe-core`; ledger line `2026-12-05 · axe-core (dev) · automated WCAG rule checks in Vitest flows; Playwright not installed (user constraint) · alternative vitest-axe rejected (thin wrapper)`.
- [ ] **Step 2: Write the flows** (each a `describe` with these exact checks):
  - firstrun: Welcome → Start fresh → tour appears → Skip → add group `Dev` → add link `https://doc.rust-lang.org/std/` title `Rust std docs` short `rs` → `reboot()` → link still there, no tour.
  - sync: Connect GitHub Gist with token `github_pat_test` (mocked `POST https://api.github.com/gists` → id `abc123…`) → edit title → after 2 s a `PATCH /gists/<id>` whose body YAML contains the new title; remote changed version + non-overlapping edit → auto-merge (two PATCH calls); overlapping edit → conflict dialog → Keep all mine → saved; 401 → status error text contains `Token` and a `Help: Troubleshooting` button; encryption on → stored body `isEncrypted`; reboot → passphrase prompt; wrong passphrase → `Wrong passphrase`.
  - data: import a Netscape HTML fixture with a duplicate (`https://www.github.com/?utm_source=x` vs `https://github.com`) → dedup prompt → Skip → one GitHub link; export HTML contains `<DT><A HREF="https://github.com"`; delete group → Trash shows it → Restore → back in place.
  - search: `tag:dev/rust type:docs` → only Rust std docs; save as smart collection `Rust docs` → nav item with count 1; ⌘K `rs` → first result Rust std docs, Enter → `window.open`; `#/go?q=rs` → `location.replace` called with the url; `#/go?q=zzz` → palette open with `zzz`.
  - appearance: Appearance → Index Grid → Dark → reboot → `html[data-theme="index-grid"][data-mode="dark"]`; device-only Terminal Yellow → YAML unchanged; Auto-group Dev by domain → Undo → identical YAML text; custom CSS `a{color:red}` → `style#lr-custom`.
  - keyboard: from page load, using only `user.keyboard`/`user.tab`: reach the search, open palette, select a link, `e` edit, change title, Enter save, Esc, `j`/`k`, `o` (confirm mocked) opens tabs, `?` help, Esc; at each step `document.activeElement` is visible (not `body`) and after every Esc focus returns to the opener. `expectNoA11yViolations` on the library, each dialog and the help panel.
- [ ] **Step 3:** Run `npm run e2e` → fix product bugs found (each fix gets its own `fix:` commit with the failing flow as its test). Run → PASS. Commit `test(e2e): add end-to-end verification flows`.

---

## POLISH PROTOCOL (used by Tasks 12–14)

1. **Build what users get:** `npm run build && npx vite preview --port 4173` (production build, service worker on).
2. **Shoot everything:** `scripts/shots.sh <n>` → every surface (Task 10 list) × 4 themes × light/dark × its viewports; then `node scripts/contact-sheet.mjs <n>`. `failures.txt` must be empty before critique (a failed surface is a P0).
3. **Critique every surface** on the contact sheet (use the `impeccable` skill's critique/audit mode on each row), recording findings in `docs/polish/pass-<n>.md` as rows `surface · theme-mode-viewport · criterion · finding · severity · fix commit`. Criteria:
   - **Design vs mockup:** library surfaces against `docs/design/themes/<theme>.html` at 1440×900 in the native mode (spacing, type scale, alignment, signature elements per spec §13 distinctness table); derived mode keeps grid, accent rule, header style; non-mocked surfaces (dialogs, panels, help, tour) use the same tokens, radius, borders, buttons as the theme's library surface.
   - **WCAG AA:** text 4.5:1 (large 3:1), 1.4.11 control borders / focus rings / selected states / meaningful icons 3:1 (check token pairs with `contrast()`; sample suspicious pixels from the PNG), reflow at 390 with no horizontal scroll except tables, targets ≥ 24 px, focus visible and not hidden under sticky bars.
   - **Keyboard:** `keyboard.flow.test.tsx` green; for the surface, tab order follows visual order, Esc and focus return work.
   - **Copy:** Global Constraints copy rules; consistent terms; numbers and plurals (`1 link`, `2 links`).
   - **Motion:** ≤ 200 ms, no layout shift, reduced motion honoured (`bootApp({reducedMotion:true})`).
   - **States:** the surface's empty, loading and error variants exist and read well (Task 6 copy).
   Severity: **P0** broken/inaccessible/data risk · **P1** visible defect, mismatch with mockup, inconsistency · **P2** refinement.
4. **Fix** all P0 and P1 in the pass (P2: fix or carry to the next pass log with a reason). Each fix with a regression test when it is testable (token pair, aria, copy text, layout class); commits `fix(ui): …` / `style(theme): …`.
5. **Re-shoot** changed surfaces: `scripts/shots.sh <n> --only <ids>`; confirm each finding closed in the log.
6. **Gate:** `npm run check && npm run build && npm run e2e` green; commit `chore(polish): complete pass <n>`.

---

### Task 12: Polish pass 1 — function, accessibility, states

Run the POLISH PROTOCOL with `n = 1`, weighting critique toward: anything broken or missing, WCAG failures (all of them), keyboard traps, missing empty/loading/error states, copy that blames the user or is unclear.
- [ ] **Step 1:** Protocol steps 1–2. **Step 2:** Step 3 (log every surface, even "no findings"). **Step 3:** Step 4 fixes. **Step 4:** Step 5 re-shoot. **Step 5:** Step 6 gate + commit.

### Task 13: Polish pass 2 — fidelity, typography, responsive, copy

Run the POLISH PROTOCOL with `n = 2`, weighting toward: pixel fidelity to each mockup (grid alignment, type sizes, spacing rhythm), each theme's derived mode, mobile 390 layouts (drawer, sheets, tables), copy consistency across all surfaces. Pass-1 P2 carry-overs first.
- [ ] **Steps 1–5:** as Task 12 with `n = 2`.

### Task 14: Polish pass 3 — details, motion, consistency, scale

Run the POLISH PROTOCOL with `n = 3`, weighting toward: hover/active/focus/disabled states on every control, icon optical sizes, alignment to the theme grid, motion timing, cross-theme consistency of standard controls, and scale (`table-10k`, a 10k-link library in cards and search: no visible jank, < 100 rendered rows). Exit criterion: zero open P0/P1 in `pass-3.md`.
- [ ] **Steps 1–5:** as Task 12 with `n = 3`.

---

### Task 15: Final verification and release 1.0.0

**Files:** Modify `README.md` (features, themes, storage setup links to in-app help, keyboard shortcuts, self-hosting), `package.json` (version `1.0.0`), `docs/polish/spec-trace.md` (all rows `pass`)

- [ ] **Step 1:** `npm ci && npm run check && npm run build && npm run e2e` → all green; `find src -name '*.ts*' -exec wc -l {} + | sort -n | tail -3` → largest < 500.
- [ ] **Step 2:** `npx vite preview --port 4173`; `scripts/shots.sh final` → contact sheet reviewed, no `FAILED`, no open P0/P1. Manual smoke with a real throwaway GitHub token and GitLab token: create Gist/snippet, edit on two browsers, conflict path, encryption, offline reload (devtools offline), go-link from the address bar in Chrome and Firefox, bookmarklet on a real page.
- [ ] **Step 3:** CI pipeline (GitHub Actions + `.gitlab-ci.yml`) passes on the release branch.
- [ ] **Step 4:** Commit `docs: complete readme for 1.0`, then `chore: release 1.0.0`.

---

## Waves

Parallel tasks within a wave create disjoint files; their edits to shared components (TopBar, Shell, forms, dialogs) are merged one at a time (rebase before commit).

| Wave | Tasks | Mode |
|---|---|---|
| 1 | 1 (Tooltip), 3 (help content), 7 (validation), 8 (settings panel) | parallel |
| 2 | 2 (tooltip coverage — after 1, 8), 4 (help panel — after 3, 8) | parallel |
| 3 | 5 (tour — after 4), 6 (empty states — after 4), 9 (spec audit + CSP) | parallel |
| 4 | 10 (surfaces + tooling), 11 (e2e flows) | parallel |
| 5 | 12 → 13 → 14 | strictly sequential (each pass reviews the previous pass's result) |
| 6 | 15 | sequential |
