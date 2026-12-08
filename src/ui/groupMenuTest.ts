import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

/** Group actions live in the nav context menu (the empty detail pane has none): right-click a group, pick an item. */
export async function groupMenu(user: UserEvent, group: string, item: string | RegExp) {
  const nav = screen.getByRole('navigation', { name: 'Library' })
  await user.pointer({ keys: '[MouseRight]', target: within(nav).getByRole('treeitem', { name: new RegExp(`^${group}\\b`) }) })
  await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: item }))
}
