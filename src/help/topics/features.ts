import type { HelpTopic } from '../types'

export const FEATURES: HelpTopic[] = [
  {
    id: 'search-operators',
    title: 'Search operators',
    keywords: ['search', 'filter', 'find', 'query', 'operators', 'date', 'chips'],
    related: ['smart-collections', 'trash-and-archive', 'keyboard-shortcuts'],
    summary: 'Press `/` to search; narrow the results with operators such as `tag:`, `in:`, `is:` and `added:`.',
    body: `Press \`/\` to search. Plain words match titles, descriptions, notes, shortnames, tags and URLs, and small typos are forgiven. Add operators to narrow the results. Every operator becomes a chip you can remove.

## Search, then jump

1. Press \`/\` to search.
2. Type an operator, such as \`tag:dev/rust\`, and a space: it becomes a chip.
3. Add words, such as book, to narrow the results.
4. Press Esc, then Ctrl+K (⌘K on Mac) for the command palette.
5. Type part of a name, such as rust, and press Enter.

![Typing tag:dev/rust turns into a chip and book narrows the cards; then the command palette finds rust and Enter opens the Dev / Rust group](help/search.gif "Search, then jump with the command palette")

## Operators

- \`tag:dev\` links with that tag or any tag below it, such as \`dev/rust\`.
- \`type:docs\` links of one type.
- \`domain:github.com\` links on that site and its subdomains. \`www.\` is ignored.
- \`in:Dev\` links inside a group (by name or id), including its subgroups.
- \`in:#<id>\` links in exactly the group with that id, not its subgroups.
- \`is:pinned\` pinned links only. \`is:archived\` archived links only; they are hidden from every other search.
- \`added:30d\` links added in the last 30 days.
- \`updated:<1y\` links last updated more than a year ago.

## Dates

\`added:\` and \`updated:\` take a date (\`2026-12-01\`) or a relative age: a number followed by \`d\` (days), \`w\` (weeks), \`m\` (30 days) or \`y\` (365 days).

- \`added:2026-12-01\` added on that day (UTC).
- \`added:>2026-12-01\` after that day. \`added:<2026-12-01\` before it.
- \`added:7d\` or \`added:>7d\` within the last 7 days. \`added:<7d\` longer ago than that.

## Combine

Operators combine with each other and with words: \`tag:work type:tool deploy\`. Quote values with spaces: \`in:"Side projects"\`.

When the search box holds only filters and ends in a space, Backspace removes the last chip whole.`,
  },
  {
    id: 'smart-collections',
    title: 'Smart collections',
    keywords: ['smart', 'collection', 'saved search', 'saved query', 'filter'],
    related: ['search-operators', 'yaml-schema'],
    body: `A smart collection is a saved search. It appears in the sidebar and always shows the links that match right now, wherever they live.

- Type a search with any [operators](#/help/search-operators), then save it as a smart collection.
- Archived links stay out unless the query has \`is:archived\`.

![A smart collection, Smart demo, listing the links that match its saved search tag:dev/rust type:docs, shown as filter chips](help/smart-collection.png "A smart collection")

Smart collections are stored in your file under \`settings.smart\`:

\`\`\`
settings:
  smart:
    - { id: s1, name: Work tools, query: "tag:work type:tool" }
\`\`\``,
  },
  {
    id: 'go-links',
    title: 'Go-links',
    keywords: ['go', 'shortname', 'address bar', 'search engine', 'keyword', 'lr'],
    related: ['groups-and-links', 'offline', 'bookmarklet'],
    body: `Go-links let you type a shortname in the browser address bar, such as \`lr gh\`, and land on the link.

## Set up

1. Open the Library menu and choose Capture and go-links…
2. Under Go-links, choose Copy URL.
3. In browser settings, add a site search: this URL, keyword \`lr\`.
4. Choose Back to library, then right-click a link and choose Edit.
5. In Shortname, type a unique name, such as \`lin\`, and choose Save.
6. Now type \`lr lin\` in the address bar to open it.

![The Capture and go-links page: Copy URL, then the browser steps for Chrome, Edge, Brave and Firefox; back in the library, the Linear link's editor gets the shortname lin](help/go-links.gif "Set up go-links and a shortname")

For step 3, the page lists where the setting is in each browser. In Chrome, Edge and Brave: Settings, Search engine, Manage search engines, Site search, Add; name Linkr, shortcut \`lr\`, and the URL. The search URL is your Linkr address followed by \`/?go=%s\`, so yours differs from the one in the animation.

## Use

- \`lr gh\` opens the link with shortname \`gh\` straight away.
- Anything else opens the command palette with your text already typed in.

Go-links read the copy of your file cached on this device, so they are fast and work offline. Safari does not support custom search engines.`,
  },
  {
    id: 'bookmarklet',
    title: 'Bookmarklet',
    keywords: ['bookmarklet', 'capture', 'save page', 'add', 'clip'],
    related: ['groups-and-links', 'go-links'],
    body: `The bookmarklet saves the page you are on with one click.

1. Open Capture and go-links (Library menu) in Linkr and drag both buttons to your bookmarks bar: Save to Linkr (marked with ▣) and Linkr. Linkr opens your library and shows the Linkr icon; browsers never show an icon for Save to Linkr itself. Use Copy link or Copy code if you cannot drag.
2. On any page, click it. Linkr opens with the title, description, preview image and icon filled in.
3. Pick a group, adjust anything you like, and save.

![The Capture and go-links page: the Save to Linkr and Linkr buttons to drag to the bookmarks bar, with Copy code for mobile](help/bookmarklet.png "Capture and go-links, under Library")

Linkr opens a Save this page form with the site's icon and domain, and puts the cursor on the first field that needs you. Linkr also offers the bookmarklet in Welcome, the Add dialog and empty views. Hide that tip with its x button; bring it back with Show bookmarklet tips again on the setup page, or the Bookmarklet tips switch in Settings → This device. When you type or paste a link yourself, Linkr tries to read the page's title and description from its own site; many sites block that, and the bookmarklet always works.

Preview images often live on another site (a CDN), and Linkr shows them by default. To load only images from a link's own site, for privacy or on a closed network, turn off Show preview images from other sites in Settings → This device.

The bookmarklet copies the page's icon into the link as a small image, so Linkr never has to fetch it. If the browser does not allow that (for example, the icon is on another site), Linkr stores the icon's address instead.

Linkr only receives what the bookmarklet reads from the page you chose. Unsafe URLs, such as \`javascript:\` links, are refused.`,
  },
  {
    id: 'import-export',
    title: 'Import and export',
    keywords: ['import', 'export', 'backup', 'browser', 'netscape', 'html', 'json', 'chrome', 'firefox', 'duplicates'],
    related: ['getting-started', 'yaml-schema', 'storage-device'],
    summary: 'Bring in browser bookmarks or a Linkr file, and export your library as YAML, JSON or bookmarks HTML.',
    body: `## Import

Linkr imports:

- A bookmarks HTML file exported from any browser (Chrome, Edge, Firefox, Safari). Icons stored in the file are not imported; each link shows its site's own favicon.
- A Linkr \`.yaml\` or \`.json\` file.

You choose the group to import into. Before anything changes, Linkr looks for duplicates. URLs are compared after removing tracking parameters (\`utm_*\`, \`fbclid\`, \`gclid\`), a trailing slash, \`www.\` and letter case in the host. For each duplicate, choose skip, merge or keep both. The whole import can be undone in one step.

### Import bookmarks

The ▾ beside the + button opens a menu that lists Add link…, Add group…, Import bookmarks… and Save to Linkr bookmarklet….

![The Add menu open in the top bar: Add link…, Add group…, Import bookmarks… and Save to Linkr bookmarklet…](help/add-menu.png "The Add ▾ menu")

1. Open the ▾ beside the + button (or ⋯ on phones) and choose Import bookmarks…
2. Choose file… and pick the bookmarks HTML file your browser exported.
3. Check where the links go and what happens to links you already have.
4. Choose Import. One undo removes the whole import.

![The Add ▾ menu's Import bookmarks…; after choosing a bookmarks file the dialog previews 4 links in 2 folders going into a new group, and Import adds them](help/import-bookmarks.gif "Import bookmarks")

![The import dialog after choosing a file: Put into a new group, Skip, Merge or Keep both for links you already have, and a preview with the duplicates skipped](help/import-dedup.png "Duplicates found during an import")

## Export

Open the Library menu and choose Export…

![The Export dialog: Linkr YAML, browser bookmarks (HTML) or JSON, and Download](help/export.png "Library, then Export…")

- Bookmarks HTML: the whole collection or one group. Import this file into any browser.
- YAML or JSON: a full copy of your file, good for backups.

Web pages cannot write browser bookmarks directly, so export and import is how links move into a browser.`,
  },
  {
    id: 'trash-and-archive',
    title: 'Trash and archive',
    keywords: ['trash', 'delete', 'restore', 'archive', 'hide', 'undo', 'recover'],
    related: ['search-operators', 'groups-and-links'],
    body: `## Trash

Deleting a link or group moves it to Trash. Items stay there for 30 days, then are removed for good.

1. Right-click a link and choose Delete. It moves to Trash.
2. To take it back right away, choose Undo or press Ctrl+Z.
3. Later: delete a link, such as Linear, then choose Trash.
4. Choose Restore. The link goes back to its group.

![Delete in the Rust Playground link's menu, then Undo in the message brings it back; Linear is deleted, the Trash list shows its row (From, Deleted, Removed) with Restore and Delete forever, and Restore empties Trash and puts Linear back in Daily beside Rust Playground](help/trash-restore.gif "Undo a delete, or restore from Trash")

- On a Mac, press ⌘Z to undo.
- Trashed items never show up in searches, views or tabs.

## Archive

Archive a link you want to keep but not see. Archived links are hidden from views, the palette, smart collections and open-in-tabs. Search with \`is:archived\` to find them.

1. Select the link and press \`e\`, or right-click it and choose Edit.
2. Tick Archived and choose Save.
3. To see archived links again, choose Show archived at the bottom of the list.

![A group's list with one archived link hidden: the footer counts it and offers Show archived](help/archived.png "Archived links, hidden")`,
  },
  {
    id: 'auto-group',
    title: 'Auto-group',
    keywords: ['auto', 'group', 'organize', 'domain', 'type', 'sort', 'tidy', 'cleanup'],
    related: ['groups-and-links', 'views'],
    body: `Auto-group tidies a messy group by creating subgroups and moving links into them.

1. Choose the scope: everything, this group, or this group and its subgroups.
2. Choose how to split: by domain or by type.
3. Linkr creates one subgroup per domain or type that has at least 2 links, and moves those links in. Links that don't fit stay where they are.

![The Auto-group dialog: scope, split by domain or type, and a preview of the subgroups it will create](help/auto-group.png "Auto-group")

The whole change is a single undo step, so Ctrl+Z (⌘Z on Mac) puts everything back.`,
  },
  {
    id: 'themes',
    title: 'Themes',
    keywords: ['theme', 'appearance', 'dark', 'light', 'colors', 'fonts', 'background', 'preset', 'customize'],
    related: ['custom-css', 'views', 'yaml-schema'],
    body: `Linkr has four built-in themes, each with a light and a dark mode:

- Catalog Number (default): catalog numbers lead each row, tags as colored strips.
- Index Grid: faint dot grid, large link counts, orange only on the active path.
- Construction Grid: visible line grid, cobalt header, links as tiles.
- Terminal Yellow: airport-sign style, shortnames shown as gate codes.

Mode can be light, dark or system (follows your device).

## Change the theme

1. Choose Appearance in the top bar.
2. Choose a theme, such as Index Grid.
3. Choose a mode: Light, Dark or System.
4. Close the panel. The theme is saved with your library.

![The Appearance panel: choosing Index Grid restyles the library, Dark switches it to dark colors, and Close closes the panel](help/themes.gif "Change the theme and mode")

On smaller screens, Appearance… is in the More (⋯) menu.

## Customize

Every part of a theme can be changed: background (color, gradient, image, blur, dim, tint), surfaces, colors, fonts, corner radius, spacing, row height, icon size, border width, card width, sidebar position, card style and which card fields show. Each group can have its own background, accent, view and layout.

1. Choose Appearance in the top bar.
2. Open a section, such as Colors, and change a value. The library updates as you go. Choose a color's swatch to open the color picker: drag in the square, set the hue, type a hex value or choose a suggested color.
3. For one group, right-click it in the sidebar, choose Edit, and open Group appearance.

![The Appearance panel's Colors section: background, surface, text and accent colors, each with a swatch and a value](help/theme-colors.png "Appearance, Colors")

Theme settings are saved in your file under \`settings.theme\`, so they follow you. You can also set a different theme on one device only.

## Presets

Save a look as a preset and share it as a small YAML file. Importing someone else's preset never brings in custom CSS unless you allow it.`,
  },
  {
    id: 'custom-css',
    title: 'Custom CSS',
    keywords: ['css', 'style', 'custom', 'stylesheet', 'override'],
    related: ['themes', 'storage-url', 'privacy-security'],
    body: `Custom CSS is applied after the theme, so it can change anything. It is stored in \`settings.theme.customCss\`.

\`\`\`
settings:
  theme:
    customCss: |
      :root { --radius: 6px; }
\`\`\`

## When it is off

![The Custom CSS section of the Appearance panel, with the CSS editor](help/custom-css.png "Appearance, Custom CSS")

CSS from a file you don't control could hide or disguise parts of the page. So custom CSS is off for files opened from a URL source, and for imported presets, until you allow it. Allow it only for files you trust.`,
  },
  {
    id: 'yaml-editor',
    title: 'YAML editor',
    keywords: ['yaml', 'editor', 'code', 'raw', 'text', 'edit file', 'comments'],
    related: ['yaml-schema', 'groups-and-links'],
    body: `The YAML editor shows your whole file next to the visual editor. Edits in either one appear in the other straight away. Turn it on with YAML in the top bar. On smaller screens, choose YAML editor in the More (⋯) menu.

![The YAML editor: the file's version, settings, groups and links as editable text, with Format and Close](help/yaml-editor.png "The YAML editor")

- Invalid YAML is never applied. The error shows next to the line, and the app keeps the last valid version until you fix it.
- Problems such as a duplicate shortname or an unsafe URL are listed with their place in the file.
- Keys Linkr doesn't know are kept on every save.
- Comments are kept on a best-effort basis: edits in the visual editor may drop them.

See [YAML schema](#/help/yaml-schema) for every key.`,
  },
]
