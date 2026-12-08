import { useLibrary } from '../store/library'
import { formatCombo, isMac, resolveShortcuts, type Action } from './keymap'

/** An action's current shortcut for tooltips, e.g. "Ctrl+Z" or "⌘Z"; follows rebinding. */
export function useShortcutHint(a: Action): string {
  const overrides = useLibrary((s) => s.collection.settings.shortcuts)
  const mac = isMac()
  return resolveShortcuts(overrides ?? {})[a].trim().split(/\s+/).map((c) => formatCombo(c, mac)).join(' / ')
}
