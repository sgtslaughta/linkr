import { useEffect } from 'react'
import { useRoute } from '../../app/route'
import { HELP_TOPICS } from '../../help/topics'
import { useUi } from '../../store/ui'

/** `#/help/<topic>` (a shared link, a link inside the panel) opens the panel on that topic over the current view;
 * `#/help/<topic>?page` is the full help page instead. */
export function useHelpRoute(): void {
  const route = useRoute()
  const topic = route.kind === 'help' && !route.page && HELP_TOPICS.some((t) => t.id === route.topic) ? route.topic : null
  useEffect(() => {
    if (topic) useUi.getState().openHelp(topic)
  }, [topic])
}
