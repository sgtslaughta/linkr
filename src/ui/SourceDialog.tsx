import { Dialog } from './kit/Dialog'
import { useSourcesView } from './sources/useSourcesView'

/** Saved sources (manage view), and "Add a source": the setup wizard in the same dialog. Settings → Storage shows the same content. */
export function SourceDialog({ open, start = 'list', onClose }: { open: boolean; start?: 'list' | 'add'; onClose(): void }) {
  const v = useSourcesView(start, onClose)
  return (
    <>
      <Dialog open={open} wide title={v.title} onClose={v.requestClose}>
        {v.body}
      </Dialog>
      {v.confirm}
    </>
  )
}
