import { ACTIONS, ACTION_LABELS, DEFAULT_SHORTCUTS, formatCombo } from '../../keys/keymap'
import type { HelpTopic } from '../types'

const keys = (combo: string, mac: boolean) =>
  combo.trim().split(/\s+/).map((c) => `\`${formatCombo(c, mac)}\``).join(' or ')

function shortcutList(): string {
  return ACTIONS.map((a) => {
    const pc = keys(DEFAULT_SHORTCUTS[a], false)
    const mac = keys(DEFAULT_SHORTCUTS[a], true)
    return `- ${ACTION_LABELS[a]}: ${pc}${mac === pc ? '' : ` (Mac: ${mac})`}`
  }).join('\n')
}

export const BASICS: HelpTopic[] = [
  {
    id: 'getting-started',
    title: 'Getting started',
    keywords: ['welcome', 'first run', 'start', 'setup', 'new', 'begin'],
    related: ['tour', 'storage-overview', 'import-export', 'groups-and-links'],
    body: `Linkr keeps all your links in one plain YAML file that you own. The file lives in a place you choose (a source), and you can open it from any device.

## Choose where your links live

The welcome screen asks where your library should live:

- Local: this browser, or a \`linkr.yaml\` on this computer or a shared drive. See [Device storage](#/help/storage-device) and [Local file](#/help/storage-file).
- Remote: a GitHub Gist or repo, GitLab, S3, or a web address, so you can open it from any device. See [GitHub](#/help/storage-github) and [URL](#/help/storage-url).

Either one opens setup with the matching storage types; Show all storage types lists every one. Import bookmarks starts a library in this browser and brings in the bookmarks HTML file your browser exports. See [Import and export](#/help/import-export).

Until you choose, a demo library shows what Linkr looks like. It is demo data, not yours.

## Start your own library

1. Choose Get started in the top bar.
2. Choose Local.
3. Keep Browser storage and choose Continue.
4. Choose Continue to name the source, then again after the checks.
5. Choose Save library here. Your new, empty library opens.

![The demo library; Get started opens the welcome screen, Local then Browser storage, the setup checks pass, and Save library here opens an empty library](help/getting-started.gif "Start your own library")

On smaller screens the button reads Start.

## Settings

Choose the gear in the top bar, or press \`Ctrl+,\` (Mac: \`⌘,\`), to open Settings. A side nav lists its sections: General, Appearance, Storage, Shortcuts, Tags, Types, This device and Import & export. To open one directly, use \`#/settings/<section>\` in the address, for example \`#/settings/storage\`. In Tags and Types, the swatch beside a color opens the same color picker as Appearance.

![The Settings dialog open on Storage: a side nav with General, Appearance, Storage, Shortcuts, Tags, Types, This device and Import & export, and, beside it, the Storage section: where the library is saved, with Add a source](help/settings.png "Settings, Storage section")

## Next steps

- Create groups and add links. See [Groups and links](#/help/groups-and-links).
- Import your browser bookmarks from the ▾ beside the + button (or ⋯ on phones). See [Import and export](#/help/import-export). The Save to Linkr bookmarklet is there too.
- Press \`?\` at any time to open help.
- Find any link from the keyboard. See [Search operators](#/help/search-operators).`,
  },
  {
    id: 'tour',
    title: 'Take the tour',
    keywords: ['tour', 'onboarding', 'walkthrough', 'intro', 'replay'],
    related: ['getting-started', 'keyboard-shortcuts'],
    body: `The tour points out the main parts of the screen one step at a time: the group sidebar, the link list, search, the detail panel and help.

- Move with Next and Back.
- Press \`Esc\` to leave the tour at any step.
- On a small screen, steps for hidden panels show in the middle of the screen.

![The first tour card, Welcome to Linkr, step 1 of 10, with Skip tour and Next](help/tour.png "The tour's first step")

The tour runs once on first visit. Use Take the tour in the help panel to see it again.

## Find a help topic

The help panel has a side nav of topics. Type in Search help to narrow the list, then pick a topic.

![The help panel with the topics side nav on the left and Search help holding the word import, narrowing the list to matching topics](help/help-nav.png "Help, topics and search")`,
  },
  {
    id: 'keyboard-shortcuts',
    title: 'Keyboard shortcuts',
    keywords: ['keyboard', 'keys', 'hotkeys', 'shortcuts', 'rebind', 'keymap'],
    related: ['search-operators', 'yaml-schema'],
    body: `Every action in Linkr works from the keyboard. Shortcuts are ignored while you type in a text field or the YAML editor.

## Default shortcuts

${shortcutList()}

\`Esc\` closes the topmost dialog, menu or panel and returns focus to where you were.

## Get around with the keyboard

1. Press \`j\` to select the next link and \`k\` for the previous one.
2. Press \`e\` to edit the selected link. Esc closes without changes.
3. Press \`?\` to open help. Esc closes it.
4. Press \`/\` to search, and type. Esc clears the search.

![Pressing j and k moves the selection between link cards, e opens the link editor, ? opens help, and / types a search](help/keyboard.gif "Get around with the keyboard")

## Change a shortcut

Choose Change shortcuts… below (or Keyboard shortcuts in the command palette, or Settings → Shortcuts), choose Change next to an action, then press the new keys. \`Esc\` cancels. A combo another action already uses is refused; a combo your browser may take first (such as Ctrl+T) is saved with a warning. Reset puts one action back to its default; Reset all puts them all back.

![The Keyboard shortcuts dialog: each action with its keys and a Change button](help/keyboard-map.png "Keyboard shortcuts")

Shortcuts are stored in \`settings.shortcuts\` in your file, so they follow you to every device. Use the action name as the key. \`mod\` means ⌘ on Mac and Ctrl elsewhere. Separate alternatives with a space.

\`\`\`
settings:
  shortcuts:
    palette: "mod+k"
    openGroup: "o shift+o"
\`\`\``,
  },
  {
    id: 'groups-and-links',
    title: 'Groups and links',
    keywords: ['group', 'link', 'add', 'edit', 'move', 'drag', 'drop', 'tags', 'shortname', 'nest', 'tabs', 'paste'],
    related: ['views', 'trash-and-archive', 'auto-group', 'go-links'],
    body: `A group holds links and other groups, nested as deep as you like. Each link has a URL and a title, and can also have a shortname, description, markdown notes, tags, a type, an icon, a color, and pinned or archived flags.

## Open and select

- Click a link's title, or its Open button, to open it in a new tab. Middle-click or Ctrl-click (⌘-click on Mac) the title to open it in the background. Double-click a row, or press Enter on the selected one, to open it too.
- Click anywhere else on a row or card to select it without opening it, or move to it with \`j\`/\`k\` or the arrow keys. The detail panel shows the selected link. On narrower screens (under 1100px) there is no panel: tap a row, press \`i\` or choose Details from its menu to open the details as a sheet.
- Right-click a link (or press the Menu key or Shift+F10 on the selected one) for Open in new window, Copy URL, Edit, Move to, Pin and Delete. On touch screens, long-press it.
- The sidebar rows have menus too: right-click a group, tag, smart collection or Trash (or press the Menu key or Shift+F10 on it; long-press on touch) for Open all in tabs, Add link here, New subgroup, Edit, Move, Expand or Collapse, and the like.

## Add and edit

1. Choose a group in the sidebar, such as Dev.
2. Choose Add link under the group's name.
3. Paste or type the URL.
4. Give it a title.
5. Choose Save. The link is added to the group.

![Choosing the Dev group, then Add link; the URL and title are typed in and Save adds a Team handbook card to the group](help/add-link.gif "Add a link")

- Or choose + Link or + Group in the top bar.
- Select a link and press \`e\` to edit it.
- Changes save automatically unless you turned autosave off.
- Undo with Ctrl+Z (⌘Z on Mac), redo with Ctrl+Shift+Z (⌘⇧Z on Mac).

## Move things

1. Choose + Group in the top bar.
2. Type a name, such as Projects, and choose Save.
3. Open the link's group, such as Daily, and choose its Move to… button.
4. Pick the new group and choose Move.
5. Open the group: the link is there.

![+ Group creates a Projects group; the Linear card's Move to… button opens a group list, Projects and Move move it, and the Projects group shows the link](help/organize.gif "Make a group and move a link into it")

### Drag and drop

1. Point at a link to show its drag handle.
2. Drag the handle onto a group in the sidebar, such as Work.
3. Open the group: the link is there. Undo moves it back.

![Pointing at the Linear card shows its drag handle; dragging it onto Work in the sidebar moves it, and the Work group lists it](help/drag.gif "Drag a link to another group")

- Drag links and groups up or down to reorder them.
- Without a mouse, or on a phone, use Move to… from the item's menu. On touch screens, long-press a group or a link for its menu, then choose Move group… or Move to…
- Drop a URL or a bookmarks HTML, YAML or JSON file from outside onto a group, or onto the link list, to add it there.
- Without a mouse, copy a URL and press Ctrl+V (⌘V on Mac) outside a text field: it goes into the group you are viewing.

## Tags, types and shortnames

- Tags are hierarchical: \`dev/rust\` is found by \`tag:dev\` and \`tag:dev/rust\`.
- Types (article, video, repo, docs, tool, forum, social, shop, music, plus your own) are detected from the domain. Set one yourself to override.
- A shortname such as \`rs\` must be unique. It powers [go-links](#/help/go-links).

## Open all in tabs

1. Choose a group in the sidebar, such as Dev.
2. Choose Open all, or press \`o\`.
3. Linkr asks first when there are more than 3 links.
4. Choose Open 15 tabs. Each link opens in a new tab.

![Choosing the Dev group and Open all 15; a dialog asks to open 15 links in new tabs, and Open 15 tabs opens them](help/open-tabs.gif "Open all in tabs")

Open all (or \`o\`) opens every link in the group and its subgroups, in display order. To change when Linkr asks, set \`settings.openTabsConfirmAbove\`, or tick "Don't ask again" on this device (turn it back on in Settings → General). If only one tab opens, your browser blocked pop-ups: Linkr shows how many and how to allow them. See [Troubleshooting](#/help/troubleshooting).`,
  },
  {
    id: 'views',
    title: 'Views and sorting',
    keywords: ['view', 'cards', 'table', 'density', 'sort', 'layout', 'domain', 'tag', 'type', 'flat'],
    related: ['groups-and-links', 'themes', 'search-operators'],
    body: `A view decides how links are laid out. The data is the same in every view.

## Views

- Cards: sidebar tree with a card grid. This is the default.
- Table: a dense table with a detail panel for the selected link.
- Columns: every group as a column of links, a launchpad. Click a name to open it, the row to select it. Subgroups fold inside their column: click a subgroup (or press ← / →) to show or hide its links. Big and deeply nested subgroups start folded, and this device remembers what you fold.
- Start: walk the group tree column by column, from the library down to a group's links.

![The Table view: links as rows with just shortname and title columns](help/views-table.png "The Table view")

When the window is narrow or the side panel is open, the Table view hides some columns (dates, type, domain, then tags) so the title stays readable.

The view you choose applies to every group and is remembered in \`settings.view\`, as are density and the table's columns. A read-only library (the demo, a URL source) remembers them on this device instead.

## Arrange by

Show links as a tree, by domain, by tag, by type, or as one flat list. Density can be compact, comfortable or spacious: it sets card size and detail, and table row height. Cards show a link's preview image at every density: a band down the left of compact cards, a banner across the top of comfortable and spacious ones. Turn it off with Preview image in the theme panel's Layout section.

## Sort

Each group sorts by manual (your drag order), title, added, updated (newest first) or domain. Choose it in the Sort menu above the list: it applies in every view and is one undo step. j/k, Home/End and range select follow the sorted order. Dragging to reorder works only in Manual; the list says so when it is off. In the table, a column sort wins while it is on. A read-only library can't change a group's sort.`,
  },
]
