# Linkr Phase 4 (Theming, Views, Auto-group) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A theming engine (tokens → CSS variables, slots, presets, per-device and per-group overrides, sanitized scoped custom CSS) with the four built-in themes in light and dark matching the mockups, plus views D (table), B (start page), C (Miller columns), view modes (tree/domain/tag/type/flat) and auto-group by scope with preview and one-step undo.

**Architecture:** A theme is data: `ThemeDef` (slots + layout + light/dark token maps). `resolveTheme()` folds built-in → preset → `settings.theme` (synced) → device override → URL params into one `ResolvedTheme`; `applyTheme()` writes it as CSS custom properties in one `<style id="lr-theme">` plus `data-*` attributes on `<html>`. Theme CSS files select on those attributes, so components stay theme-agnostic; slots switch a few components (header, shortname, tags, glyph). Views and auto-group are pure functions over the `Collection` with thin React components on top.

**Tech Stack:** As Phase 1 (React 19, TS strict, Tailwind v4, zustand + immer, `yaml`, `idb-keyval`, `lucide-react`, Vitest + Testing Library). New: `@fontsource/archivo`, `@fontsource/archivo-black`, `@fontsource/rethink-sans`, `@fontsource/hanken-grotesk` (Task 3, ledger note). Screenshots: `/home/user/.claude/skills/impeccable/scripts/impeccable shot <url> --viewport 1440x900,390x844 --out <dir>`.

**Spec:** `docs/superpowers/specs/2026-12-05-linkr-design.md` — read §8, §12 (Views, Auto-group), §13 (all), §14 (custom CSS), §16 before starting. Mockups: `docs/design/themes/*.html`. `PRODUCT.md` (customization list, AA contrast).

## Global Constraints

- Every source file under 500 lines; one responsibility per file. `npm run check` green before every commit.
- Conventional commits, each ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- All theme values live in `settings.theme` (synced); per-device override in idb-keyval key `device:theme`; local background images in idb `bg:<id>` (never in the file).
- Theme ids exactly: `catalog-number` (default), `index-grid`, `construction-grid`, `terminal-yellow`. Modes `light | dark | system`; default `system`.
- Slots exactly (spec §13): header `plain | monumental-count | sign-band | header-plane`; shortname `pill | catalog-number | gate-code`; grid `none | faint | visible` + cell px; tags `chip | colour-strip`; icons `favicon | pictogram`; accent rule `everywhere | active-path-only`.
- Navigation, panels and standard controls are identical across themes; themes change tokens, slots and CSS only.
- Distinctness (spec §13): no two built-ins share ground + accent + link layout in the same mode; each theme's derived mode keeps its grid, accent rule and header style. Index Grid ≠ Construction Grid on mode, grid kind, accent, type, header, link layout.
- WCAG AA on every built-in theme × mode: text 4.5:1, non-text UI (control borders, focus ring) 3:1 (1.4.11). Where a mockup value fails, the token table below already carries the corrected value — use the table, not the mockup.
- Custom CSS: sanitized, scoped under `[data-lr-root]`, and off for non-own sources until allowed on this device (spec §14).
- Undo: every theme edit, per-group override and auto-group is exactly one `store.edit` (one undo step).
- Existing CSS variable names from `src/ui/theme/tokens.css` are kept (`--bg --fg --fg-2 --fg-3 --line --line-2 --line-3 --hover --sel --chip --focus --ok --warn --bad --sans --mono`); new tokens add to them.
- Screenshots go to `.impeccable/shots/phase4/…` (already gitignored). Dev server: `npm run dev -- --port 5173`.

## Review Focus

1. Hand-edited `settings.theme` with junk (unknown base, bad enum, `red;}body{display:none}` as a token) → app renders with the default/remaining values and lists issues; never a blank or broken page. (Task 2)
2. Custom CSS that escapes its scope (`} body{…} {`), imports remote CSS, or uses `url(javascript:…)` → removed with a visible problem list; nothing outside `[data-lr-root]` is styled. (Task 11)
3. User overrides that break contrast (e.g. `fg: #333333` on a dark ground) → inline "below AA" hint in the panel at the moment of editing, not a silent unreadable UI. (Task 14)
4. Auto-group on a scope where no bucket reaches 2 links, or where a subgroup of that name already exists → "Nothing to group" message / links merged into the existing subgroup, never duplicate groups; one undo restores everything. (Task 20)
5. Table view with 10k links → stays responsive: fewer than 100 rows in the DOM, keyboard selection scrolls the selected row into view. (Task 17)

---

## File Map

```
src/theme/types.ts            ThemeId, Mode, ThemeSlots, Layout, Background, ThemeSettings, ThemeDef, ResolvedTheme, Preset
src/theme/tokens.ts           TOKEN_KEYS, Tokens, tokenVar(), isSafeTokenValue()
src/theme/builtins/*.ts       catalog-number.ts, index-grid.ts, construction-grid.ts, terminal-yellow.ts, index.ts (BUILTINS)
src/theme/contrast.ts         contrast(), luminance()
src/theme/resolve.ts          normalizeThemeSettings(), resolveTheme()
src/theme/apply.ts            themeCss(), applyTheme()
src/theme/device.ts           getDeviceTheme(), setDeviceTheme()
src/theme/useTheme.ts         useThemeController(), useResolvedTheme(), useSlots()
src/theme/edit.ts             setThemeField()
src/theme/fonts.ts            loadThemeFonts()
src/theme/background.ts       backgroundVars(), isSafeImageUrl(), local image store
src/theme/customCss.ts        sanitizeCss(), scopeCss(), cssAllowed(), cssHash()
src/theme/presets.ts          BUILTIN_PRESETS, makePreset(), presetToYaml(), presetFromYaml()
src/theme/groupOverride.ts    groupOverride(), groupVars()
src/urlParams.ts              parseUrlParams()  (theme, mode, demo, surface)
src/pwa-options.ts, src/pwa.ts PWA_OPTIONS, registerPwa()
src/views/registry.ts         ViewId, VIEWS, effectiveView()
src/views/lens.ts             Lens, bucketLinks()
src/model/linkType.ts         linkType(), typeName() — thin wrappers over Phase 3 `effectiveType`/`allTypes` (src/model/detect.ts)
src/model/autogroup.ts        planAutoGroup(), applyAutoGroup()
src/ui/slots/                 ShortName.tsx, TagDisplay.tsx, LinkGlyph.tsx, GroupHeader.tsx, GridNumeral.tsx
src/ui/views/                 LinkTiles.tsx, TableView.tsx, windowRange.ts, StartView.tsx, MillerView.tsx, ViewSwitcher.tsx
src/ui/theme-panel/           ThemePanel.tsx, fields.tsx, sections-look.tsx, sections-layout.tsx, sections-advanced.tsx
src/ui/BackgroundLayer.tsx, src/ui/CustomCssStyle.tsx, src/ui/AutoGroupDialog.tsx, src/ui/GroupAppearance.tsx
src/ui/theme/slots.css        grid backgrounds, tag strips, accent rule, density, sidebar placement
src/ui/theme/themes/<id>.css  per-theme structure CSS scoped by [data-theme='<id>']
docs/LEDGER.md                dependency ledger (create if absent)
Tests: next to each file as *.test.ts(x)
```

## Token table (exact values; `—` = same as bg/fg rule in Notes)

| token | CN dark | CN light | IG dark | IG light | CG light | CG dark | TY light | TY dark |
|---|---|---|---|---|---|---|---|---|
| bg | #0E0E0E | #F7F7F5 | #0E0E0E | #F2F1EC | #FFFFFF | #0A0C1A | #F5F5F2 | #141414 |
| surface | #0E0E0E | #F7F7F5 | #121417 | #FFFFFF | #FFFFFF | #0A0C1A | #FFFFFF | #1C1C1C |
| fg | #F2F2F2 | #111111 | #F2F2F2 | #0E0E0E | #111111 | #F5F6FF | #111111 | #F5F5F2 |
| fg2 | #CFCFCF | #333333 | #C9CDD3 | #2E3238 | #222222 | #DADDF5 | #2A2A27 | #DADAD4 |
| fg3 | #A3A3A3 | #5C5C5C | #9AA0A8 | #555A61 | #444444 | #B4BAD9 | #55554F | #B0B0A8 |
| line | rgba(242,242,242,.2) | rgba(17,17,17,.2) | #262A31 | #D9D7D0 | #111111 | #F5F6FF | #DCDCD6 | #2E2E2B |
| line3 (control border) | #7A7A7A | #7A7A78 | #5C636E | #7E8188 | #111111 | #F5F6FF | #7D7D77 | #85857F |
| accent | #F2F2F2 | #111111 | #FF4F1F | #FF4F1F | #1F3FFF | #3D5AFF | #FFCE00 | #FFCE00 |
| onAccent | #0E0E0E | #F7F7F5 | #000000 | #000000 | #FFFFFF | #FFFFFF | #111111 | #111111 |
| sel / onSel | rgba(242,242,242,.08) / fg | rgba(17,17,17,.07) / fg | accent / #000000 | accent / #000000 | accent / #FFFFFF | accent / #FFFFFF | accent / #111111 | accent / #111111 |
| focus | #00A3E0 | #0077A8 | #00A3E0 | #0069A6 | #FF2A1F | #FF5A4F | #8A6D00 | #FFCE00 |
| nav / onNav | bg / fg | bg / fg | bg / fg | bg / fg | bg / fg | bg / fg | #1E1E1E / #FFFFFF | #000000 / #F5F5F2 |
| gridLine | line | line | #2C3442 | #C9C6BD | #D6DCFF | #1E2550 | line | line |
| marker | — | — | — | — | #FF2A1F | #FF5A4F | — | — |
| radius | 2px | 2px | 0 | 0 | 0 | 0 | 6px | 6px |
| rowH | 48px | 48px | 48px | 48px | 48px | 48px | 64px | 64px |

Shared: `tag1..tag4` = `#E4002B #00A3E0 #FFC72C #00B140` (all themes); `ok #00B140`, `warn #FFC72C`, `bad #E4002B` (light modes `bad #C8001F`); `hover` = fg at 5% (dark) / 4% (light); `chip` = fg at 14% / 8%; `line2` = fg at 14%; `marker` defaults to `bad` where `—`. Fonts: CN `sans` Manrope, `mono` JetBrains Mono, `display` Manrope · IG `sans` Archivo, `display` "Archivo Black", `mono` JetBrains Mono · CG all three "Rethink Sans" · TY all three "Hanken Grotesk". Each family gets a fallback stack (`, system-ui, sans-serif` / `, ui-monospace, monospace`). Other defaults for every theme: `fontSize 13px` (TY 14px), `tracking 0`, `space 8px`, `iconSize 16px`, `cardW 168px`, `borderW 1px` (TY 1.5px), `shadow none`, `surfaceAlpha 1`, `surfaceBlur 0px`.

Slots / layout per theme:

| | header | shortname (prefix) | grid (cell) | tags | icons | accent rule | detailPlot | cardStyle |
|---|---|---|---|---|---|---|---|---|
| catalog-number | plain | catalog-number (`LR-`) | none (24) | colour-strip | favicon | everywhere | pulse | list |
| index-grid | monumental-count | catalog-number (`LR-`) | faint (24) | colour-strip | favicon | active-path-only | none | list |
| construction-grid | header-plane | pill | visible (24) | chip | favicon | everywhere | none | tile |
| terminal-yellow | sign-band | gate-code | none (24) | chip | pictogram | everywhere | none | list |

Native modes: CN dark, IG dark, CG light, TY light. Layout defaults for all: sidebar `left`, columns `auto`, density `comfortable`, cardFields `['short','icon','domain','type','tags']`.

---

### Task 1: Theme model, tokens, built-in themes, contrast

**Files:** Create `src/theme/types.ts`, `src/theme/tokens.ts`, `src/theme/contrast.ts`, `src/theme/builtins/{catalog-number,index-grid,construction-grid,terminal-yellow,index}.ts`, `src/theme/contrast.test.ts`, `src/theme/builtins.test.ts`

**Interfaces — Produces:**
```ts
// types.ts
type ThemeId = 'catalog-number' | 'index-grid' | 'construction-grid' | 'terminal-yellow'
type Mode = 'light' | 'dark' | 'system'
interface ThemeSlots { header: 'plain'|'monumental-count'|'sign-band'|'header-plane'; shortname: 'pill'|'catalog-number'|'gate-code'; shortPrefix: string; grid: 'none'|'faint'|'visible'; gridCell: number; tags: 'chip'|'colour-strip'; icons: 'favicon'|'pictogram'; accentRule: 'everywhere'|'active-path-only'; detailPlot: 'none'|'pulse' }
type CardField = 'short'|'icon'|'domain'|'type'|'tags'|'desc'|'added'|'updated'
interface Layout { sidebar: 'left'|'right'|'floating'|'hidden'; columns: number | 'auto'; cardStyle: 'list'|'tile'|'icon'|'preview'; cardFields: CardField[]; density: 'compact'|'comfortable' }
interface Background { kind: 'none'|'solid'|'gradient'|'image'|'local'; value?: string; blur?: number; dim?: number; tint?: string }
interface ThemeSettings { base?: string; mode?: Mode; tokens?: Partial<Tokens>; light?: Partial<Tokens>; dark?: Partial<Tokens>; slots?: Partial<ThemeSlots>; layout?: Partial<Layout>; background?: Background; customCss?: string; presets?: Preset[] }
interface Preset { id: string; name: string; theme: Omit<ThemeSettings, 'presets'> & { base: ThemeId } }
interface ThemeDef { id: ThemeId; name: string; native: 'light'|'dark'; slots: ThemeSlots; layout: Layout; light: Tokens; dark: Tokens }
interface ResolvedTheme { id: ThemeId; mode: 'light'|'dark'; slots: ThemeSlots; layout: Layout; tokens: Tokens; background: Background; customCss: string; issues: string[] }
// tokens.ts
const TOKEN_KEYS = ['bg','surface','fg','fg2','fg3','line','line2','line3','hover','sel','onSel','chip','accent','onAccent','focus','ok','warn','bad','marker','nav','onNav','gridLine','tag1','tag2','tag3','tag4','sans','mono','display','fontSize','tracking','radius','rowH','space','iconSize','cardW','borderW','shadow','surfaceAlpha','surfaceBlur'] as const
type TokenKey = typeof TOKEN_KEYS[number]; type Tokens = Record<TokenKey, string>
function tokenVar(k: TokenKey): string          // camel → kebab, digit split: fg2 → --fg-2, onAccent → --on-accent, tag1 → --tag-1
function isSafeTokenValue(v: string): boolean   // false if contains ; { } < > url( expression( or length > 200
// contrast.ts
function contrast(fg: string, bg: string): number   // WCAG ratio; accepts #rgb, #rrggbb, rgba(); rgba composited over bg
// builtins/index.ts
const BUILTINS: Record<ThemeId, ThemeDef>; const DEFAULT_THEME_ID: ThemeId = 'catalog-number'
```
Values: Token table + Slots/layout table above. Write each theme's two token maps by spreading a shared `base` object from `builtins/index.ts` so per-theme files stay short.

- [ ] **Step 1: Failing tests** `contrast.test.ts`: `contrast('#000000','#FFFFFF')` ≈ 21 (`toBeCloseTo(21, 1)`); `contrast('#777777','#FFFFFF')` ≈ 4.48 (`toBeCloseTo(4.48, 2)`); `contrast('rgba(0,0,0,0.5)','#FFFFFF')` ≈ `contrast('#808080','#FFFFFF')` (±0.05); `tokenVar('fg2')==='--fg-2'`, `tokenVar('onAccent')==='--on-accent'`, `tokenVar('tag1')==='--tag-1'`, `tokenVar('bg')==='--bg'`; `isSafeTokenValue('#fff')` true, `isSafeTokenValue('red;}body{x')` false, `isSafeTokenValue('url(x)')` false.
- [ ] **Step 2: Failing tests** `builtins.test.ts`, looping every theme × mode: every `TOKEN_KEYS` key present; `contrast(fg,bg)`, `contrast(fg2,bg)`, `contrast(fg3,bg)`, `contrast(onAccent,accent)`, `contrast(onSel, sel===accent?accent:bg)`, `contrast(onNav,nav)` all `>= 4.5`; `contrast(focus,bg)` and `contrast(line3,bg)` `>= 3`. Distinctness: for each mode, the triples `(bg, accent, layout.cardStyle)` are unique across the 4 themes; IG vs CG differ in `native`, `slots.grid`, `slots.header`, `light.accent`, `dark.accent`, `light.sans`, `layout.cardStyle`; `BUILTINS[DEFAULT_THEME_ID].name === 'Catalog Number'`.
- [ ] **Step 3:** Run `npx vitest run src/theme` → FAIL. Implement. Run → PASS.
- [ ] **Step 4:** Commit `feat(theme): add theme model, tokens and four built-in themes`.

---

### Task 2: Resolve and apply themes; URL params; device override

**Files:** Create `src/theme/resolve.ts`, `src/theme/apply.ts`, `src/theme/device.ts`, `src/theme/useTheme.ts`, `src/urlParams.ts`, `src/theme/resolve.test.ts`, `src/theme/apply.test.ts`, `src/urlParams.test.ts`; Modify `src/model/types.ts` (`Settings.theme: ThemeSettings`, add `view?: ViewId` — import type from `src/views/registry.ts` once Task 16 lands; until then `view?: string`), `src/ui/Shell.tsx` (replace `useColorMode` with `useThemeController()`), `src/main.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces:
```ts
function normalizeThemeSettings(raw: unknown): { theme: ThemeSettings; issues: string[] }
function resolveTheme(input: { settings: unknown; device: ThemeSettings | null; url: ThemeSettings | null; systemDark: boolean }): ResolvedTheme
function themeCss(t: ResolvedTheme): string                 // ':root{--bg:#0E0E0E;…}' one declaration per token
function applyTheme(t: ResolvedTheme, doc?: Document): void
function getDeviceTheme(): Promise<ThemeSettings | null>; function setDeviceTheme(t: ThemeSettings | null): Promise<void>  // idb 'device:theme'
function useThemeController(): ResolvedTheme              // subscribes to store settings.theme, device theme, matchMedia, URL; stores result in a tiny zustand slice
function useResolvedTheme(): ResolvedTheme; function useSlots(): ThemeSlots   // read-only selectors for components
interface UrlParams { theme: ThemeSettings | null; demo: boolean; surface: string | null }
function parseUrlParams(search: string): UrlParams         // ?theme=<id>&mode=<mode>&demo=1&surface=<id>
```
Precedence (later wins): `BUILTINS[base]` → user preset (when `base` is a preset id in `settings.theme.presets`, use its `theme.base` built-in then its fields) → `settings.theme` → device → URL. Tokens: built-in `[mode]` → `tokens` → `light`/`dark` for the resolved mode. `mode: 'system'` → `systemDark`. Invalid entries are dropped with issues: unknown base → `Unknown theme "nope", using Catalog Number`; bad enum → `Unknown value "x" for slots.header`; unsafe token → `Unsafe value for accent`. Never throws.
`applyTheme`: one `<style id="lr-theme">` (created once, text replaced); `<html>` gets `data-theme`, `data-mode`, `data-header`, `data-shortname`, `data-grid`, `data-tags`, `data-icons`, `data-accent-rule`, `data-sidebar`, `data-card-style`, `data-density`, style `color-scheme`; `<meta name="theme-color">` content = bg; writes `themeCss` to localStorage `linkr:theme-css` + attributes to `linkr:theme-attrs` (JSON). `main.tsx` replays those two keys before first render (no flash); falls back to the existing system-mode line when absent.
`App`: when `parseUrlParams(location.search).demo` → `store.load(SAMPLE)`, skip Welcome and sources, never save (used by screenshots and help "Try the sample").

- [ ] **Step 1: Failing tests** `resolve.test.ts`: `resolveTheme({settings:{},device:null,url:null,systemDark:true})` → `id 'catalog-number'`, `mode 'dark'`, `tokens.bg '#0E0E0E'`; `systemDark:false` → `'#F7F7F5'`; `{base:'index-grid',mode:'light'}` → `tokens.bg '#F2F1EC'`, `slots.header 'monumental-count'`; `{tokens:{accent:'#00FF00'}}` → accent `'#00FF00'`; `{dark:{bg:'#000000'}}` with systemDark true → `'#000000'`, false → `'#F7F7F5'`; device `{base:'terminal-yellow'}` beats settings `{base:'index-grid'}`; url `{base:'construction-grid',mode:'dark'}` beats device; `{base:'nope'}` → catalog-number and issues contain `Unknown theme "nope"`; `{tokens:{accent:'red;}body{display:none'}}` → accent is CN default and issue `Unsafe value for accent`; `{slots:{header:'x'}}` → `'plain'` + issue; settings `'garbage'` (string) → defaults, no throw; preset base `{base:'p_x', presets:[{id:'p_x',name:'Mine',theme:{base:'index-grid',tokens:{fg:'#EEEEEE'}}}]}` → id `index-grid`, fg `#EEEEEE`.
- [ ] **Step 2: Failing tests** `apply.test.ts`: after `applyTheme(resolved)` twice → exactly one `style#lr-theme`, its text contains `--on-accent:`; `document.documentElement.dataset.header === 'plain'`, `.dataset.theme === 'catalog-number'`; localStorage `linkr:theme-css` equals `themeCss(resolved)`. `urlParams.test.ts`: `parseUrlParams('?theme=index-grid&mode=dark&demo=1&surface=help')` → `{theme:{base:'index-grid',mode:'dark'}, demo:true, surface:'help'}`; `parseUrlParams('')` → `{theme:null, demo:false, surface:null}`; `?mode=dark` alone → `{theme:{mode:'dark'}}`; `?theme=evil` → theme `{base:'evil'}` (resolve reports it).
- [ ] **Step 3:** Run → FAIL. Implement. Shell uses `useThemeController()`; Phase 1 `Shell.test.tsx` must still pass. Run `npx vitest run` → PASS.
- [ ] **Step 4:** Edit `src/ui/theme/tokens.css`: keep its current CN values as the fallback (first paint without cache); add fallbacks for every new token from the CN columns. Commit `feat(theme): resolve and apply themes with device and url overrides`.

---

### Task 3: Theme fonts

**Files:** Create `src/theme/fonts.ts`, `src/theme/fonts.test.ts`, `docs/LEDGER.md` (create if absent); Modify `package.json`, `src/theme/useTheme.ts`

**Interfaces — Produces:** `function loadThemeFonts(id: ThemeId): Promise<void>` — dynamic `import()` of the fontsource CSS weights the theme uses; Catalog Number fonts stay statically imported in `main.tsx`. Weights: IG Archivo 400/500/600/700 + Archivo Black 400 + JetBrains Mono (static); CG Rethink Sans 400/500/600/700/800; TY Hanken Grotesk 400/500/600/700/800/900. `useThemeController` calls it when `id` changes.

- [ ] **Step 1:** `npm i @fontsource/archivo @fontsource/archivo-black @fontsource/rethink-sans @fontsource/hanken-grotesk`. Append to `docs/LEDGER.md` under `## Dependencies`: `2026-12-05 · @fontsource/{archivo,archivo-black,rethink-sans,hanken-grotesk} · self-hosted fonts for built-in themes (spec §13 type rows; no third-party font CDN per §14) · lazy-loaded per theme`.
- [ ] **Step 2: Failing test:** `await expect(loadThemeFonts(id)).resolves.toBeUndefined()` for all four ids; calling twice for the same id performs the imports once (spy on an injectable importer: export `FONT_LOADERS: Record<ThemeId, () => Promise<unknown>[]>` and test call counts).
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS. `npm run build` → separate CSS/woff2 chunks per family in `dist/assets`. Commit `feat(theme): lazy-load self-hosted fonts per theme`.

---

### Task 4: Slot components — shortname, tags, glyph, grid and accent CSS

**Files:** Create `src/ui/slots/ShortName.tsx`, `src/ui/slots/TagDisplay.tsx`, `src/ui/slots/LinkGlyph.tsx`, `src/ui/theme/slots.css`, `src/ui/slots/slots.test.tsx`; Modify `src/ui/LinkList.tsx` (replace `catalogNo`/`TagChip`/`LinkIcon` usage), `src/ui/DetailPanel.tsx`, `src/ui/theme.css` (import `slots.css`)

**Interfaces:**
- Consumes: `ResolvedTheme['slots']` (read through a `useSlots()` selector exported from `useTheme.ts`), `LinkIcon`, `effectiveType` (Phase 3 `src/model/detect.ts`).
- Produces:
```ts
function shortLabel(link: Link, slots: ThemeSlots): string   // catalog-number: prefix+SHORT; gate-code: SHORT; pill: short; '' when no short
function ShortName(p: { link: Link; size?: 'row'|'detail' }): JSX.Element | null   // classes .short.short-<slot>
function TagDisplay(p: { tag: string; settings: Settings }): JSX.Element           // chip: .chip; colour-strip: <i class="swatch">+name
const PICTOGRAMS: Record<string, LucideIcon>  // from Phase 3 BUILTIN_TYPES icons: article Newspaper, video Play, repo GitBranch, docs BookOpen, tool Wrench, forum MessagesSquare, social AtSign, shop ShoppingCart, music Music; user types use their `lucide:` icon; '' → Link
function LinkGlyph(p: { link: Link; size?: number }): JSX.Element   // pictogram slot → dark square with white glyph (data-pictogram=<type|link>); else LinkIcon
```
Tag colours: `settings.tags[tag].color`, else `tag1..tag4` by hash of the tag's top segment (same hash as letter avatars).
`slots.css`: `[data-grid='faint'] .main` radial-gradient dots `var(--grid-line) 1.2px` every `var(--grid-cell)`; `[data-grid='visible'] .main` two linear-gradient hairlines; components paint decorative accent through `--accent-use`; `:root{--accent-use:var(--accent)}`, and `[data-accent-rule='active-path-only']` sets `--accent-use: var(--fg)` globally and back to `var(--accent)` on `nav a[aria-current]`, `[role=option][aria-selected=true]`, `.detail .short` and `.brand i` (primary buttons keep `--accent`/`--on-accent` either way); `[data-density='compact']` sets `--row-h: 36px`.

- [ ] **Step 1: Failing tests:** `shortLabel({short:'rs'}, cn)` → `'LR-RS'`; with `shortPrefix:''` → `'RS'`; gate-code → `'RS'`; pill → `'rs'`; no short → `''` and `ShortName` renders nothing; `TagDisplay` colour-strip renders `.swatch` + text `dev/rust`; chip renders `.chip` with text; `LinkGlyph` with icons `pictogram`, `type:'docs'` → `[data-pictogram="docs"]`; no type → `[data-pictogram="link"]`; icons `favicon` → no `[data-pictogram]`.
- [ ] **Step 2:** Run → FAIL. Implement. Run `npx vitest run` (incl. Phase 1 Shell tests: `LR-RS` still shown under CN) → PASS.
- [ ] **Step 3:** Commit `feat(ui): add theme slot components for shortnames, tags and glyphs`.

---

### Task 5: Group headers and grid numerals

**Files:** Create `src/ui/slots/GroupHeader.tsx`, `src/ui/slots/GridNumeral.tsx`, `src/ui/slots/header.test.tsx`; Modify `src/ui/LinkList.tsx` (header block `.mh` → `<GroupHeader>`)

**Interfaces — Produces:**
```ts
function GroupHeader(p: { group: Group | null; title: string; links: Link[]; total?: number; openCount?: number; openTitle?: string; onOpenAll(): void; onAdd?(): void; onAutoGroup?(): void; onSelectGroup(id: Id): void }): JSX.Element
// total: every match when links is a capped search result; openCount/openTitle: Open all (safe URLs / sv.openable); onAdd omitted when read-only or searching
function GridNumeral(p: { value: number }): JSX.Element   // role="img" aria-label=String(value); each digit a 3×5 grid of cells, lit cells data-on
const DIGITS: Record<string, string>   // 15-char row-major masks, exact:
// 0 '111101101101111' 1 '010110010010111' 2 '111001111100111' 3 '111001111001111' 4 '101101111001001'
// 5 '111100111001111' 6 '111100111101111' 7 '111001001001001' 8 '111101111101111' 9 '111101111001111'
```
Variants by `slots.header` (match the mockups):
- `plain` (CN): h1 + `"{n} links"` mono + buttons. 
- `monumental-count` (IG): mono path `LIBRARY / DEV` (ancestors uppercased), display h1 72px, subgroup chips `Rust 4` (click → `onSelectGroup`), right-aligned count = all live links incl. descendants at `clamp(96px, 15vw, 216px)`, caption `LINKS · {own} HERE · {below} BELOW`.
- `sign-band` (TY): accent band; pictogram square; h1 40px/900; arrow; subgroup "channels" each `Rust → 4` as buttons separated by 1.5px rules.
- `header-plane` (CG): accent plane height `7 × gridCell`; h1 104px/800; `GridNumeral` of total count with cell = `gridCell`; caption `links in this group` / `{k} subgroups`.
Buttons row (Open all {n} in tabs, Add link, Auto-group) is shared markup under every variant.

- [ ] **Step 1: Failing tests** (SAMPLE, group Dev; compute `total = collectLinks(dev, true).length`, `own = collectLinks(dev,false).length`): plain shows `${own} links`; monumental-count shows `String(total)` and `LINKS · ${own} HERE · ${total-own} BELOW`; clicking chip `Rust` calls `onSelectGroup(rust.id)`; sign-band has a button named `/Rust/` that does the same; `<GridNumeral value={13}/>` → `[data-on]` count 19 (8 for "1" + 11 for "3"), aria-label `13`; `value={0}` → 12 lit cells.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add themed group headers and grid numerals`.

---

### Task 6: Catalog Number — light and dark match

**Files:** Create `src/ui/theme/themes/catalog-number.css`, `src/ui/theme/themes/themes.test.tsx` (shared by Tasks 6–9; each task adds its own `describe`); Modify `src/ui/theme.css` (import), `src/ui/DetailPanel.tsx` (pulse plot when `slots.detailPlot==='pulse'`)

**Interfaces — Produces:** `function pulseBins(links: Link[], months: number): number[]` in `src/ui/slots/pulse.ts` (counts per month of `added`, oldest first) and `<PulsePlot links />` (hairline bars like the mockup: one horizontal line per bin, length ∝ count, SVG 272×64).

- [ ] **Step 1: Failing tests:** `pulseBins` with links added 2026-01-15, 2026-01-20, 2026-03-01 and months 3 ending 2026-03 → `[2,0,1]`; with `?theme=catalog-number` resolved and SAMPLE + Rust std docs selected, detail panel contains `svg[data-plot="pulse"]`; under `index-grid` it does not.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Visual match.** `npm run dev -- --port 5173` then:
  `impeccable shot docs/design/themes/catalog-number.html --viewport 1440x900 --out .impeccable/shots/phase4/ref`
  `impeccable shot "http://localhost:5173/?demo=1&theme=catalog-number&mode=dark" --viewport 1440x900,390x844 --out .impeccable/shots/phase4/catalog-number-dark` (repeat `mode=light`).
  Compare dark against the reference: 56px top bar, 248/872/320 columns, 48px rows dimmed to fg3 except selected (hairline top+bottom in fg), 18px mono catalog numbers, 20×8 tag strips with names, 34px mono catalog number in detail, square 2px corners. Light keeps all of that on `#F7F7F5`. Fix CSS until they match; re-shoot.
- [ ] **Step 4:** Commit `feat(theme): match catalog number in light and dark`.

---

### Task 7: Index Grid — dark and light match

**Files:** Create `src/ui/theme/themes/index-grid.css`; Modify `src/ui/theme/themes/themes.test.tsx`, `src/ui/theme.css`

- [ ] **Step 1: Failing tests** (theme `index-grid`, SAMPLE, Dev): `html[data-grid="faint"]`; `<GroupHeader>` renders the monumental count; with Dev selected the nav item `Dev` has `aria-current="true"` and only it carries class `on` (accent active path); detail shows `LR-RS` in `.short-detail`.
- [ ] **Step 2:** Run → FAIL. Implement CSS (Archivo / Archivo Black; dot grid at 24px, offset −12px; rows `rgba(bg,.86)` over the dots so dots show only between rows and in the header; selected row fill accent with `onSel` text; 44px mono orange catalog number in detail; brand square in accent; Delete area "Moves to Trash for 30 days"). Run → PASS.
- [ ] **Step 3: Visual match:** same commands as Task 6 with `index-grid`, reference `docs/design/themes/index-grid.html`, native `mode=dark`, then `mode=light` (warm paper `#F2F1EC`, dots `#C9C6BD`, orange still only on the active path). Fix, re-shoot.
- [ ] **Step 4:** Commit `feat(theme): match index grid in dark and light`.

---

### Task 8: Construction Grid — light and dark match

**Files:** Create `src/ui/theme/themes/construction-grid.css`; Modify `themes.test.tsx`, `src/ui/theme.css`
**Interfaces — Consumes:** `LinkTiles` (Task 10) for `cardStyle: 'tile'`.

- [ ] **Step 1: Failing tests** (theme `construction-grid`, SAMPLE, Dev): `html[data-grid="visible"]`, `html[data-card-style="tile"]`; list renders `li.tile` elements (not `.row`); header renders `[role="img"][aria-label="${total}"]`; subgroup labels render as `.sub` boxes between tile groups.
- [ ] **Step 2:** Run → FAIL. Implement CSS (Rethink Sans only; hairline grid `var(--grid-line)` 24px; tiles 168×96 snapped (`7×cell` by `4×cell`, gap `cell`, padding `cell`); 1px `#111` borders everywhere; selected tile cobalt with white text; nav active item cobalt text + 8px red marker square; detail `dl` rows 48px with hairlines). Run → PASS.
- [ ] **Step 3: Visual match:** reference `construction-grid.html`, native `mode=light`, then `mode=dark` (navy-black `#0A0C1A`, grid `#1E2550`, cobalt plane `#3D5AFF`, light hairlines). Fix, re-shoot.
- [ ] **Step 4:** Commit `feat(theme): match construction grid in light and dark`.

---

### Task 9: Terminal Yellow — light and dark match

**Files:** Create `src/ui/theme/themes/terminal-yellow.css`; Modify `themes.test.tsx`, `src/ui/theme.css`

- [ ] **Step 1: Failing tests** (theme `terminal-yellow`, SAMPLE, Dev): rows show `RS` in `.short-gate`; each row has `[data-pictogram]`; header is a `.sign-band` containing buttons for Rust, Frontend, Infra; nav background uses `--nav` (assert computed inline var exists on `html` style text: `--nav:#1E1E1E` in light).
- [ ] **Step 2:** Run → FAIL. Implement CSS (Hanken Grotesk; nav full height dark, top bar spans main+detail; 6px radius; 64px rows; 34px/900 gate codes; tag chips with 1px `#c9c9c3`-ish → use `--line3`; selected row yellow fill; row "Open" button). Run → PASS.
- [ ] **Step 3: Visual match:** reference `terminal-yellow.html`, native `mode=light`, then `mode=dark` (yellow band kept with black text; ground `#141414`; nav `#000`). Fix, re-shoot.
- [ ] **Step 4:** Commit `feat(theme): match terminal yellow in light and dark`.

---

### Task 10: Layout knobs — sidebar, columns, card style, fields, density

**Files:** Create `src/ui/views/LinkTiles.tsx`, `src/ui/views/layout.test.tsx`; Modify `src/ui/Shell.tsx`, `src/ui/TopBar.tsx` (density control, nav toggle when sidebar hidden/floating), `src/ui/LinkList.tsx` (delegate to `LinkTiles` when cardStyle ≠ `list`), `src/ui/theme/slots.css` (sidebar placement)

**Interfaces — Produces:**
```ts
function LinkTiles(p: { links: Link[]; settings: Settings; selectedId: Id | null; onSelect(id: Id): void; style: 'tile'|'icon'|'preview'; fields: CardField[] }): JSX.Element
// same listbox semantics as LinkList: <ul role="listbox"> of <li role="option" id="row-<id>" aria-selected>
function setThemeField(path: string, value: unknown, scope: 'synced'|'device'): void   // in src/theme/edit.ts; synced → one store.edit on settings.theme; undefined deletes the key
```
`preview` style shows `link.preview` image (lazy, `alt=""`, falls back to glyph). `icon` style: glyph + title only, 96px squares. `columns: number` sets `grid-template-columns: repeat(n, minmax(0,1fr))`; `'auto'` = `repeat(auto-fill, minmax(var(--card-w), 1fr))`. Sidebar `right` swaps columns; `floating` = nav overlays main with `surface` + blur; `hidden` = nav only via toggle button (drawer). Density control: TopBar `<input type="range" min=0 max=1 step=1 aria-label="Density">` writing `layout.density` via `setThemeField` (synced).

- [ ] **Step 1: Failing tests:** `settings.theme.layout.cardStyle='tile'` → `li.tile` count = visible links; `fields:['short','icon']` → no domain text `doc.rust-lang.org` in tiles; `sidebar:'hidden'` → no `nav` landmark until the "Show groups" button is clicked; Density range to 0 → `html[data-density="compact"]` and `settings.theme.layout.density==='compact'`; `j` key moves selection in tile mode exactly as in list mode; `setThemeField('tokens.accent', undefined, 'synced')` deletes the key and is one undo step.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(ui): add layout knobs, tiles and density`.

---

### Task 11: Custom CSS — sanitize, scope, consent

**Files:** Create `src/theme/customCss.ts`, `src/theme/customCss.test.ts`, `src/ui/CustomCssStyle.tsx`, `src/ui/customCss.test.tsx`; Modify `src/ui/Shell.tsx` (root element gets `data-lr-root`), `src/storage/sources.ts` (`getCssAllowed(): Promise<string[]>`, `allowCss(hash: string): Promise<void>`; idb key `device:css-allowed`)

**Interfaces — Produces:**
```ts
function sanitizeCss(css: string): { css: string; problems: string[] }
function scopeCss(css: string): string            // hoists @keyframes; wraps the rest in '[data-lr-root]{…}' (CSS nesting)
function cssAllowed(kind: SourceConfig['kind'] | null, hash: string, allowed: string[]): boolean   // own kinds (idb,file,gist,github-file,gitlab-snippet,gitlab-file) or demo → true; 'url' → hash in allowed
function cssHash(css: string): Promise<string>    // SHA-256 hex via crypto.subtle
function CustomCssStyle(): JSX.Element | null     // <style id="lr-custom"> last in <head> via portal, or consent banner
```
Sanitize rules (each removal adds the quoted problem once): length > 20000 → css `''`, `Custom CSS is limited to 20000 characters`; any `<` → removed, `Removed "<"`; `@import`/`@charset`/`@namespace` statements → `Removed @import`; `@font-face` blocks → `Fonts must come from the app`; `url(...)` whose target is not `https:` or `data:image/(png|jpeg|gif|webp|avif)` → replaced by `none`, `Removed url(...)`; `expression(`, `javascript:`, `behavior:`, `-moz-binding` → removed, `Removed unsafe value`; braces: walking the text (ignoring strings and comments) depth ever < 0 or ≠ 0 at end → css `''`, `Unbalanced braces`.
Consent banner (source kind `url` and not allowed): text `This collection includes custom CSS from {source name}. Allow it on this device?` buttons `Allow` (→ `allowCss(hash)`) and `Keep off`. Problems list shown in the panel (Task 14).

- [ ] **Step 1: Failing tests** `customCss.test.ts`: `'@import url(x.css); a{color:red}'` → css lacks `@import`, contains `a{color:red}`, problems `['Removed @import']`; `'a{background:url(javascript:alert(1))}'` → no `javascript`; `'a{background:url(https://x.test/a.png)}'` kept; `'} body{display:none} {'` → `{css:'', problems:['Unbalanced braces']}`; `'a{content:"}"}'` → kept (brace inside string); `'</style><script>'` → no `<`; 20001 chars → length problem; `scopeCss('a{color:red}')` → `'[data-lr-root]{a{color:red}}'` (whitespace-insensitive); `scopeCss('@keyframes s{to{opacity:0}} a{animation:s 1s}')` starts with `@keyframes s` and the `a` rule is inside `[data-lr-root]{`; `cssAllowed('gist','h',[])` true; `('url','h',[])` false; `('url','h',['h'])` true.
- [ ] **Step 2: Failing tests** `customCss.test.tsx`: own source + `customCss:'a{color:red}'` → `style#lr-custom` text contains `[data-lr-root]`; `url` source → banner visible, no `style#lr-custom`; click `Allow` → style appears and idb has the hash.
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS. Commit `feat(theme): sanitize, scope and gate custom css`.

---

### Task 12: Backgrounds and translucent surfaces

**Files:** Create `src/theme/background.ts`, `src/theme/background.test.ts`, `src/ui/BackgroundLayer.tsx`; Modify `src/ui/Shell.tsx`, `src/ui/theme/slots.css`, `index.html` (if a CSP meta exists, add `blob:` to `img-src`)

**Interfaces — Produces:**
```ts
function isSafeImageUrl(u: string): boolean      // https: or data:image/(png|jpeg|gif|webp|avif);base64,… ; blob: only from saveLocalBackground
function backgroundVars(bg: Background, localUrl?: string): Record<string, string>
// → '--bg-layer' (color | gradient | url("…") | 'none'), '--bg-blur' 0–40px, '--bg-dim' 0–0.9, '--bg-tint' color|'transparent'
function saveLocalBackground(file: File): Promise<string>   // id 'bg_' + 8 base36; stores Blob at idb 'bg:<id>'; rejects files > 8 MB with Error('Image is larger than 8 MB')
function loadLocalBackground(id: string): Promise<string | null>   // object URL
function BackgroundLayer(p: { bg: Background }): JSX.Element | null // fixed, z-index -1, filter blur, ::after dim + tint
```
Rules: `gradient` must match `/^(linear|radial|conic)-gradient\(/` and contain no `url(`; `solid` must pass `isSafeTokenValue`; `blur` clamped 0–40, `dim` 0–0.9; invalid → `kind:'none'` + issue `Background ignored: …`. Surfaces: panels (`.top`, `nav`, `.detail`, `.rows` row backgrounds) use `background: color-mix(in srgb, var(--surface) calc(var(--surface-alpha) * 100%), transparent)` and `backdrop-filter: blur(var(--surface-blur))`; `@media (prefers-reduced-transparency: reduce)` forces alpha 1, blur 0.

- [ ] **Step 1: Failing tests:** `isSafeImageUrl('https://x.test/a.jpg')` true; `'http://x.test/a.jpg'` false; `'data:image/png;base64,AAAA'` true; `'data:image/svg+xml,<svg/>'` false; `'javascript:x'` false; `backgroundVars({kind:'gradient', value:'linear-gradient(red, blue)'})['--bg-layer']` = that value; `{kind:'gradient', value:'linear-gradient(red, url(x))'}` → `'none'`; `{kind:'image', value:'https://x.test/a.jpg', blur:99, dim:2}` → `--bg-blur '40px'`, `--bg-dim '0.9'`, `--bg-layer 'url("https://x.test/a.jpg")'`; `saveLocalBackground` of a 9 MB `File` rejects `Image is larger than 8 MB`; save then load returns a string starting `blob:` (stub `URL.createObjectURL`).
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(theme): add backgrounds and translucent surfaces`.

---

### Task 13: Presets — built-in, user, shareable YAML

**Files:** Create `src/theme/presets.ts`, `src/theme/presets.test.ts`; Modify `src/model/ids.ts` (`newId(kind: 'link'|'group'|'preset')`, preset prefix `p_`), `src/model/ids.test.ts`

**Interfaces — Produces:**
```ts
const BUILTIN_PRESETS: Preset[]                                  // one per built-in, id = theme id, theme = { base: id }
function makePreset(current: ThemeSettings, resolvedBase: ThemeId, name: string): Preset   // snapshot minus presets; local background dropped
function presetToYaml(p: Preset): string                         // first line '# Linkr theme preset'
function presetFromYaml(text: string): { ok: true; preset: Preset; hadCss: boolean } | { ok: false; error: string }
function applyPreset(draft: Collection, p: Preset): void         // settings.theme = { ...p.theme, base: p.id for user presets, presets: kept }
```
`presetFromYaml`: YAML error → `ok:false` with the parser message incl. `line`; content validated via `normalizeThemeSettings` (issues → dropped fields, not failure); always a fresh `p_` id; `customCss` removed unless the caller passes it back after consent (UI: checkbox `Include custom CSS from this preset` with the Task 11 sanitizer's problem list shown).

- [ ] **Step 1: Failing tests:** `newId('preset')` matches `/^p_[0-9a-z]{8}$/`; `presetFromYaml(presetToYaml(p))` deep-equals `p` except `id`; `makePreset` with `background:{kind:'local',value:'bg_x'}` → no `background`; `presetFromYaml('a: [')` → `ok:false`, error contains `line`; YAML with `customCss: 'a{}'` → `hadCss:true` and `preset.theme.customCss` undefined; `applyPreset` inside `store.edit` → one undo restores previous `settings.theme`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(theme): add built-in and shareable user presets`.

---

### Task 14: Appearance panel (customizer)

**Files:** Create `src/ui/theme-panel/ThemePanel.tsx`, `src/ui/theme-panel/fields.tsx`, `src/ui/theme-panel/sections-look.tsx` (Theme & mode, Colors, Type), `src/ui/theme-panel/sections-layout.tsx` (Shape, Layout, Background), `src/ui/theme-panel/sections-advanced.tsx` (Slots, Presets, Custom CSS), `src/ui/theme-panel/panel.test.tsx`; Modify `src/ui/TopBar.tsx` (button `Appearance`, lucide `Palette`)

**Interfaces:**
- Consumes: `setThemeField` (Task 10), `contrast`, `BUILTINS`, `BUILTIN_PRESETS`/`makePreset`/`presetToYaml`/`presetFromYaml`/`applyPreset`, `sanitizeCss`, `saveLocalBackground`, `setDeviceTheme`.
- Produces:
```ts
function ThemePanel(p: { open: boolean; onClose(): void }): JSX.Element   // Phase 2 `Dialog` (wide) docked right; Esc closes, focus returns
function ColorField(p: { label: string; path: string; against?: string; min?: 4.5 | 3 }): JSX.Element  // shows 'Contrast 3.2:1 — below AA (4.5:1)' when failing
function RangeField(p: { label: string; path: string; min: number; max: number; step: number; unit?: string }): JSX.Element  // commits on change end (one undo per drag)
function ChoiceField<T extends string>(p: { label: string; path: string; options: { value: T; label: string }[] }): JSX.Element
```
Sections and fields:
- Theme & mode: four theme cards (name + 3-swatch mini preview: bg/fg/accent of the current mode) + Light/Dark/System segmented; scope switch `All devices` (synced) / `This device only` (device override; shows `Reset this device` when set).
- Colors: bg, surface, fg, fg2, fg3, accent, onAccent, focus, line3, tag1–4 (pairs checked: fg/fg2/fg3 vs bg 4.5; onAccent vs accent 4.5; focus, line3 vs bg 3). Each edit applies to the current mode only (`light.` / `dark.` path) with a "Both modes" checkbox writing `tokens.`.
- Type: sans/display/mono (select of bundled families + free text), fontSize 11–18px, tracking −0.02–0.1em, weight 400–700.
- Shape: radius 0–16px, space 4–16px, rowH 32–72px, iconSize 12–32px, cardW 120–320px, borderW 0–3px.
- Layout: sidebar, columns (auto/1–6), cardStyle, cardFields (checkbox list), density.
- Background: kind + value/URL/file picker + blur/dim/tint; surfaceAlpha 0.3–1, surfaceBlur 0–24px.
- Slots: one ChoiceField per slot + shortPrefix text + gridCell 12–48.
- Presets: list (built-in + user) with Apply, Save current as… (name prompt), Export (download `<name>.linkr-theme.yaml`), Import (file or paste), Delete user preset.
- Custom CSS: CodeMirror (CSS mode not bundled → plain textarea with monospace), live problem list from `sanitizeCss`, Apply button.
Every field has a "Reset" icon button (removes the key → theme default) — label `Reset {field} to theme default`.

- [ ] **Step 1: Failing tests:** open panel → choose card `Index Grid` → `settings.theme.base==='index-grid'`, `html[data-theme="index-grid"]`; click `Dark` → `html[data-mode="dark"]`; CN dark, set fg `#333333` → text `below AA (4.5:1)` visible; set fg `#FFFFFF` → hint gone; scope `This device only` then choose Terminal Yellow → `settings.theme.base` unchanged and `getDeviceTheme()` resolves `{base:'terminal-yellow'}`; Reset on accent removes `light.accent`; Ctrl+Z after theme change restores `base`; Custom CSS `} x {` shows `Unbalanced braces` and Apply is disabled; Esc closes and returns focus to the Appearance button.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Screenshot `?demo=1` with the panel open (`surface=appearance`, wired in Finish plan; for now open by clicking) at both viewports in CN dark; at 390px the panel is a full-screen sheet. Commit `feat(ui): add appearance panel with live preview and contrast hints`.

---

### Task 15: Per-group overrides and view memory

**Files:** Create `src/theme/groupOverride.ts`, `src/theme/groupOverride.test.ts`, `src/ui/GroupAppearance.tsx`; Modify `src/ui/GroupForm.tsx` (embed `GroupAppearance`), `src/ui/Shell.tsx` (apply vars + background on `.shell`)

**Interfaces — Produces:**
```ts
interface GroupThemeOverride { background?: Background; accent?: string; layout?: Partial<Layout> }   // stored at group.theme (YAML key `theme`)
function groupOverride(c: Collection, groupId: Id | null): GroupThemeOverride   // nearest-ancestor-wins per key (background, accent, layout fields merged)
function groupVars(o: GroupThemeOverride, theme: ResolvedTheme): Record<string, string>  // --accent (+ --sel when theme sel === accent), background vars
```
View memory lives in the existing `group.view` (spec §8); not inherited. `GroupAppearance` fields: accent (ColorField vs bg, 3:1), background (same as panel), card style, `Reset group appearance`.

- [ ] **Step 1: Failing tests:** Dev `theme:{accent:'#00FF00'}` → `groupOverride(c, rust.id).accent === '#00FF00'`; Rust `theme:{accent:'#0000FF'}` overrides; Games → `{}`; `groupVars({accent:'#00FF00'}, IG dark)` has `--accent` and `--sel` both `#00FF00`; under CN dark only `--accent`; rendering Shell with Dev selected sets `style` `--accent: #00FF00` on `.shell`; selecting Games removes it; YAML round trip keeps `theme:` on the group.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(theme): add per-group appearance overrides`.

---

### Task 16: View registry, view modes (lens), link types

**Files:** Create `src/views/registry.ts`, `src/views/lens.ts`, `src/views/lens.test.ts`, `src/model/linkType.ts` (no new map: wraps Phase 3 `effectiveType`/`allTypes`), `src/model/linkType.test.ts`, `src/ui/views/ViewSwitcher.tsx`; Modify `src/ui/TopBar.tsx` (ViewSwitcher), `src/ui/Shell.tsx` (route to view component, lens select in sub-bar), `src/model/types.ts` (`view?: ViewId` on Settings)

**Interfaces — Produces:**
```ts
type ViewId = 'cards' | 'table' | 'start' | 'miller'          // A, D, B, C
const VIEWS: { id: ViewId; label: 'Cards'|'Table'|'Start'|'Columns'; icon: LucideIcon }[]
function effectiveView(c: Collection, groupId: Id | null): ViewId   // group.view ?? settings.view ?? 'cards'; unknown values → 'cards'
function rememberView(draft: Collection, groupId: Id | null, v: ViewId): void   // group selected → group.view; none → settings.view
type Lens = 'tree' | 'domain' | 'tag' | 'type' | 'flat'
interface Bucket { key: string; label: string; links: Link[] }
function bucketLinks(links: Link[], by: 'domain'|'tag'|'type', settings: Settings): Bucket[]   // sorted by label; '' key last, labelled 'No domain' / 'No tag' / 'Other'
function linkType(link: Link, settings: Settings): string     // effectiveType(link, settings) ?? ''
function typeName(id: string, settings: Settings): string      // allTypes(settings) name, else capitalized id ('zzz' → 'Zzz')
```
The type→domain map lives only in Phase 3 `src/model/detect.ts` (`BUILTIN_TYPES`); do not duplicate it. Lens `flat` = all live descendants; `tree` = current behaviour. Lens state is per session (not saved).

- [ ] **Step 1: Failing tests:** `linkType({url:'https://github.com/x'}, DEFAULT_SETTINGS)` → `'repo'`; unknown host → `''`; `typeName('repo', DEFAULT_SETTINGS)` equals the `BUILTIN_TYPES` name for `repo`; `typeName('zzz', DEFAULT_SETTINGS)` → `'Zzz'`. `bucketLinks([gh1, gh2, mdn], 'domain')` → labels `['developer.mozilla.org','github.com']` with counts `[1,2]`; a link tagged `a` and `b` appears in both tag buckets; untagged link in last bucket `No tag`. `effectiveView` with `settings.view:'table'`, Dev `view:'miller'` → Dev `'miller'`, Games `'table'`; `view:'bogus'` → `'cards'`. ViewSwitcher click `Table` while in Dev → `Dev.view==='table'`, one undo step.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(views): add view registry, lens buckets and link type detection`.

---

### Task 17: View D — dense table + detail

**Files:** Create `src/ui/views/TableView.tsx`, `src/ui/views/windowRange.ts`, `src/ui/views/table.test.tsx`

**Interfaces — Produces:**
```ts
function windowRange(count: number, rowH: number, scrollTop: number, viewportH: number, overscan = 8): { start: number; end: number; padTop: number; padBottom: number }
function TableView(p: { links: Link[]; settings: Settings; selectedId: Id | null; onSelect(id: Id): void }): JSX.Element
```
Columns: shortname (slot), Title (+glyph), Domain, Type, Tags, Added, Updated (dates `YYYY-MM-DD`, mono). Row height 32px (`compact` 28px). Header buttons sort (view-local, not persisted) cycling asc → desc → none, `aria-sort`. `<table role="grid" aria-rowcount>`; windowing only when `links.length > 200`; selected row scrolled into view (`scrollTop` set from index × rowH). Detail panel = existing `DetailPanel`.

- [ ] **Step 1: Failing tests:** `windowRange(10000, 32, 3200, 640)` → `{start:92, end:128, padTop:2944, padBottom:(10000-128)*32}`; `windowRange(10, 32, 0, 640)` → `{start:0, end:10, padTop:0, padBottom:0}`; 150 links → 150 body rows; 10000 links → fewer than 100 `tbody tr`; click `Title` header → first row `A…` order and `aria-sort="ascending"`, again → `descending`; `j` selects next row; Enter on selected row calls `window.open` with its url.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(views): add dense table view with windowing`.

---

### Task 18: View B — start page columns

**Files:** Create `src/ui/views/StartView.tsx`, `src/ui/views/start.test.tsx`

**Interfaces — Produces:** `function StartView(p: { collection: Collection; groupId: Id | null; settings: Settings }): JSX.Element`. No group → one column per top-level group; with a group → first column `In {name}` (own links) then one per subgroup. Column = heading button (selects group) + up to 12 links (glyph + title, click opens in new tab) + `Show {n} more` + per-column `Open all` icon button. Columns use `layout.columns` or `auto` (`minmax(220px,1fr)`). Pinned links (`pinned:true`) across the collection get a first `Pinned` column when no group is selected.

- [ ] **Step 1: Failing tests:** SAMPLE, no group → a heading per top-level group in order; with a pinned link → first heading `Pinned`; group with 17 links → 12 visible + button `Show 5 more` → 17 visible; clicking a link calls `window.open(url,'_blank','noopener,noreferrer')`; Dev selected → first heading `In Dev`, then `Rust`, `Frontend`, `Infra`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(views): add start page columns view`.

---

### Task 19: View C — Miller columns

**Files:** Create `src/ui/views/MillerView.tsx`, `src/ui/views/miller.ts`, `src/ui/views/miller.test.tsx`

**Interfaces — Produces:**
```ts
interface MillerColumn { parentId: Id | null; groups: Group[]; links: Link[]; selected: Id | null }
function millerColumns(c: Collection, path: Id[]): MillerColumn[]   // path = selected group ids from root; last column also lists that group's live links
function MillerView(p: { collection: Collection; path: Id[]; onPath(path: Id[]): void; selectedLinkId: Id | null; onSelectLink(id: Id): void }): JSX.Element
```
Keyboard: ↑/↓ within a column, → enters the selected group (or links), ← goes back a column, Enter opens a link. Each column 240px, horizontally scrolls to keep the last column visible; detail panel on the right as usual. Path syncs with `selection.groupId` (last id).

- [ ] **Step 1: Failing tests:** `millerColumns(SAMPLE, [])` → 1 column with top-level groups; `[dev.id, rust.id]` → 3 columns, third lists Rust's links, `columns[1].selected === rust.id`; render with path `[dev.id]`, focus Dev, ArrowRight → path `[dev.id, firstChild.id]`; ArrowLeft → `[dev.id]`; Enter on a focused link calls `window.open`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS. Commit `feat(views): add miller columns view`.

---

### Task 20: Auto-group by scope — plan, preview, apply, undo

**Files:** Create `src/model/autogroup.ts`, `src/model/autogroup.test.ts`, `src/ui/AutoGroupDialog.tsx` (Phase 2 `Dialog`), `src/ui/autogroup.test.tsx`; Modify `src/ui/slots/GroupHeader.tsx` (wire `onAutoGroup`), `src/ui/Shell.tsx` (dialog + undo toast)

**Interfaces — Produces:**
```ts
type AutoGroupScope = { kind: 'global' } | { kind: 'group'; groupId: Id; descendants: boolean }
interface AutoGroupBucket { name: string; existingId: Id | null; linkIds: Id[] }
interface AutoGroupPlan { by: 'domain'|'type'; buckets: AutoGroupBucket[]; stay: number }
function planAutoGroup(c: Collection, scope: AutoGroupScope, by: 'domain'|'type', minBucket = 2): AutoGroupPlan
function applyAutoGroup(draft: Collection, scope: AutoGroupScope, plan: AutoGroupPlan): void   // inside one store.edit
```
Rules: links in scope = global: every live (non-archived) link in the collection; group: its own links, plus all descendants' when `descendants`. Key: `hostOf(url)` or `linkType(link)`; `''` never buckets. Buckets with `< minBucket` links stay (counted in `stay`). Target parent: global → top level; group → that group. Bucket name: domain → host; type → `typeName(id, settings)`. An existing child of the target parent with the same name (case-insensitive) is reused (`existingId`); links already inside it are skipped. New groups are appended after existing children, sorted by name; links keep their relative display order. Emptied source groups are kept. Archived links never move.
Dialog: Scope radio (`Whole library` / `This group` / `This group and its subgroups`, the last two only when a group is selected), By radio (`Domain` / `Type`), live preview list `github.com · 2 links (new)` / `(existing group)`, footer `{stay} links stay where they are`. Apply disabled with `Nothing to group: no domain has 2 or more links.` (type: `no type has…`). Apply → one `store.edit` → Phase 2 `toast('Grouped {n} links into {k} groups', { label: 'Undo', run: undo })`.

- [ ] **Step 1: Failing tests** (`autogroup.test.ts`; fixture G{a gh, b gh, c mdn, d gh archived}): domain, scope G → one bucket `github.com` `[a,b]`, `stay 1`; apply → G.groups has `github.com` with links `[a,b]`, G.links `[c,d]`; G already has subgroup `GitHub.com` → `existingId` set, no new group; G{a gh, Sub{b gh}}: descendants true → bucket `[a,b]`, false → no buckets; global with top-level X{a gh} Y{b gh} → new top-level `github.com` with `[a,b]`; by type with no detectable types → `buckets: []`; one `store.edit(d => applyAutoGroup(...))` then `undo()` → collection deep-equals the original.
- [ ] **Step 2: Failing tests** (`autogroup.test.tsx`): Auto-group button on Dev opens dialog; preview row text `github.com · 2 links`; Apply → toast `Grouped 2 links into 1 group` → Undo restores; empty plan shows the "Nothing to group" text and Apply is disabled.
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS. Commit `feat(model): auto-group links by domain or type on a scope`.

---

### Task 21: PWA — offline app shell and icon caching (deferred from Phase 1)

**Files:** Create `src/pwa-options.ts` (exports `PWA_OPTIONS`, no virtual imports), `src/pwa-options.test.ts`, `src/pwa.ts`, `public/icon-192.png`, `public/icon-512.png`, `public/maskable-512.png`; Modify `vite.config.ts`, `package.json`, `src/main.tsx`, `docs/LEDGER.md`

**Interfaces — Produces:** `function registerPwa(onUpdate: () => void): void` (wraps `virtual:pwa-register`; no-op in tests/dev) and an "Update available — Reload" toast in Shell when `onUpdate` fires.
Config (spec §2, §11, §12 Mobile): `vite-plugin-pwa` `registerType: 'prompt'`; precache app shell, font and icon chunks (`globPatterns: ['**/*.{js,css,html,woff2,png,svg}']`); runtime cache `CacheFirst` for favicon requests (`/favicon.ico$/` and `icons.duckduckgo.com`, `www.google.com/s2/favicons`) named `linkr-favicons`, max 2000 entries, 90 days, `cacheableResponse: { statuses: [0, 200] }`; never cache `api.github.com`, `gitlab` API or any `/api/v4/` URL (NetworkOnly). Manifest: name `Linkr`, `start_url: './'`, `scope: './'`, `display: 'standalone'`, theme/background `#0E0E0E`, icons above; Android `share_target` `{ action: './#/add', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } }` (Phase 3 `#/add` route).

- [ ] **Step 1:** Use context7 to confirm current `vite-plugin-pwa` options (`registerType`, `workbox.runtimeCaching`, `manifest.share_target`) before writing config. `npm i -D vite-plugin-pwa`; ledger line `2026-12-05 · vite-plugin-pwa (dev) · offline shell + favicon cache (spec §2, §7, §11)`.
- [ ] **Step 2: Failing test** `src/pwa-options.test.ts`: import `PWA_OPTIONS` and assert: runtime caching has a `CacheFirst` entry named `linkr-favicons` with `maxEntries 2000`; a `NetworkOnly` entry whose pattern matches `https://api.github.com/gists/x` and `https://gitlab.com/api/v4/snippets/1`; `manifest.share_target.action === './#/add'`; `start_url === './'`.
- [ ] **Step 3:** Run → FAIL. Implement (`vite.config.ts` imports `PWA_OPTIONS`). Run → PASS. `npm run build` → `dist/sw.js` and `dist/manifest.webmanifest` exist. `npx vite preview`, load once, go offline in devtools, reload → app and previously seen favicons render. Commit `feat(pwa): add offline app shell and favicon cache`.

---

### Task 22: Phase 4 verification and release

**Files:** Modify `README.md` (Theming section: four themes, `settings.theme` keys, presets YAML, custom CSS rules), `package.json` (version `0.4.0`)

- [ ] **Step 1:** `npm run check && npm run build` → both green; `wc -l` on every `src/**` file < 500.
- [ ] **Step 2:** For each theme × mode × view (`cards`,`table`,`start`,`miller`): `impeccable shot "http://localhost:5173/?demo=1&theme=<id>&mode=<m>" --viewport 1440x900,390x844 --out .impeccable/shots/phase4/final/<id>-<m>` (view switched via a temporary `settings.view` edit in demo or the `surface` param once the Finish plan adds it). Check the distinctness table rows by eye on the Index Grid vs Construction Grid shots; any mismatch → fix and re-shoot.
- [ ] **Step 3:** Commit `docs: document theming` then `chore: release 0.4.0`.

---

## Waves

Parallel tasks within a wave touch disjoint new files; their small edits to shared files (`Shell.tsx`, `TopBar.tsx`, `LinkList.tsx`, `theme.css`, `themes.test.tsx`) are done last in each task and merged one at a time (rebase before commit).

| Wave | Tasks | Mode |
|---|---|---|
| 1 | 1 | sequential (everything depends on the theme model) |
| 2 | 2, 3 | 2 first, 3 may run alongside once `types.ts` exists |
| 3 | 4, 5, 10, 11, 12, 13, 16 | parallel (all assume Phases 2–3 landed: kit `Dialog`/`toast`/`EmptyState`, `detect.ts`, `keys/`) |
| 4 | 6, 7, 8, 9 (themes), 14 (panel), 15 (group overrides), 17, 18, 19 (views), 20 (auto-group) | parallel; 8 needs 10; 14 needs 10–13; 20 needs 16 |
| 4b | 21 (PWA) | any time after wave 1; touches only config |
| 5 | 22 | sequential |

## Deferred / out of scope

Polish, onboarding, help and full surface screenshots: `2026-12-05-linkr-finish.md`.
