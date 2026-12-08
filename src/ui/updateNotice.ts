import { toast } from './kit/toastStore'

export const UPDATE_READY = "A new version of Linkr is ready. Reloading keeps your library; you're asked first if an edit isn't saved yet."

/** A new version is waiting: say so calmly (info, not a warning), with Reload, until dismissed. */
export const showUpdate = (reload: () => void) => toast.notice(UPDATE_READY, { label: 'Reload', run: reload })
