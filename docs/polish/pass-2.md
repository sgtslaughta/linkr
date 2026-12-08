# Polish pass 2 — findings

- Date: 2026-12-07
- Base: `feat/phase1-core` @ `e7f6ca0`
- Shots: every surface × 4 themes × light/dark × 1440/390 (`.impeccable/shots/pass-2/`, `failures.txt` empty). Mockups rendered at 1440×900 from `docs/design/themes/*.html` for side-by-side checks.
- Method: 4 critique slices (impeccable critique/audit, pass-2 weighting: mockup fidelity, derived modes, 390 layouts, copy). Live checks on the production preview (`?demo=1&surface=<id>`, driven with `scripts/lib/pw.mjs`): tile tag boxes, TY search width, docked-panel top bar, shape sliders, help lightbox and full help, Gist token copy. Inputs: `pass2-slice{0..3}.md`, `pass2-carry.md`, controller rulings `pass2-rulings.md` (Q1–Q13, binding).
- Dedupe: rows with one root cause are merged (highest severity kept, every surface listed). Q9 was verified in code (see P2-040).
- Severity: P0 = broken, inaccessible or data risk · P1 = visible defect, mockup mismatch or inconsistency · P2 = refinement.
- Rows marked **(Qn)** follow a binding controller ruling. Status is `open` for every row until its batch merges (`pass2-batches.md`).

Viewport shorthand: `all` = 4 themes × light/dark. `TY` terminal-yellow · `CN` catalog-number · `IG` index-grid · `CG` construction-grid.

## Findings

| id | surface | theme-mode-viewport | criterion | finding | severity | fix commit |
|---|---|---|---|---|---|---|
| P2-001 | cards-list, lens-tag, lens-domain, detail-link, title-flap, archived-hidden, demo-chip, bulk-bar, undo-toast, yaml-editor, search-results, filter-chips, smart-collection | IG all, CG all · 1440 | data visible / legibility | Tile tag row is `max-height:24px; overflow:hidden; flex-wrap:wrap` (tiles.css:126). IG adds `row-gap:24px` (index-grid.css:56), so the 2nd tag wraps out of the box and vanishes with no "+N" (Rust std docs loses `reference`, MDN too). CG truncates every chip to "dev/…" / "refer…" even with room, so dev/rust and dev/frontend differ only by dot colour. The table shows the same chips in full. Add a "+N" overflow chip like the table (P1-031) and stop the early CG truncation. | P1 | open |
| P2-002 | cards-tiles | CG light+dark · 1440/390 | visual defect · **regressed: P1-029** | Icon tiles: the header hairline cuts through the icon (Vite, Can I use, Regex101, Excalidraw, HN half hidden), the stray half-width hairline is back bottom-right, and the upper half of each tile is empty. | P1 | open |
| P2-003 | bulk-bar | CG light+dark · 1440/390 | visual defect | The selection checkbox is drawn over the favicon in the tile header ("☐ )gh"). | P1 | open |
| P2-004 | cards-list, detail-group, view-*, detail-*, lens-* (stats card) | CN all, IG all · 1440 | mockup / spec §13 · **regressed: P1-042 (plot)** **(Q11)** | The stats card is one design in every theme: a filled gradient area with a 2px line, accent-coloured end dot, big figure and Top-domains bars. CN's signature is a thin hairline pulse plot, and CN uses red as a general accent (chart, bars, big figure, toolbar rule, card shortnames, Dev folder icon) where the mockup keeps red to tag strips. IG paints the chart fill, dot, big "10" and all bars orange against "orange = active path only". Add a per-theme chart rule (CN thin line plot, IG no accent fill). | P1 | open |
| P2-005 | cards-list, view-table, detail-link | CN, IG native · 1440 | mockup signature **(Q11)** | Catalog numbers show as bare "GH"/"RS" (CN in red on cards). The mockups lead with a prefixed `LR-GH` in large mono grey, and the detail head reads `LR-RS`. Both builtins set `shortPrefix: ''`. In the table, "SHORT" is an 11px small-caps column, not the leading column. Implement the `LR-` prefix and a shortname-leading row. | P1 | open |
| P2-006 | cards-list, lens-*, empty-* | IG dark (native) · 1440 | mockup scale **(Q11)** | The monumental count is about 60px tall; the mockup's "13" is about 160px and dominates the header. Size it per the mockup. | P1 | open |
| P2-007 | cards-list, lens-tag, archived-hidden | IG all · 1440 | layout | Tiles are 264px in 2 columns and end at x≈823 of a 1048 content edge: about 225px of dead dotted space. P1-012 was fixed for CG only. | P1 | open |
| P2-008 | table-10k, cards-10k | IG, CG all · both | copy / numbers · **regressed: P1-008** | The monumental count shows "10000" next to "10,000 links", "Open all 10,000" and the stats "10,000". In CG the numerals wrap to a 2nd line, so the cobalt header is about 300px tall and pushes the table below the fold at 1440. | P1 | open |
| P2-009 | lens-domain, lens-tag, view-start, open-tabs-confirm, popup-guide | all · 1440 | consistency (R1) | Count sources disagree on one screen: under a lens the header says "15 links" while the stats card says "10 links · 5 in subgroups"; the Start column header says "Dev 15" (no label) while the sidebar says 10; open-tabs-confirm's header "Dev 10 links · 5 in subgroups" next to "Open all 15" reads 10 as the total (P2 part). Use R1's wording ("10 here · 5 in subgroups") everywhere. | P1 | open |
| P2-010 | every library surface, filter-chips, smart-collection | TY light+dark · 1440 | layout / clarity | The TY top bar squeezes the search to 142px (230px with a query), so the placeholder is cut ("Search links, tags, sho") and the query runs under the clear ×. Other themes give about 300px. Carry: TY search next to the save-error chip. | P1 | open |
| P2-011 | link-add, link-errors, group-edit, group-appearance, move-to, mobile-move-to, search-*, filter-chips, smart-*, import, keyboard-map, lens-* | CN light+dark · both | never confused (focus vs error) | The CN focus ring is a thick red/maroon frame, and error fields use a red border, so a freshly focused empty URL field looks invalid (compare link-add with link-errors). Also on Find a group and Group by. | P1 | open |
| P2-012 | cards-list, detail-link, bulk-bar, undo-toast, import-dedup, export, palette, palette-commands | IG light+dark · 1440/390 | spec §13 **(Q10, carry P1-021)** | Selected cards, selected radio rows (import-dedup, export), the active palette row and the selected tile are still solid orange. Selection uses a tint; solid orange stays on the active nav path only. | P1 | open |
| P2-013 | view-start, empty-library | TY all · 1440/390 | icon meaning | The sign band for the Library root uses a magnifier glyph, which reads as search. | P1 | open |
| P2-014 | welcome, welcome-open-existing | CG light+dark · both | WCAG 1.4.11 / state | Step indicator: the active segment is cobalt, the 3 inactive ones solid black (light) or white (dark) at the same weight; the current step is not readable. Same problem P1-019 fixed for TY. | P1 | open |
| P2-015 | appearance-*, settings-*, tour-start, tour-mid | CG, TY both modes · both | design vs mockup (header style) | Panel and dialog section headings (COLORS, SHAPE, GENERAL, TYPES) and the tour's "5 OF 10" use CN's letterspaced mono caps in every theme. CG and TY library headings are sentence case ("Groups", "Links added · Dev"). | P1 | open |
| P2-016 | columns-sections, help, setup-page, add-page | all · both | copy: one term per concept **(Q13)** | "Back to Library" (GroupHeader) vs "Back to library" (AddFromPage, HelpPage, SetupPage, help, walkthrough). Canonical: "Back to library". | P1 | open |
| P2-017 | demo-chip, every library surface (mobile top bar), tour-start, view-miller | all · 390 | copy: one term per concept **(Q2)** | At 390 the demo chip shortens to "Start" (`.sync-short`, DemoChip.tsx:42), the same word as the Start view in the switcher just below. Use "Get started" at every width; if it can't fit at 390, the button moves into the ⋯ overflow menu. | P1 | open |
| P2-018 | appearance-* (docked), help-* (docked), appearance-type, appearance-slots | all · 1440 (TY also 1680) | layout · **regressed: P1-135 (top bar part)** **(Q3)** | The docked panel narrows the main area but not the nowrap top bar: "Get started" sits under the panel (x 936–1062 CN, 1098–1219 TY vs panel at 1020), "App…" is cut, Sources and the status chip are hidden, and in TY the search collapses to a boxed icon that looks focused. In CG the view switcher overflows the main column and "Start" is cut at x≈580. The top bar must size to its container and use its compact/overflow mode when narrow. | P1 | open |
| P2-019 | appearance-shape (docked) | all · 1440 | live preview **(Q4)** | With the panel docked, a click on the view switcher only closes the panel (light dismiss); the view doesn't change. Row height mostly affects Table/Columns/Start, so the user must close, switch and reopen to see it. The panel stays open on top-bar nav; Esc/close still close it. | P1 | open |
| P2-020 | undo-toast, update-available | all · 390 | target obscured | The phone toast (top:64px, toast.css) sits on the demo banner and covers "Keep in this browser"; the update-available toast half-hides the group title "Daily" (P2 part). | P1 | open |
| P2-021 | status-error | all · 390 (1440 too) | never confused / copy **(Q13)** | The failure shows twice: banner "Couldn't save… [Try again] [Open Sources]" plus toast "Unsaved changes: Couldn't save to Team links [Retry]". At 390 the toast covers the banner text. Drop the toast while the banner is up; one label, "Try again". | P1 | open |
| P2-022 | help storage-file.gif step 3/4, local-file status banner | all · both | never confused **(Q6)** | The local-file permission prompt is shown as a red **ERROR** banner: "Linkr can't open linkr.yaml until you allow it. Select Allow saving." (file.ts:24). The library is plainly open behind it, so "open" is wrong ("save to"). Show it as a neutral info state: "Linkr needs your OK to save to linkr.yaml. Choose Allow saving." Then re-shoot the GIF. | P1 | open |
| P2-023 | link-add, link-errors | all · 390 | confusing control | The bookmarklet tip ("Drag to bookmarks bar: Save to Linkr") shows on phones, where there's no bookmarks bar, and takes about 100px of the sticky footer. Hide it below 640px and on coarse pointers. | P1 | open |
| P2-024 | view-table, detail-link, table-10k | all · both | copy: one term per concept **(Q13)** | The shortname has 3 labels: table column "SHORT", detail field "Short", forms/help "Shortname". Canonical: "Shortname". | P1 | open |
| P2-025 | empty-library, welcome | all · both | copy: one term per concept **(Q13)** | The same content is the "demo" ("Explore the demo", "Demo library") and the "sample collection" ("Load sample"). Also "Import bookmarks" (empty state, menu, dialog) vs "Import browser bookmarks" (welcome, help heading). Canonical: "demo", "Import bookmarks". | P1 | open |
| P2-026 | palette, palette-commands, keyboard-map, group lists, link-add, group-edit | all · both | copy: one term per concept **(Q13)** | Adding a link is "Add link" (header, sheet, top bar name) and "New link" (palette); adding a group is "Add group" and "New group" (palette, sidebar empty state). Opening tabs is "Open all 15" / "Open all in tabs" and "Open group in tabs" (keyboard map). Canonical: "Add link", "Add group", "Open all in tabs". | P1 | open |
| P2-027 | tooltip-disabled, menu-disabled, read-only, autogroup, add-page, sources | all · both | copy: one term per concept **(Q13)** · P1-147 not closed | The read-only remedy has 4+ phrasings and mixes "source" and "library": banner "This source is read-only. Save a copy somewhere else…", button "Save a copy…", tooltip "Read-only: to edit, add a source and save the library there", menu "Read-only library: import into one you can edit" / "This library is read-only", AddFromPage "use Sources and save the library to another place". Canonical: "library" + "Save a copy…" (see Q13 table). | P1 | open |
| P2-028 | welcome-gist, welcome-url, source-github, source-gitlab, link-add, add-page, group-edit, passphrase, settings-types | all · both | explanatory placeholders **(Q12)** | Empty fields with no placeholder (only a hint below): GitHub/GitLab token, Name, Owner, Repository, Project ID or path, Passphrase (wizard, passphrase dialog); Title, Shortname (link form); Description (group form); ID, Name, Color, Domains (Types). Settings-types: the empty Color swatch shows solid black like a chosen value. Every empty text field gets an example value (e.g. `octocat`, `bookmarks`, `group/project`, `rs`, `Rust std docs`, `What this group is for`; secrets get a format hint such as `github_pat_…`). | P1 | open |
| P2-029 | add-page, link-add, tour-mid (step 5), go-links setup, help GIF captions (go-links.gif 6/6) | CG, TY (fonts where l/I match) · both | copy / Read mode · **regressed: P1-020 (partial)** **(Q1)** | `lr <shortname>` is set in body sans in the Shortname hint (LinkForm.tsx:136), tour step 5 (tourSteps.ts:34-37), GoLinksSetup helper and the burned-in GIF caption ("Now type Ir lin…"), so "lr" reads "Ir". Every typed command/code token renders in `--mono-code`. | P1 | open |
| P2-030 | trash | all · 390 | clarity | At 390 the row meta collapses to "Dev · today · in 30 days" and the column labels are lost. Write "From Dev · deleted today · removed in 30 days". | P1 | open |
| P2-031 | help media (all GIFs, most PNGs), help-* | live · 1440 + 390 | legibility **(Q6, carry)** | Figures render 391px wide in the docked panel (358 at 390), so UI text in a 720px GIF is 3–4px; Open full size shows it at 720px in a 940px dialog (about 7px). Re-shooting at 1280 did not help. Crop each walkthrough to the region it explains (dialog/panel + margin) so text is ≥ 11px at its rendered size on the full help page. | P1 | open |
| P2-032 | help media lightbox | live | WCAG 2.2.2 **(Q6, carry)** | Open full size holds only `<img src=gif>` (HelpFigure.tsx:44-46): no Pause/Play, so a 13–23s looping GIF can't be stopped. Show the GIF at native size with Pause/Play inside the dialog; the docked figure keeps Open full size. | P1 | open |
| P2-033 | help-github, source-github (Gist connect), github-gist.gif | all | wizard ↔ help mismatch **(Q8)** | Help says Fine-grained tokens → Account permissions → Gists: Read and write; the wizard's how-to (writeProbe.ts:16, sourceForm.ts:42, connect.ts:171) says Tokens (classic) → gist scope. Verify against GitHub docs; one recommended path in both, the alternative in one line. | P1 | open |
| P2-034 | help (Groups and links topic), organize.gif | all | copy vs UI label **(Q13)** | "Choose Add group in the top bar" / "Use Add link or Add group in the sidebar or list" (basics.ts:121-136), but the top bar shows "+ Link" / "+ Group" (icon-only at 1280, where organize.gif was shot). Name what is on screen. | P1 | open |
| P2-035 | help (full page), help-index | live · 1440 | navigation **(Q7)** | "Open full help" (tooltip "Read every topic on one page") goes to `#/help`, an index only; choosing a topic goes to `#/help/<id>`, which drops back into the library with the docked panel at 400px. A topic chosen in `#/help` shows full-width on the help page with back to the index; button copy matches. | P1 | open |
| P2-036 | appearance-shape | IG, CG · 1440 + 1920 | broken control · **regressed: P1-127 (Card width)** **(Q5)** | Card width does nothing in grid themes: cards are Grid cell × `--cols` (tiles.css:152-162) and `--card-w` is ignored (IG 356→356, 264×2→264×2; CG 308→308, 168×4→168×4). The hint "at least about 1.5× this wide" is wrong for CG and hard to follow everywhere (P2 part). In IG/CG the slider sets how many grid tracks a card spans (1–3), with a per-theme hint. | P1 | open |
| P2-037 | appearance-shape | all · both | hint accuracy **(Q5)** | The Row height readout matches no row on screen (CN "48px" vs sidebar 30 / table 32; TY "64px" vs 32/34): the token is applied as a delta (`--row-d`, apply.ts:16). Show the real px or relabel to a relative scale. | P1 | open |
| P2-038 | appearance-css, css-consent | all · both | never confused | The CSS placeholder `.row { letter-spacing: 0.02em; }` targets a class that doesn't exist and contradicts the "Stable classes" list below it (.shell .nav .mh .tile). Use `.tile { … }`. | P1 | open |
| P2-039 | css-consent | all · both | informed consent | The user is asked to "Allow on this device" without seeing the CSS: the textarea is empty (placeholder only) and the waiting library CSS is hidden by design (sections-advanced.tsx:173). Show the waiting CSS read-only (e.g. a `<pre>`). | P1 | open |
| P2-040 | passphrase | all · both | data / harness **(Q9)** | The fixture shows the demo library's groups, cards and stats behind "Unlock your library". Verified in code: **fixture-only** (`fakeSource('locked')` in surfaces.sync.ts sets a status on the loaded demo; in the real app `openSource` decodes an encrypted cache only with the passphrase, so a locked library's content never loads). Fix the fixture to an empty/locked store. To check live: `openSource` does not clear the store, so switching from library A to a locked library B may leave A visible behind the dialog (A's own content, not B's: not P0 under Q9); clear it if confirmed. | P1 | open |
| P2-041 | view-start | all · 1440/390 | layout (carry P1-034) | Only Daily, Dev and Games show; Reading and Work sit below the tall Dev column with no cue. | P2 | open |
| P2-042 | view-start, view-miller, columns-sections | all · 1440 | consistency (carry P1-037) | At the library root no sidebar row is active (needs a Library root row). | P2 | open |
| P2-043 | columns-sections, all views | all · both | consistency (carry P1-038) | "Back to library" exists only in Columns among the views. | P2 | open |
| P2-044 | view-miller | all · both | clarity | First-column group rows carry no counts or folder icons, unlike the sidebar. | P2 | open |
| P2-045 | lens-domain | all · 1440 | layout (carry P1-040) | One half-width card per domain section; 15 links take several screens. | P2 | open |
| P2-046 | cards-list | CG all · 1440 | clarity | Every tile title has an unexplained red square marker; it reads as an error or unread flag. | P2 | open |
| P2-047 | cards-list, columns-sections, view-*, empty-library, empty-group | all · 1440 | copy duplication | The keyboard hint shows twice with different wording (panel "j k move · Enter opens · / search", footer "j / k to move · Enter to open"), also where there is nothing to move to. | P2 | open |
| P2-048 | every library surface | all · 1440/390 | first-use clarity (carry P1-013) | Density (3 icons) and undo/redo have no visible label at 1440; at 390 +, folder+, library, ⋯ and the view switcher are icon-only, and touch shows no tooltips. | P2 | open |
| P2-049 | cards-list, view-table | IG/TY · 390 | mobile layout | Header plus controls take about 480–575px before the first card or row. | P2 | open |
| P2-050 | table-10k, view-table | all · 390 | reflow | An all-empty Shortname column still reserves about 90px, so titles start at x≈200. Drop the column when every value is empty. | P2 | open |
| P2-051 | table-10k, view-table | CG all · 1440 | consistency | The CG table drops the DOMAIN column that the other themes show. | P2 | open |
| P2-052 | detail-link | all · 1440 | consistency | Pin tooltip "Show in Pinned" vs aria-label "Pin"; "Move to…" is icon-only where the IG/TY mockups have a text button. | P2 | open |
| P2-053 | mobile-move-to, move-to | all · both; CN light | clarity (carry P1-052 part) | "Move to Trash" shares the Cancel/Move row; in CN light the disabled Move looks like the enabled Cancel; "Already in this group" shows before any pick; about 150px of empty tree. | P2 | open |
| P2-054 | mobile-drawer | all · 390 | consistency | The active row (Daily) loses its count in the drawer. | P2 | open |
| P2-055 | empty-library | all · both | states | Top-bar "+ Link" is greyed with no reason while the empty state offers an enabled "Add link"; 4 zero counts on one page. | P2 | open |
| P2-056 | welcome | all · both | clarity | "Open an existing linkr.yaml…" repeats the Local card; "Save from any page" doesn't say it is the bookmarklet; at 390 the Remote card is behind the 140px sticky footer. | P2 | open |
| P2-057 | loading | TY light+dark · 1440 | consistency | The loading header is plain "Library" with no sign band, so the page jumps when the band appears. | P2 | open |
| P2-058 | welcome-open-existing, title-flap, detail-group, archived-hidden | all · 1440 | harness | Shots are byte-identical to welcome / cards-list; they don't show row focus, the flap, or a group vs link panel (surfaces.library.ts:54, :93). | P2 | open |
| P2-059 | empty-group | all · both | clarity | No visible rename/delete for an empty group; actions live only in the sidebar context menu. | P2 | open |
| P2-060 | demo-chip | all · both | first-use clarity | Two demo calls to action ("Keep in this browser" banner, "Get started" chip); only a tooltip explains the difference. | P2 | open |
| P2-061 | bulk-bar | all · 390 | states | The bulk bar is in the page flow and scrolls away with the list. Make it sticky. | P2 | open |
| P2-062 | link-add, group-edit | all · 390 | copy | "Ctrl+Z" hints show on touch devices; "Set up" in the link-add tip isn't underlined while "Don't show again" is. | P2 | open |
| P2-063 | link-errors | all · both | layout shift | When errors show, the Icon field disappears and the form reflows. | P2 | open |
| P2-064 | group-edit, link-add | all · 1440 | consistency | Edit group pins Save/Cancel to the sheet bottom, Add link places them inline; undo copy differs ("Ctrl+Z undoes." vs "Changes are one undo step (Ctrl+Z)."). | P2 | open |
| P2-065 | group-appearance | all · both | clarity | "Reset group appearance" is a faint full-width button that reads as an input; Background hint "What sits behind the app" is wrong in group scope. | P2 | open |
| P2-066 | yaml-error | all · 1440 | proximity | The error summary sits about 350px below the failing line 2; the only line marker is a faint tick. | P2 | open |
| P2-067 | palette, palette-commands | all · 1440 | clarity | Export description is cut ("…browser bookm…"); "new" lists LWN.net with no match highlight; shortnames are upper-cased in CN/TY although typed lower case. | P2 | open |
| P2-068 | search-results, search-empty | all · both | clarity | No match highlight on cards; footer "6 links" repeats the header; "Save search" offered at 0 results (P1-045 partial). | P2 | open |
| P2-069 | filter-chips, smart-collection | IG · 1440; CG · 390 | layout | The heading is cut to "Search: tag:dev/rust…". | P2 | open |
| P2-070 | smart-empty | CN, TY · 390 | layout | The inline "?" help icon wraps onto its own line. | P2 | open |
| P2-071 | keyboard-map | all · 1440 | findability | Fixed keys (Move to, Space, Shift+↓, Esc) sit below the fold of a scrolling body with no cue. | P2 | open |
| P2-072 | import | TY light, CN light · both | states | Disabled Import (#4D4D47 TY, #5C5C5C CN vs #111 enabled) barely differs from enabled. | P2 | open |
| P2-073 | export | all · 1440 | consistency | No Cancel; primary Download on the left. Other dialogs use Cancel + primary on the right. | P2 | open |
| P2-074 | demo-chip, link-add, link-errors, smart-collection | various | shot stability | Favicons change between shots (Vite red "V" vs logo; docs.rs red tile in TY dark): an icon-load race. | P2 | open |
| P2-075 | autogroup-empty | all · both | copy / next step | "Try Type or Whole library." is plain text, not actions; "library." widows at 1440. | P2 | open |
| P2-076 | fill-missing | all · both | consistency | No Cancel in the footer; the last row is cut with no scroll cue. | P2 | open |
| P2-077 | conflict | CN · 390 | layout | "Take all from Team links" is below the fold with no sticky footer; "Apply" is vague ("Apply choices"). | P2 | open |
| P2-078 | help (conflict topic) | all | copy | Numbered steps 1–2 are events, not user actions; number only the actions. | P2 | open |
| P2-079 | status-error | all | colour semantics | The "NOT SAVED" badge is warn yellow while the chip is error red. | P2 | open |
| P2-080 | status-saving | all light · both | non-text contrast | The Saving glyph is a #FFC72C square on light grounds (about 1.5:1); the label carries the meaning. | P2 | open |
| P2-081 | popup-guide | all | copy | "choose 'Always allow', then Done." sits above Linkr's own Done; say "the browser's Done". | P2 | open |
| P2-082 | setup-page | all · both | design / copy | No theme signature; body column (about 430px) narrower than the rules and URL field (670px); "▸" vs "→" separators; "⌘K" hard-coded on Linux. | P2 | open |
| P2-083 | add-page | all | keyboard / copy | Initial focus lands on Group, not URL; hints lack final periods. | P2 | open |
| P2-084 | appearance-theme | all · both | focus | The initial focus ring on "All devices" overlaps the label start. | P2 | open |
| P2-085 | passphrase | all | consistency | No reveal toggle (unlike token and encryption fields); the checkbox paragraph mixes the loss warning with what "Not now" does. | P2 | open |
| P2-086 | source-github, source-gitlab | all | a11y label | Token eye button and section "?" are icon-only; confirm accessible names and tooltips. | P2 | open |
| P2-087 | help footer | CN, IG · 1440; all · 390 | layout (carry P1-116) | The three footer buttons wrap to two rows (about 95px). | P2 | open |
| P2-088 | help figures | live | Read mode | The figcaption sits under Pause/Open, detached from the image, and repeats the title burned into frame 0. | P2 | open |
| P2-089 | help figures | live | motion | Pause swaps to the poster (title card), not the current frame; Play restarts. | P2 | open |
| P2-090 | help GIF captions | import-bookmarks, encryption, storage-file | copy | Double terminal: "Import bookmarks….", "Encrypt….", "linkr.yaml….". | P2 | open |
| P2-091 | help open-tabs.gif | — | copy | Step 4/4 "Choose Open N tabs (N is the number of links)" while the frame shows "Open 15 tabs"; the last frame shows nothing happening. | P2 | open |
| P2-092 | help GIFs (all) | — | fidelity | Shot at 1280×720, so the top bar is icon-only; 1440 users see labels. | P2 | open |
| P2-093 | appearance-shape | CN/IG · 1440 docked | layout | At Spacing 16px the detail stat label truncates to "Untagg…". | P2 | open |
| P2-094 | appearance-shape | TY dark · 1440 | layout | At Spacing 4px the sidebar's Dev chevron sits at x≈5, against the window edge. | P2 | open |
| P2-095 | appearance-background | TY dark · 1440 | layout | The "Panels cover the background" warning is squeezed into a 150px bold column over "Set to 85%". | P2 | open |
| P2-096 | appearance-background | all · 1440 | consistency | Value hex lowercase (`#dfe8f5`) vs uppercase in Colors; the Value row has no reset, so the field runs into the reset column. | P2 | open |
| P2-097 | appearance-layout | all · both | layout (carry P1-136) | The "Card shows" reset floats alone; "Library stats card" uses a checkbox+On pattern unlike other rows. | P2 | open |
| P2-098 | appearance-*, group-appearance | all · 390 | live preview (carry P1-137) | The full-screen sheet hides the app, so "Previewed now" changes can't be seen. Needs a peek/half-height sheet design. | P2 | open |
| P2-099 | appearance-slots | all | copy | UI says "Theme details", preset YAML/schema key is `slots`. | P2 | open |
| P2-100 | css-consent | all · both | copy | Banner "Allow" / "Keep off" vs panel "Allow on this device"; "Waiting for your OK" is informal; Apply's disabled tooltip gives no reason. | P2 | open |
| P2-101 | settings-general | all · both | copy / clarity | Demo shows Autosave ON ("Write changes to the file…") while the banner says changes aren't saved; "Ask before opening many tabs" says "Saved on this device" but sits in General. | P2 | open |
| P2-102 | settings-types | all · both | clarity | "Optional" sits detached under the Icon select; the required `*` is never explained. | P2 | open |
| P2-103 | tour-mid | CN · 1440 | tour target | The step 5 card covers its target's title ("Rust Playground") and domain. | P2 | open |
| P2-104 | help (themes topic) | all | copy | "Customize" lists radius and spacing but not Row height, Icon size, Border width, Card width (features.ts:219). | P2 | open |
| P2-105 | search (`in:#`) | live | correctness (carry) | `in:#` name clash (review minor). Not reproduced by static shots; needs a live check. | P2 | open |
| P2-106 | search after Pinned stat | live | copy (carry) | Raw id in the search box after the Pinned figure. Not reproduced by static shots; needs a live click. | P2 | open |
| P2-107 | columns-sections | live · AA mode | contrast (carry) | Columns fade in AA mode; no fade visible in shots, not verified live. | P2 | open |
| P2-108 | view-table | all · ~700–760 | layout (carry, help media review) | The table's Domain column folds at 760; it should hold to about 700. | P2 | open |

## Regressions

| pass-1 row | now | pass-2 row |
|---|---|---|
| P1-008 10k number format | IG/CG monumental count still "10000"; CG header wraps | P2-008 |
| P1-020 code in sans | help bodies and setup fixed; form hint, tour step 5 and GIF captions still sans | P2-029 |
| P1-029 tiles | fixed CN/IG/TY; CG icon tiles cut the icon, stray hairline back | P2-002 |
| P1-042 group panel (R5) | scoping fixed; the hairline plot was never done | P2-004 |
| P1-127 Card width | inert in IG and CG | P2-036 |
| P1-135 docked panel (R21) | the panel no longer covers the main area, but hides the top bar's right end | P2-018 |
| P1-147 read-only reasons | not closed: still 4+ phrasings | P2-027 |

## Systemic

1. **Theme fidelity in the shared components.** The stats card, tile chrome and panel headings are one design for every theme: CN's hairline plot and red-only-for-tags, IG's orange-only-on-path (selection, chart, bars), the `LR-` catalog number and IG's monumental scale, and CG/TY sentence-case headings are all missing (P2-001…P2-015). Fix with theme slots/overrides, not per-component forks.
2. **Docked panels are a partial live preview.** The top bar doesn't size to its container and the panel closes on any app click, which breaks "change a control, check another view" (P2-018, P2-019, P2-036, P2-037).
3. **Copy drift.** Start/Get started, Back to Library/library, Short/Shortname, demo/sample, Add/New, Retry/Try again, source/library for read-only, Select/Choose (P2-016, -017, -021, -024…-027, -034). One glossary: the Q13 table below.
4. **Code tokens in sans and empty fields without placeholders** wherever a hint is plain text (P2-028, P2-029).
5. **Help media.** Full-window captures shown at 391–720px, no Pause in the lightbox, a full-help button that doesn't open a reader, and burned-in captions without code style (P2-029, P2-031, P2-032, P2-035, P2-088…P2-092).
6. **Desktop affordances on phones and toast placement at 390** (P2-020, P2-023, P2-048, P2-062).

## Pass-1 verification

- **Fixed on screen** (confirmed by the 4 critics): P1-001, 002, 003, 004, 005, 007 (residual counts → P2-009), 009, 010, 012 (CG; IG → P2-007), 014, 016, 017, 018, 019 (TY; CG → P2-014), 025, 030, 031, 032 (empty column → P2-050), 035 (per R4; "Start" clash → P2-017), 036, 039, 041, 043, 044, 047, 048, 049–051 (in shots), 053, 055, 057, 061–063, 065, 068, 070, 071, 073, 075, 081, 082, 084, 086, 088, 089, 091–093, 097, 098, 099, 100, 102, 103, 105, 107 (overlap → P2-021), 108, 113, 114, 115, 117, 118, 120–122, 124–126, 128–133, 138–146.
- **Regressed / partial:** P1-008, 020, 029, 042, 127, 135; P1-147 not closed (see Regressions).
- **Not re-tested live:** P1-049/050 drawer focus and Esc, P1-094 welcome tab order, P1-096 welcome Esc (R16).
- **Carry (pass2-carry.md):** 013 → P2-048 · 021 → P2-012 (P1 under Q10) · 034 → P2-041 · 037 → P2-042 · 038 → P2-043 · 040 → P2-045 · 116 → P2-087 · 136 → P2-097 · 137 → P2-098 · TY search with save-error chip → P2-010 · in:# clash → P2-105 · raw id after Pinned → P2-106 · Columns fade AA → P2-107 · lightbox Pause → P2-032 · GIF text ~7px → P2-031 · table Domain fold → P2-108 · "lr"/"Ir" in captions → P2-029 · local-file ERROR banner → P2-022. 098 sources focus: fixed.

## Q13 canonical terms

Picked from the most common current UI label. Each batch applies this table in the files it owns.

| concept | canonical | replaces |
|---|---|---|
| add a link | **Add link** (top-bar button shows "+ Link"; its name stays "Add link") | "New link" (palette), "Add link here" kept only as the row-menu variant |
| add a group | **Add group** ("+ Group" in the top bar) | "New group" (palette, sidebar empty state) |
| open a group's links | **Open all in tabs** (button with count: "Open all 15") | "Open group in tabs" (keyboard map, help heading "Open a group in tabs") |
| short code on a link | **Shortname** | "Short" (detail), "SHORT" (table), "Short name" |
| the try-it content | **demo** ("demo library", "Load demo links") | "sample collection", "Load sample" |
| bring in links | **Import bookmarks** | "Import browser bookmarks" |
| back navigation | **Back to library** | "Back to Library" |
| demo/setup CTA | **Get started** (all widths; overflow menu at 390 if needed) | "Start" (chip short label) |
| retry a failed action | **Try again** | "Retry" (unsaved toast, glyph picker) |
| read-only remedy | **library** + action **Save a copy…** — reason: "This library is read-only. Save a copy to edit it."; tooltip/menu: "Read-only library: Save a copy… to edit" | "This source is read-only", "add a source and save the library there", "import into one you can edit", "use Sources and save the library to another place" |
| instruction verb | **Choose** | "Select" (file.ts, writeProbe.ts) |

## Counts (after dedupe)

| severity | count |
|---|---|
| P0 | 0 |
| P1 | 40 |
| P2 | 68 |
| **total rows** | **108** |

Raw input was P0 0 · P1 52 · P2 69 across 4 slices (slice 0: 18/21, slice 1: 10/17, slice 2: 12/21, slice 3: 12/13 including split rows), plus carry items. Duplicates were merged, keeping the highest severity. P2 parts of the same root cause are folded into their P1 row (marked "P2 part").

## Pass 2 close (2026-12-07)

- Batches A–E, the tail batch and two user requests merged (f45b129 → 7f837c1): tour step 1 shows How Linkr works; bookmarklet-first prompts (full, dismissable per device) with a plain "Linkr" bookmark that carries the favicon; the bookmarklet-opened form is unmistakable ("Save this page", site icon + domain, inward pulse, tab title).
- Help media regenerated against the pass-2 UI: 53 files, 5.95 MiB (17 GIFs at 720px cropped to their region, 19 PNGs, 17 posters).
- Gate on 7f837c1: `npm run check` 2514 passed (run twice green after flaky-test hardening) · `npm run e2e` 100 · build ok · `check:offline:dist` no external hosts · reflow 696/696 · check-tokens, check-table-rows, check-topbar ok.
- Real bugs found and fixed in review: a locked library's placeholder could be saved over another source (P2-040 follow-up, regression test); card span broke tile windowing; docked Appearance swallowed top-bar presses; Esc dead after a click on the tour card text (the reported "first click ignored").
- Won't fix: P2-089 (browsers can't freeze a GIF frame; Pause shows the poster).
- Deferred: P2-098 (phone live preview needs a half-height sheet design).
- → pass 3: P2-041, 042, 043, 044, 045, 053, 057, 058, 059, 066, 067, 068, 071, 074, 082, 094, 099, 103, 105, 106, 107; rest of P2-056, 076, 077; link sheet over the top bar at 1100–1279px; help media polish (conflict poster mostly empty, import/add-link closing frames, nine full-app PNGs at ~10px text; media budget headroom ~50 KB).
