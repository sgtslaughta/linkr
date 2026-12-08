/** Another element a step can point at, with copy that fits it; `sel` is a CSS selector. */
export interface TourAlt {
  sel: string
  body: string
  title?: string
}

export interface TourStep {
  id: string
  /** `data-tour` value of the element to highlight; null centers the card (unless an alt is on screen). */
  target: string | null
  title: string
  /** `{search}` becomes the user's current search shortcut, `{count}` the number of steps. */
  body: string
  /** Tried in order when the target isn't laid out (a phone's overflow menu, the demo, a list with no shortnames). */
  alts?: TourAlt[]
  /** The body on a touch screen, where there is no keyboard shortcut to press. */
  touch?: string
  /** The body when `sel` is not laid out although the target is (a tool folded into ⋯ on a phone). */
  folded?: { sel: string; body: string }
  /** Shows the animated "How Linkr works" figure above the body and widens the card. */
  intro?: boolean
}

/** The phone top bar's overflow (⋯) and the Library menu: where folded tools live. */
const MORE = '.top button[aria-label="More"]'
const ADD_MORE = '.top button[aria-label="More ways to add"]'
const LIBRARY = '.top button[aria-label="Library"]'

export const TOUR_STEPS: TourStep[] = [
  { id: 'welcome', intro: true, target: null, title: 'Welcome to Linkr', body: 'Your links live in one YAML file that you own. These {count} quick steps show the essentials.' },
  { id: 'nav', target: 'nav', title: 'Groups', body: 'Nest groups as deep as you like. Drag links onto a group, or use Move to… from the keyboard.' },
  { id: 'search', target: 'search', title: 'Find anything', body: 'Press {search} to search links, groups and commands. Operators like `tag:`, `type:` and `domain:` narrow results.', touch: 'Tap Search to find links, groups and commands. Operators like `tag:`, `type:` and `domain:` narrow results.' },
  { id: 'add', target: 'add', title: 'Add links', body: 'Add a link here, or save any page faster: drag ▣ Save to Linkr to your bookmarks bar from Library ▸ Capture and go-links. It fills in the title and description. Bring in your browser’s bookmarks, or get the Save to Linkr bookmarklet, from the ▾ beside the + button.', touch: 'Add a link here, or save any page faster: copy the Save to Linkr code from Library ▸ Capture and go-links and paste it as a bookmark’s address. Bring in your browser’s bookmarks, or get the Save to Linkr bookmarklet, from the ▾ beside the + button.', folded: { sel: ADD_MORE, body: 'Add a link here. Import bookmarks and the Save to Linkr bookmarklet are in the ⋯ menu.' } },
  {
    id: 'detail',
    target: null,
    title: 'Shortnames',
    body: 'Give a link a shortname, then type `lr <shortname>` in the address bar to open it. Set up go-links once from Library ▸ Capture and go-links.',
    alts: [
      { sel: 'main .short', body: 'This is a shortname. Type `lr <shortname>` in the address bar to open its link. Set up go-links once from Library ▸ Capture and go-links.' },
      { sel: '[data-tour="add"]', body: 'Give a link a shortname when you add or edit it, then type `lr <shortname>` in the address bar to open it. Set up go-links once from Library ▸ Capture and go-links.' },
    ],
  },
  // the view is library-wide (settings.view), not per group
  { id: 'views', target: 'views', title: 'Views', body: 'Cards, Table, Columns and Start. Switch views any time.' },
  {
    id: 'yaml',
    target: 'yaml',
    title: 'Edit as YAML',
    body: 'The visual editor and the YAML stay in sync. Invalid YAML is never applied.',
    alts: [{ sel: MORE, body: 'Open the YAML editor from the ⋯ menu. It stays in sync with the visual editor, and invalid YAML is never applied.' }],
  },
  {
    id: 'status',
    target: 'status',
    title: 'Saving and sync',
    body: 'Changes save automatically. Connect GitHub or GitLab in Sources to use the same library on every device.',
    alts: [
      { sel: '.top button.sync[data-demo]', body: 'This is a demo, so nothing is saved. Choose Get started to pick where your library lives; from then on changes save automatically.' },
      { sel: '.top button[aria-label="Sources"]', body: 'Changes save automatically. Open Sources to connect GitHub or GitLab and use the same library on every device.' },
      { sel: MORE, body: 'Changes save automatically. Open Sources from the ⋯ menu to connect GitHub or GitLab and use the same library on every device.' },
    ],
  },
  {
    id: 'appearance',
    target: 'appearance',
    title: 'Make it yours',
    body: 'Four built-in themes in light and dark. Every color, font and layout value can be changed.',
    alts: [{ sel: MORE, body: 'Four built-in themes in light and dark. Open Appearance from the ⋯ menu to change any color, font or layout value.' }],
  },
  {
    id: 'help',
    target: 'help',
    title: 'Help is one key away',
    body: 'Choose ? or press the ? key any time. You can replay this tour from Help.',
    alts: [{ sel: LIBRARY, title: 'Help is always here', body: 'Open Help from the Library menu any time. You can replay this tour from there.' }],
  },
]

/** Laid out (display: none and missing elements have no boxes). */
const laid = (el: Element | null): el is HTMLElement => !!el && el.getClientRects().length > 0

/**
 * What a step points at and the copy for it: the target if it is laid out, else the first laid-out alt (with its
 * copy), else the target even when hidden (the phone drawer opens for the nav step), else nothing (centered).
 */
export function resolveStep(s: TourStep, root: ParentNode = document, touch = !!window.matchMedia?.('(pointer: coarse)').matches): { el: HTMLElement | null; title: string; body: string } {
  const main = s.target ? root.querySelector<HTMLElement>(`[data-tour="${s.target}"]`) : null
  const body = (touch && s.touch) || s.body
  if (laid(main)) return { el: main, title: s.title, body: s.folded && !laid(root.querySelector(s.folded.sel)) ? s.folded.body : body }
  for (const a of s.alts ?? []) {
    const el = root.querySelector(a.sel)
    if (laid(el)) return { el, title: a.title ?? s.title, body: a.body }
  }
  return { el: main, title: s.title, body }
}
