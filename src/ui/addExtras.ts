import { navigate } from '../app/route'
import type { MenuItem } from './kit/Menu'

/** The Add ▾ menu's import and bookmarklet items; they move into More when the ▾ folds (topFold.ts). */
export const addExtras = (onImport: () => void, importWhy: string | null): MenuItem[] => [
  {
    label: 'Import bookmarks…',
    title: importWhy ?? 'Bring in a browser bookmarks HTML file, or a Linkr YAML or JSON file',
    onSelect: onImport,
    disabled: !!importWhy,
  },
  {
    label: 'Save to Linkr bookmarklet…',
    title: 'Install the Save to Linkr button in your bookmarks bar to save any page in one click',
    onSelect: () => navigate('#/setup'),
  },
]
