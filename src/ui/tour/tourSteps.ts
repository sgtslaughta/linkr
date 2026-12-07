export interface TourStep {
  id: string
  /** `data-tour` value of the element to highlight; null centers the card. */
  target: string | null
  title: string
  /** `{search}` becomes the user's current search shortcut. */
  body: string
}

export const TOUR_STEPS: TourStep[] = [
  { id: 'welcome', target: null, title: 'Welcome to Linkr', body: 'Your bookmarks live in one YAML file that you own. This short tour shows the essentials.' },
  { id: 'nav', target: 'nav', title: 'Groups', body: 'Nest groups as deep as you like. Drag links onto a group, or use Move to… from the keyboard.' },
  { id: 'search', target: 'search', title: 'Find anything', body: 'Press {search} to search links, groups and commands. Operators like tag:, type: and domain: narrow results.' },
  { id: 'add', target: 'add', title: 'Add links', body: 'Add a link here, or capture any page with the bookmarklet.' },
  { id: 'detail', target: 'detail', title: 'Shortnames', body: 'Give a link a shortname and open it from the address bar with lr <shortname>.' },
  // the view is library-wide (settings.view), not per group
  { id: 'views', target: 'views', title: 'Views', body: 'Cards, Table, Columns and Start. Switch views any time.' },
  { id: 'yaml', target: 'yaml', title: 'Edit as YAML', body: 'The visual editor and the YAML stay in sync. Invalid YAML is never applied.' },
  { id: 'status', target: 'status', title: 'Saving and sync', body: 'Changes save automatically. Connect GitHub or GitLab in Sources to use the same library on every device.' },
  { id: 'appearance', target: 'appearance', title: 'Make it yours', body: 'Four built-in themes in light and dark. Every colour, font and layout value can be changed.' },
  { id: 'help', target: 'help', title: 'Help is one key away', body: 'Press ? any time. You can replay this tour from Help.' },
]
