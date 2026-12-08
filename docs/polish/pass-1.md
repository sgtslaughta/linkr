# Polish pass 1 — findings

- Date: 2026-12-07
- Base: `feat/phase1-core` @ `7901149`
- Shots: 1376 PNGs · 87 surfaces · 0 failed (`.impeccable/shots/pass-1/`, `failures.txt` empty)
- Method: 4 critique slices (impeccable critique/audit). Live checks on the production preview (`?demo=1&surface=<id>`): computed contrast, target sizes, `scrollWidth` reflow, Tab/Esc walks. Protocol: task-11 brief, "POLISH PROTOCOL".
- Dedupe: duplicates are merged (keeping the highest severity, with every surface listed). Doubtful rows were checked in code. False positives are kept as `rejected: <reason>`.
- Severity: P0 = broken, inaccessible or data risk · P1 = visible defect, mockup mismatch or inconsistency · P2 = refinement.
- Rows marked **(ruling)** depend on a proposed product decision (see `pass1-batches.md`). The severity shown assumes the ruling is accepted.

Viewport shorthand: `all` = 4 themes × light/dark. `TY` terminal-yellow · `CN` catalog-number · `IG` index-grid · `CG` construction-grid.

## Findings

| id | surface | theme-mode-viewport | criterion | finding | severity | fix commit |
|---|---|---|---|---|---|---|
| P1-001 | every library-backed surface (cards-*, view-*, columns-sections, lens-*, detail-*, title-flap, mobile-*, demo-chip, bulk-bar, link-*, group-*, yaml-*, palette*, keyboard-map, import*, export, autogroup*, sources, add-page, help-*, appearance-*, go-miss, status-*, read-only, group-override, tooltip-*), tour-start, tour-mid | all · 390 | WCAG 1.4.10 reflow | `.mh-tools` is `flex-wrap: nowrap` (views.css:2), so the view switcher `.vs` ends at x=440–448. The page scrolls sideways (90–98px in table views), and the last view buttons are clipped. "Group by" wraps onto 2 lines. Tour step 6 scrolls the page 51px left, and the page stays shifted through step 10. Search views and Trash are fine. | P0 | `251d770` |
| P1-002 | move-to, undo-toast, mobile-move-to | all · 1440/390 | broken surface (harness) | The shots capture the wrong state. `moveTo()` waits for `[role=tree]`, which the sidebar tree already matches, so the Move dialog never opens. undo-toast waits for the text "to Trash", which the detail panel already shows, so Delete is never pressed. Both work when checked live. | P0 | da60017 |
| P1-003 | css-consent | all · 1440/390 | broken surface (harness) | With `?demo=1` and no active source, `kind=null` passes `cssAllowed`. The CSS applies at once and the consent UI ("Allow on this device") never renders, so the shot matches appearance-css. The fixture's `.shell` outline is also drawn off-screen. | P0 | da60017 |
| P1-004 | help-github, help-gitlab, all help topics with links; keyboard-map footer; welcome footer "How Linkr works" | all · both | WCAG 1.4.1 link distinguishable | Tailwind preflight sets `text-decoration: inherit`, and `.help-body a` (help.css:105) only sets `text-underline-offset`. The links show no underline and differ from the body text by only 1.19–1.50:1. The footer links in keyboard-map and welcome have the same problem. | P0 || cb07862 |
| P1-005 | status-saving, status-offline, passphrase (locked) | all light · 390 (<1020) | WCAG 1.4.11 | The compact sync chip is glyph/dot only, drawn in `--warn` #FFC72C in both modes. On light grounds that is 1.38:1 (IG), 1.45:1 (CN) and 1.56:1 (CG/TY). The WifiOff glyph is barely visible. | P0 || 3aba612 |
| P1-006 | every surface with the top bar | TY light+dark · 1440 | 1.4.10 / layout | The top bar is 3px wider than the viewport. `button.sync` (Demo →) ends at x=1443, so its arrow is clipped and the page scrolls sideways. | P1 | `76e394b` `6f307fd` |
| P1-007 | cards-list, lens-tag, demo-chip, bulk-bar, link-add, undo-toast, autogroup, move-to, tooltip-shortcut | all · both | copy / consistency **(ruling R1)** | One group shows 3 counts. Sidebar and h1 meta: "10 links". Monumental count (IG/CG): "15". Header (CG/TY): "15 links in this group". Footer: "10 links here · 5 in subgroups". Button: "Open all 15 in tabs". Under the Tag lens: "15 HERE · 0 BELOW" while the subgroup chips stay visible. | P1 | 2431d9d, 51ad9a8 |
| P1-008 | table-10k, cards-10k | all · both | copy / numbers | Counts are formatted inconsistently: "10,000 links" sits next to "Open all 10000 in tabs", the sidebar "10000", "10000 HERE" and the IG/CG monumental "10000". | P1 | 2431d9d, 9be7cdc, 51ad9a8 |
| P1-009 | detail-link, detail-group, cards-10k | all · 1440 | consistency **(ruling R2)** | The stat "Pinned 0" counts `link.pinned`, but the sidebar "Pinned 2" is a demo *group* named Pinned (sample.ts). In cards-10k it is the other way round: the stat says 3 and there is no Pinned entry in the sidebar. | P1 | d712182, 9539019 (R2: the Pinned stat runs an is:pinned search), 7604b8f (in a group: in:#<id>, figure and results agree) |
| P1-010 | columns-sections, view-start, view-table, stats Top domains, group-override | CN/IG/CG light (invisible), all dark (blank grey square) · 1440 | design / missing state | The missing-favicon fallback (Can I use, Regex101, web.dev) leaves an empty gap in light modes and a blank square in dark modes, so the titles look misaligned. | P1 || d99c8f3 |
| P1-011 | all library surfaces | native modes · 1440 | design vs mockup **(ruling R3)** | Every surface opens in Cards. The CN/IG mockups show index rows with `LR-XX` as the signature. | P2 | bc00f8e |
| P1-012 | cards-list, view-start, columns-sections | CG light · 1440 | design vs mockup | The CG mockup shows 4-column cell-snapped tiles, but the app renders 2 tall columns with about 200px of dead space on the right. | P1 | `92d61a1` `e52f4f5` |
| P1-013 | top bar (all library surfaces) | all · 1440 | first-use clarity | The top bar has about 14 controls. The 3 density icons have no visible label, and undo/redo are icon-only. | P2 | carried to pass 2: the density and undo/redo labels need a top-bar layout decision |
| P1-014 | welcome-gist, welcome-url, source-github, source-gitlab | all light (TY dark too) · both | focus | The programmatically focused `h3.wz-h[tabindex=-1]` gets the 6px `--fg` halo (tokens.css:152), which beats `.wz-h:focus{outline:none}`. It reads as a selected field, and dark modes show no ring at all. | P1 || cb07862 |
| P1-015 | trash, welcome, all CG controls | CG light · 1440; CN/CG welcome | focus / spec §13 | The CG focus ring is red #FF2A1F, against spec §13 "red only for tiny markers". The red 2px frame around the programmatically focused Trash list region reads as an error. | P2 || 3aba612 cb07862 |
| P1-016 | search-results, search-empty, filter-chips, smart-collection, smart-empty | all · both | focus visible / consistency | In light modes a thick outline hugs the inner `<input>`, is clipped and leaves out the `/` key. In dark modes `outline:none` leaves only a 1px border change. Needs one `:focus-within` treatment. | P1 | `76e394b` |
| P1-017 | import, autogroup-empty, any gated primary | CG light+dark · both | states | `[data-theme='construction-grid'] .btn.pri` (construction-grid.css:85, 0,3,0) beats `.btn[aria-disabled='true']`, so a disabled Import or Apply renders as an enabled cobalt button. Verified in CSS. | P1 || 09acb3a |
| P1-018 | read-only, any gated top-bar control | CG light · 1440 | states | Disabled Undo, Redo, + Link and + Group use `--fg-3` #444 against enabled #111, so they don't look disabled. | P1 || 09acb3a |
| P1-019 | welcome | TY light · both | WCAG 1.4.11 | The active step segment is #FFCE00 on #F5F5F2 (1.37:1), and 1.08:1 against the inactive segments. The step state is shown by colour alone. | P1 || a8a1b8b |
| P1-020 | setup-page, help-yaml-schema, help-gitlab, add-page, welcome (linkr.yaml sample), yaml-error excerpt | CG + TY · both | copy clarity / Read mode | Inline `code`/`kbd` and the YAML sample use the body sans with no tint. `lr` reads as "Ir", YAML indentation collapses, and the error caret points at the wrong column. | P1 || a8a1b8b |
| P1-021 | bulk-bar, export | IG dark+light · 1440 | design vs spec §13 | Selected cards, radio rows and the sidebar active row are filled solid orange, against spec "orange: active path only". | P2 | carried to pass 2: needs a product ruling (the IG mockup paints selection solid orange) |
| P1-022 | fill-missing | all · both | consistency | The row checkboxes have no `accent-color`, so they show UA blue. | P2 || a8a1b8b |
| P1-023 | import-dedup | TY dark, CN dark · 1440 | WCAG 1.4.11 (to verify) | Unchecked native radios sample at about 2.5:1. Confirm with a DOM check, then use a custom border `var(--line-3)`. | P2 || a8a1b8b |
| P1-024 | keyboard-map | all · both | target size 2.5.8 | Footer links are 86×17 and 40×16 with about 4px between them, so they fail the spacing exception. | P2 || cb07862 |
| P1-025 | menu-disabled | all · both | states | A focused disabled item ("Import bookmarks…") gets the full selected highlight and looks enabled. | P1 || cb07862 |
| P1-026 | detail-link | CG light · 1440 | WCAG 1.4.11 (redundant) | On the selected cobalt card, the red tag dot is 1.35:1. The text label carries the meaning. | P2 || 7861122 |
| P1-027 | detail-link | TY all · both | clarity | The current group title "Dev →" carries an arrow that suggests navigation. | P2 | carried to pass 2: needs a ruling (the sign arrow is in the TY mockup) |
| P1-028 | title-flap | IG dark · 1440 | design | A stray "-" glyph renders under the tag row in the RS and MDN cards. | P2 || 7861122 |
| P1-029 | cards-tiles | all · 1440; TY light · 390 | design | Icon cards render as about 360×360 tiles with a 16px icon, so only 2 links fit above the fold, and a stray hairline sits bottom-right. At 390 one tile fills the viewport. | P1 | `92d61a1` |
| P1-030 | cards-10k | all · both | design | Spacious cards with no preview show a ~170px letter tile as the hero, plus the same letter as the small icon. | P1 | `92d61a1` |
| P1-031 | view-table | IG dark/light · 1440 | design | The TAGS column clips chips mid-word with no ellipsis or "+N". | P1 | `92d61a1` `20d390f` |
| P1-032 | view-table, table-10k | all · 390 | reflow / design | TITLE is squeezed to about 50px while the SHORT/TYPE columns (empty in 10k) take the width. | P1 | `92d61a1` |
| P1-033 | view-table | all · 1440 | clarity | The funnel icon button next to Sort has no visible label. | P2 | `92d61a1` |
| P1-034 | view-start | TY light · 1440 | layout | Only 3 of the 5 sections are visible, and there is no cue that Reading and Work are below. | P2 | 13429b4 |
| P1-035 | view-start, view-miller, help-yaml-schema | all · both | clarity **(ruling R4)** | The labels are swapped from the ids: "Columns" = `start`, "Start" = `miller`. Neither label describes its view. The schema lists only `cards \| table` for `settings.view`. | P1 | 80e6dc2 |
| P1-036 | view-miller | all · both | states | The view opens with nothing chosen: two-thirds of it is an empty dotted field with no hint. | P1 | `92d61a1` |
| P1-037 | view-miller | all · 1440 | design | With the root shown, the sidebar has no active item. The Start icon looks almost the same as the Table icon. | P2 | 338236d (Start icon); root active item carried to pass 2: needs a Library root row in the sidebar (design) |
| P1-038 | columns-sections | CN dark · 1440 | consistency | "Back to Library" appears only in the Columns view. | P2 | carried to pass 2: P2; Help, Setup and Add from page have Back to library, Trash and search results return through the sidebar; a back button on every view needs a design call |
| P1-039 | lens-domain | CG light · 390 | layout | Domain section headings sit flush at x=0 while the cards are inset 16px. | P1 | `251d770` |
| P1-040 | lens-domain | all · 1440 | design | Every section holds one half-width card, so 15 links take about 5 screens. | P2 | carried to pass 2: the compact lens layout needs a design pass |
| P1-041 | detail-link | all · 1440 | mockup / clarity **(ruling R15)** | The actions are Open plus 5 icon-only buttons, where the mockup labels "Open / Edit / Copy URL". The note "Moves to Trash for 30 days" floats far from the delete icon. | P1 | `37b8953` |
| P1-042 | detail-group | all · 1440 | mockup **(ruling R5)** | With group Dev shown, the panel shows Library stats. Spec §13 asks for a group panel ("LINKS ADDED · DEV") with a hairline plot, but the chart is a filled area. | P1 | d712182, 9be7cdc, 51ad9a8 |
| P1-043 | empty-library | CG light · 1440 | copy | The monumental "0" is labelled "matching links", which implies a filter. | P1 | 2431d9d |
| P1-044 | empty-library | all · both | states | The GROUPS sidebar section is blank: no "No groups yet" line and no New group action. TAGS and SMART COLLECTIONS both have empty copy. | P1 | 2431d9d, 58919b9 |
| P1-045 | empty-library, search-empty | all · both | states / clarity | The top-bar "+ Link" is disabled without a reason. The view switcher, Group by, Save search and "j/k to move" still show when there are 0 links or 0 results. | P2 | 2431d9d, 15ae843 |
| P1-046 | empty-library | all · both | design | The inline "?" icon raises the line box, so the empty-state paragraph has uneven leading. | P2 | 2431d9d |
| P1-047 | empty-group, cards-list | all · 1440 | clarity | Auto-group is offered on an empty group and gives no hint of what it does. "Add link" appears twice. | P2 | 2431d9d |
| P1-048 | loading | all · 1440; IG light · 390 | states / copy | The full library renders while the banner says "Loading your library…" and the top bar says "Opening…", with no skeletons (LoadingRows is unused). At 390 the "Opening…" chip shrinks to a bare black square. | P1 | `da77b81` |
| P1-049 | mobile-drawer | all · 390 | a11y / clarity | The "move group" icon button on every row is `aria-hidden` with `tabIndex=-1` (GroupItem.tsx:101), but it is still visible and tappable, and unlabelled. | P1 | `f0e791b` |
| P1-050 | mobile-drawer | CN dark · 390 | keyboard | When the drawer opens, focus stays on BODY and Tab goes behind the drawer. The first Esc collapses search instead of closing the drawer, and focus is not returned to "Show groups". | P1 | `f0e791b` `2918bb8` |
| P1-051 | mobile-drawer | CN dark, CG light · 390 | design | The scrim is weak: the page behind still reads at near-full contrast. | P2 | `f0e791b` `76e394b` |
| P1-052 | mobile-move-to, move-to (live) | all · both | clarity | Move stays enabled when "Already in this group" is shown. "Move to Trash" sits next to Cancel. "Top level · CAN'T MOVE HERE" gives no reason. | P2 | `843fb3b` |
| P1-053 | table-10k | CN dark, CG light · 1440 | design | The chart's y-axis label "10,000" collides with the end dot and is clipped ("0,000"). The Types legend truncates "Untyped" (P2). | P1 | d712182 |
| P1-054 | table-10k, open-tabs-confirm | all · both | data risk **(ruling R6)** | "Open all 10000 in tabs" has no hard cap. Once "Don't ask again" is set (openTabs.ts), all 10000 tabs open, and nothing says how to undo the choice. | P2 | `22224f3, 55fc4ba` |
| P1-055 | demo-chip | all · 1440 | first-use clarity | There are 3 demo calls to action. The chip reads "Demo" and opens the same thing as Get started. "Keep a copy" only explains itself in a tooltip. | P1 | `da77b81` |
| P1-056 | bulk-bar | all · 390 | clarity | The bulk-bar buttons are icon-only, and touch screens never show tooltips. | P2 | `e5b926a, 3caef2b` |
| P1-057 | trash | CG · 1440 | copy | The column is headed "Kept", but every value reads "Removed in 30 days". | P1 | 3830225 |
| P1-058 | trash | all | copy | "Empty Trash" is title case. | rejected: Trash is used as a proper noun throughout ("Moves to Trash", "Move to Trash"), so it is consistent | |
| P1-059 | trash-empty | TY · 1440 | states | At 0 items the dimmed "Empty Trash" button and the footer hints are still shown. | P2 | 3830225 |
| P1-060 | trash, trash-empty, link-add, group-edit, yaml-editor, add-page | all · both | copy | "Ctrl+Z" is hard-coded, so Mac users see it instead of ⌘Z (`isMac` exists). | P2 | 3830225 |
| P1-061 | link-add | all · both | first-use clarity **(ruling R17)** | The form opened from + Link or Add link has no Group field, and nothing says where the link will go. | P1 | `2bd691a` |
| P1-062 | link-add | all · both | confusing control | A button-styled "Save to Linkr" (the bookmarklet) sits right above the form's own Save. | P1 | `2bd691a` |
| P1-063 | link-add, add-page | all · both | copy / terms | The label "Short name" breaks the `shortname` term rule, and the hint "becomes the catalog number" is CN-only jargon. | P1 | `2bd691a` |
| P1-064 | link-add, add-page | all · both | layout | There is about 40px of empty reserved space under the URL hint, a blank glyph slot in the Icon select, and the jargon hint "Image URLs (YAML)…". | P2 | `2bd691a` |
| P1-065 | link-errors | all · both | copy (errors say how to fix) | For "htp:/not a url" the error reads "Only http, https, ftp, mailto and file links are allowed": wrong for a typo, and it offers no fix. | P1 | 3830225, 450b57c |
| P1-066 | link-errors | all | copy | The shortname-taken error suggests no alternative. | P2 | 3830225 |
| P1-067 | link-errors | all | shot setup | The tag error shows only on blur, and the fixture leaves Tags focused, so the error is never captured. | P2 | da60017, 7da2ad8 |
| P1-068 | group-edit | all · both | copy / clarity | The "Color" placeholder #00A3E0 looks like a real value, and the field doesn't say what it colours. It clashes with "Accent" under Group appearance. | P1 | `7567f32` |
| P1-069 | group-edit | all | clarity | The title "Edit group" doesn't name the group. | P2 | `7567f32` |
| P1-070 | group-edit, group-appearance | all · both | broken surface (harness) | The form shows Name "Pinned" while Dev is on screen, because `e` fires before `plainGroup` updates. | P1 | da60017 |
| P1-071 | group-appearance | all · both | commit model **(ruling R7)** | "Changes apply now, without Save", yet the sheet has Save and Cancel, and Cancel doesn't revert. | P1 | `7567f32, 186d454` |
| P1-072 | group-appearance | all | copy | It says "Saved with the collection" (not a product term), and the section toggle is a lone +/−. | P2 | `7567f32` |
| P1-073 | group-appearance, appearance-colors | TY light · 1440 | alarming warning **(ruling R8)** | The built-in default accent #FFCE00 shows a red "Contrast 1.4:1 — below AA (3:1)" before the user has changed anything. | P1 | 832b04e, 07ce0eb |
| P1-074 | yaml-editor | CN dark · 390; desktop | focus | On open, focus lands on "More" (mobile) or stays on body (desktop), not in the editor. | P2 | 0cd6d11 |
| P1-075 | yaml-error | all · both | copy (error) | The raw parser message is shown, with no plain summary and no reassurance that the library is safe. | P1 | 0cd6d11 |
| P1-076 | yaml-error | all | states | There is no gutter marker or line tint on the failing line. | P2 | 0cd6d11 |
| P1-077 | palette, palette-commands | all · 1440 | clarity | Commands show bare labels, although commands.ts has descriptions. There is no match highlighting. | P2 | 09261e7 |
| P1-078 | palette | TY dark · 390 | layout | The palette doesn't reach the bottom, and the page footer shows through. | P2 | `1434fdb` |
| P1-079 | search-results | all | layout | "Add filter" and "Save search" sit above the "Search: rust" heading. | P2 | 2431d9d |
| P1-080 | search-empty, go-miss | all; CN/IG · 1440 | copy fidelity | `.cap` upper-cases the user's query ("ZZZZQQ"). "Remove a filter" is shown when no filter is applied. | P2 | 2431d9d, 1ff346c |
| P1-081 | appearance-*, tour, tips, validate.ts, settings-types | all | copy / spelling **(ruling R9)** | US and UK spellings are mixed ("Colors", "Solid color" vs "Colour strip", "Every colour", "Use a hex colour"). | P1 | 832b04e (E: panel, settings); 80e6dc2, bc00f8e (C: other strings) |
| P1-082 | filter-chips | CG light+dark · 1440 | layout / mockup | The CG header plane renders the search as a 2-line display title plus a 130px cell "3". It takes about 410 of 900px, leaving one row of results. | P1 || 7861122 |
| P1-083 | filter-chips | all | clarity | Clicking the chip body removes the filter, and the chips show raw syntax ("type:docs"). | P2 | `cb607dd` |
| P1-084 | smart-collection | all · both | confusing **(ruling R18)** | "Save search" is offered on a saved collection, which would create a duplicate. There is no Update, Rename or Delete in the header. | P1 | `cb607dd, 78ba7cd` |
| P1-085 | smart-empty | all | copy | There is a stray space before the full stop ("`tag:…` ."), and the accent-red "0" count reads as an error. | P2 | 2431d9d (space), 51d25ed (red 0) |
| P1-086 | keyboard-map | all · both | first-use clarity | The map omits `m` Move to, `Space` select, `Shift+↓` extend and `Esc`. "Edit" is ambiguous. | P1 | `af53130` |
| P1-087 | keyboard-map | all | focus | Initial focus is on the first "Change", so Enter starts rebinding. "Reset all" has no confirm. | P2 | `af53130` |
| P1-088 | import | all · both | copy | The empty state mentions only the HTML export, although .yaml, .yml and .json are accepted. There is no Cancel, and the "?" has no label (P2). | P1 | fac8d8a, 58919b9, 8e3ff9d |
| P1-089 | import-dedup | all · both | first-use clarity | Skip, Merge and Keep both are unexplained, and "2 duplicates skipped" doesn't say which. | P1 | fac8d8a |
| P1-090 | export | all · both | defaults **(ruling R10)** | HTML is the default, although YAML is "the best backup". | P2 | fac8d8a |
| P1-091 | autogroup, autogroup-empty | all · 1440 | keyboard / radio semantics | Focus opens on the unchecked "Whole library", and its ring reads as selected. Tab then moves to the checked radio in the same group, so there is no roving tabindex. | P1 | `ec96c23` |
| P1-092 | autogroup, autogroup-empty | TY dark, IG dark · 390 | layout | The Scope segmented control wraps, leaving "This group and its subgroups" detached on a second line. | P1 | `1434fdb` |
| P1-093 | autogroup, autogroup-empty | all · 1440 | copy (moves data) | Nothing says that Apply *moves* links or that one Undo reverts it. The dialog jumps about 31px when the preview height changes. There is no Cancel. The empty case offers no next step (P2). | P1 | `ec96c23` |
| P1-094 | welcome | all · 1440 | keyboard (tab order) | Close and the step dots come after the footer in tab order. The Local card is auto-focused with an accent ring that looks pre-selected (P2). | P1 | `478a26b, 9eb14e6` |
| P1-095 | welcome-gist, source-github | all · 1440 | navigation clarity | Two back affordances ("← Ways to start" or "← All sources", and the footer "Back") go to different places. | P2 | `478a26b` |
| P1-096 | welcome-gist, welcome-url | all · 1440 | keyboard (Esc) **(ruling R16)** | Esc is inconsistent: nothing happens, an immediate close, or "Discard this source?" on an untouched form, which blames the user. | P1 | `478a26b` |
| P1-097 | sources | all · both | first-use clarity | The only way into a source's actions is an unlabelled "⋯". | P1 | `478a26b` |
| P1-098 | sources, appearance-theme, settings-general | all · both | keyboard | Initial focus lands on a help or overflow button and pops its tooltip. The Settings help label doesn't match its section. | P2 | `af53130` |
| P1-099 | source-github, source-gitlab | IG light (all) · 390; IG dark · 1440x900 | layout | The sticky footer leaves a gap where scrolled content shows below Back/Continue. On desktop the footer is not sticky, so Continue is below the fold (P2). | P1 | `1434fdb` |
| P1-100 | source-github | all · 1440 | setup success | The token steps have no link to `github.com/settings/personal-access-tokens/new`. Nothing says the repo must exist or whether it can be private. | P1 | cb2ee2a |
| P1-101 | source-github, passphrase | all | copy / terms | "Bookmarks can't be recovered" should say "links". | P2 | cb2ee2a, 8e3ff9d |
| P1-102 | source-gitlab | all · 1440 | wizard ↔ help mismatch | The wizard says "GitLab address" and "Project ID or path". Help says "Instance" and "numeric project ID". | P1 | cb2ee2a |
| P1-103 | passphrase | all · both | copy (alarming) | "Stored unencrypted in this browser…" is shown while "Remember on this device" is unticked. | P1 | cb2ee2a |
| P1-104 | passphrase | all | copy | The unlock copy says "bookmarks", "Not now" doesn't say what happens next, and "it" is ambiguous. | P2 | cb2ee2a, 8e3ff9d |
| P1-105 | conflict | all · both | copy / never confused | "Mine" and "Theirs" don't say where the other version came from. It is unclear whether Keep all and Take all apply at once (P2). | P1 | cb2ee2a |
| P1-106 | status-saving | all · 390 | clarity | The compact chip relies on a small shape alone to tell Saved from Saving. | P2 | `da77b81` |
| P1-107 | status-offline, status-error | all · both | error state | The reason and next step ("will retry", "don't close this tab", "The source refused the write") appear only in the tooltip and aria-label, so touch users never see them. The chip just says "Error", and at 390 the "?" is gone too. | P1 | `da77b81, d5728e8` |
| P1-108 | read-only | all · both | recovery action | The banner "To edit, use Sources…" has no button. | P1 | `da77b81` |
| P1-109 | read-only | all | states | The chip shows a green "Saved" for a read-only source. | P2 | `da77b81` |
| P1-110 | popup-guide | all · both | recovery | There is no Try again, and at 390 only desktop instructions are shown. | P2 | `22224f3` |
| P1-111 | update-available | all · both | copy / icon | The warning triangle is used for a benign update, and the copy doesn't say whether reloading is safe. | P2 | `22224f3` |
| P1-112 | setup-page | all · 390 | mobile order | The page leads with "Drag this button to your bookmarks bar", which can't be done on a phone. | P2 | 15ae843 |
| P1-113 | go-miss | all · both | empty state / recovery | "Nothing matches 'zzzz'" offers no action. At 390 it shows key hints and an empty strip (P2). | P1 | 09261e7, b723c2d |
| P1-114 | help-index | all · both | findability **(ruling R19)** | 31 topics in one flat list with no sections or search. The storage topics are below the fold. | P1 | e2644be, b723c2d |
| P1-115 | help-yaml-schema | all | accuracy | `version` is documented as "default 1 · version: 1", but `FORMAT_VERSION = 2` (schema.ts:8, types.ts:90). Verified. | P1 | 80e6dc2 |
| P1-116 | help-yaml-schema, help-gitlab | all · both | navigation | "Back to results" shows without a search. At 390 the panel footer takes about 95px. | P2 | e2644be (All topics); 390 footer carried to pass 2: its three buttons need two rows at 390, so it needs shorter labels or a menu (copy decision) |
| P1-117 | appearance-theme | TY dark (all) · 390 | WCAG 2.4.11 | The initial focus target "Help: About themes" is hidden under the sticky panel header. | P1 | 0d4ed29 |
| P1-118 | appearance-theme, all appearance-* | all non-default themes · both | never confused | With `?theme=` or `?mode=` in the URL, the picker shows Catalog Number and System as checked. "Set by the page address" gives no remedy. | P1 | 832b04e |
| P1-119 | appearance-theme | all · 1440 | layout | The "About themes" button sits flush on the section header. | P2 | 0d4ed29 |
| P1-120 | appearance-colors | all · 1440 | clarity | No row says what the colour paints (Background vs Surface, Secondary vs Muted, Tag 1–4…). | P1 | 832b04e |
| P1-121 | appearance-colors | CN · 1440, IG dark · 390 | WCAG 1.4.3 | The panel chrome uses the live `--fg-2`, so a bad Secondary text value makes its own labels 1.5–1.6:1. | P1 | 0d4ed29 |
| P1-122 | appearance-colors | all · 1440 | copy | "Contrast 1.6:1 — below AA (4.5:1)" is jargon and doesn't name what the colour is checked against. | P1 | 832b04e |
| P1-123 | appearance-colors, appearance-* | all | consistency / a11y / keyboard | Hex case is mixed. The persistent hint is not tied to the input with `aria-describedby`. "Enter applies" is wrong (blur also applies). Reset buttons already at default stay in the tab order. | P2 | 832b04e |
| P1-124 | appearance-colors | all · 1440 | clarity | "Both modes (editing dark)" is explained only in a tooltip. | P1 | 832b04e |
| P1-125 | appearance-type | all · both | clarity **(ruling R22)** | The font fields show raw, truncated CSS font stacks. | P1 | 832b04e, 25c8e91 |
| P1-126 | appearance-type, -shape, -background, -slots | TY light · both | WCAG 1.4.11 | The range thumb uses `accent-color: var(--accent)` (appearance.css:57) and is 1.36:1. The unfilled track is 1.07:1 (P2). | P1 | 0d4ed29 |
| P1-127 | appearance-shape | all · 1440 | clarity | Spacing, Row height, Card width and Icon size don't say where they apply. Card width is a minimum, so the slider seems to do nothing. | P1 | 832b04e, 25c8e91, e35e448 (all four wired in every view; sliders back), 4b9f91f (table rows floored at their content), 39ba066 (IG cards, TY Columns rule), 772b957 (sidebar on the right) |
| P1-128 | appearance-background | all · both | broken effect **(ruling R11)** | A solid background is invisible because panels at Surface opacity 1 cover it. | P1 | 832b04e |
| P1-129 | appearance-background | all · 1440 | clarity | Value has no swatch, Tint has no placeholder, Dim and opacity have no units, and the image-only controls show for a solid colour. | P1 | 832b04e |
| P1-130 | appearance-slots | all · both | clarity | "Slots" is jargon, and the labels are ambiguous. Grid cell stays enabled when Grid is None. | P1 | 832b04e |
| P1-131 | appearance-presets | all · 1440 | clarity **(ruling R12)** | The built-in themes are repeated as presets, with no explanation and no active marker. | P1 | 832b04e |
| P1-132 | appearance-presets, appearance-css | CN/IG/TY light · 1440 | WCAG 1.4.3 | `.tp` inputs have no `::placeholder` rule (forms.css covers only `.field`), so placeholders are 3.5:1. The paste-YAML box has no visible label. | P1 | 0d4ed29, 832b04e |
| P1-133 | appearance-css | all · 1440 | clarity | Nothing says which classes can be targeted, and the warning is jargon-heavy. | P1 | 832b04e |
| P1-134 | appearance-presets | all · 1440 | alignment | The user preset's Apply button is out of line, and the YAML placeholder is in sans. | P2 | 0d4ed29 |
| P1-135 | appearance-* (docked) | all · 1440 | live preview **(ruling R21)** | The 420px docked panel covers the app (header count, right column, footer) instead of narrowing it. | P1 | 0d4ed29, dfbdff8 |
| P1-136 | appearance-layout | all · both | layout / clarity | The "Card shows" reset floats on its own. The stats toggle uses a different pattern. The Sidebar position does nothing on mobile. | P2 | 832b04e (partial: sidebar hint); rest carried to pass 2: the Card shows reset and the stats toggle need a panel layout pass |
| P1-137 | appearance-* | all · 390 | live preview | The full-screen sheet hides the app, so changes can't be seen while editing. | P2 | carried to pass 2: a live preview on phones needs a sheet design (peek or half height) |
| P1-138 | group-override | all · 1440 | clarity **(ruling R14)** | Nothing shows that Dev has its own look, so global accent and card changes seem not to apply there. | P1 | 832b04e (E: panel note); 2431d9d (C: header chip) |
| P1-139 | group-override | IG dark/light · 1440 | visual defect | In the icon-card style, "Excalidraw" breaks mid-word ("Excalidra/w"). | P1 | `92d61a1` |
| P1-140 | settings-general | all · both | clarity | The tab limit is split across two sections (number in General, toggle in This device). | P1 | 6fb9dd0 |
| P1-141 | settings-general | all | copy | Two hints are hard to parse (title lookup, Open all limit). | P1 | 6fb9dd0 |
| P1-142 | settings-types | all · both | clarity | Nothing explains what a Type is. "Id" should read "ID". Icon needs typed names, although GlyphPicker exists. There is no colour swatch, and required fields are not marked (P2). | P1 | 6fb9dd0, 25c8e91 |
| P1-143 | tour-mid (step 5) | all · 1440 | tour target | "Shortnames" highlights the whole detail pane, which shows "No link selected". The go-links prerequisite is not mentioned. | P1 | b203042 |
| P1-144 | tour-mid (step 8) | all · 1440 | tour target / copy | "Saving and sync" has no target in the demo, and "Changes save automatically" contradicts the demo banner. | P1 | b203042 |
| P1-145 | tour-start, tour-mid | all · 390 **(ruling R20)** | tour target | Steps 5 and 7–10 have no visible target on mobile, and step 10 says "Press ?" on a touch device. | P1 | b203042, b723c2d |
| P1-146 | tour-start, tour-mid | all · 1440 | copy / keyboard | "This short tour" has 10 steps. There is no scrim. Tab escapes the non-modal card. | P2 | b203042 (copy), 5b2d1ca (modal card, scrim, Tab trap), 4e7e9c1 (Esc on the phone nav step returns focus) |
| P1-147 | tooltip-disabled, menu-disabled | all | copy | The read-only reasons are phrased differently, and the tooltip gives no fix ("save a copy in Sources to edit"). | P2 | 15ae843, 8e3ff9d |
| P1-148 | fill-missing | CN dark · 1440 | keyboard / clarity | Each row has 2 tab stops (36 in all), there is no Select all, and the chevron's meaning is hidden. | P2 | `e5b926a` |

## Clean surfaces

No surface-specific findings, only the systemic rows above (mostly P1-001): **welcome-open-existing**, **archived-hidden**, **search-results** (P1-016 and P1-079 only), **tooltip** and **tooltip-shortcut** (P1-007 only).

Verified clean in the critiques: every slice dialog's text is ≥ 4.5:1 in all 8 theme-modes. Input borders are ≥ 3:1. Esc closes each dialog/panel and returns focus to its opener (Appearance, Sources, Auto-group, Open all, Help, Move to, palette). Help traps Tab. Toasts pause on hover/focus and have a live region. Error text is 5.4–8.0:1.

## Counts (after dedupe)

| severity | count |
|---|---|
| P0 | 5 |
| P1 | 85 |
| P2 | 57 |
| rejected | 1 |
| **total rows** | **148** |

Raw input was P0 10 · P1 104 · P2 90 across 4 slices. Duplicates were merged into the rows above, keeping the highest severity. Minor P2s on the same surface and file are folded into their P1 row (marked "(P2)" in the text).

## Pass 1 close (2026-12-07)

- All P0 and P1 rows are fixed and reviewed; batches A–E and the tail batch merged (base 7901149 → c2e1305).
- Gate on c2e1305: `npm run check` 2390 passed · `npm run e2e` 100 passed · `npm run build` ok · `check:offline:dist` no external hosts · `check-reflow` 696/696 at 390 · `check-tokens` 80/80 · `check-table-rows` 36/36.
- Rulings on carried P2s: P1-027 closed — keep the TY sign arrow (it is the mockup's signature element). P1-021 carried to pass 2 with a ruling — follow spec §13 ("orange: active path only"): selected rows/cards use a tint, the active nav path keeps solid orange.
- Carried to pass 2 (P2): 013, 021, 034 (partly), 037 (root), 038, 040, 116, 136, 137; TY search with the save-error chip; review minors (in:# name clash, raw id in search box after Pinned, Columns fade AA mode).
- Re-shoot: pass 2 starts from a full fresh shoot of every surface; its critics also confirm each pass-1 P0/P1 is closed on screen.
