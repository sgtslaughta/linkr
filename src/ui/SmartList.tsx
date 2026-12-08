import { useId, useMemo, useState, type FormEvent } from 'react'
import { ListFilter, MoreHorizontal } from 'lucide-react'
import { useLibrary } from '../store/library'
import type { Collection } from '../model/types'
import { search } from '../search/engine'
import { Dialog } from './kit/Dialog'
import { MenuButton } from './kit/Menu'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { Field } from './Sheet'
import { NavSection } from './NavSection'
import { plural } from '../text/plural'
import { queryUrls, smartMenu } from './navMenu'
import { useNavMenu } from './useNavMenu'
import { Tooltip } from './tooltip/Tooltip'

type Smart = Collection['settings']['smart'][number]

/** One library edit, announced with an Undo toast. */
export function editSmart(message: string, recipe: (smart: Smart[], d: Collection) => void) {
  const { edit, undo } = useLibrary.getState()
  edit((d) => recipe(d.settings.smart, d))
  toast(message, { label: 'Undo', run: undo })
}

interface NameDialogProps {
  title: string
  initial: string
  confirm: string
  confirmTitle: string
  helper?: string
  onSave(name: string): void
  onClose(): void
}

/** Small "name this" dialog, shared by Save search and Rename. Enter saves. */
export function NameDialog({ title, initial, confirm, confirmTitle, helper, onSave, onClose }: NameDialogProps) {
  const [name, setName] = useState(initial)
  const [tried, setTried] = useState(false)
  const form = useId()
  const smart = useLibrary((s) => s.collection.settings.smart)
  const n = name.trim()
  const taken = n.toLowerCase() !== initial.toLowerCase() && smart.some((s) => s.name.toLowerCase() === n.toLowerCase())
  const error = !n ? 'Give it a name to find it in the nav' : taken ? 'A smart collection with this name exists' : ''
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (error) return
    if (n !== initial) onSave(n)
    onClose()
  }
  return (
    <Dialog
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <Tooltip label="Keep everything as it is (Esc)">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          </Tooltip>
          <Tooltip label={confirmTitle}>
            <button type="submit" form={form} className="btn pri">
              {confirm}
            </button>
          </Tooltip>
        </>
      }
    >
      {helper && <p>{helper}</p>}
      <form id={form} onSubmit={submit} noValidate>
        <Field label="Name" value={name} onChange={setName} error={tried || taken ? error : ''} />
      </form>
    </Dialog>
  )
}

interface Props {
  activeId: string | null
  onRun(s: { id: string; query: string }): void
  /** Open all (asks first above the bulk-open limit) */
  onOpenUrls(urls: string[]): void
}

/** Nav section: saved searches. Each runs its query; options rename or delete (with Undo). */
export function SmartList({ activeId, onRun, onOpenUrls }: Props) {
  const smart = useLibrary((s) => s.collection.settings.smart)
  const readOnly = useLibrary((s) => s.readOnly)
  const collection = useLibrary((s) => s.collection)
  // how many links each one finds now, like a group's count (the search index is cached per library)
  const counts = useMemo(() => new Map(smart.map((s) => [s.id, search(collection, s.query, new Date()).total])), [collection, smart])
  const [renaming, setRenaming] = useState<Smart | null>(null)
  const remove = (s: Smart) => editSmart(`Deleted smart collection “${s.name}”`, (list, d) => void (d.settings.smart = list.filter((x) => x.id !== s.id)))
  const menu = useNavMenu((el) => {
    const s = smart.find((x) => x.id === el.dataset.smartId)
    if (!s) return null
    const edits = readOnly ? {} : { rename: () => setRenaming(s), remove: () => remove(s) }
    return { label: s.name, items: smartMenu({ urls: queryUrls(useLibrary.getState().collection, s.query), run: () => onRun(s), openUrls: onOpenUrls, ...edits }) }
  })
  return (
    <NavSection id="nav-smart" title="Smart collections" count={smart.length}>
      {smart.length === 0 ? (
        <div className="nav-empty">
          <EmptyState level={3} title="No smart collections" helper="Search, then choose Save search to keep it here." />
        </div>
      ) : (
        <ul aria-labelledby="nav-smart-label" {...menu.handlers}>
          {smart.map((s) => (
            <li key={s.id}>
              <div className="nav-row">
                <Tooltip label={`Search ${s.query}`} hoverOnly>
                  <button className="nav-item" data-smart-id={s.id} aria-pressed={s.id === activeId} aria-label={`${s.name}, smart collection, ${plural(counts.get(s.id) ?? 0, 'link')}`} onClick={() => onRun(s)}>
                    <ListFilter size={16} strokeWidth={1.5} aria-hidden />
                    <span className="name">{s.name}</span>
                    <span className="count" data-zero={!counts.get(s.id) || undefined}>{counts.get(s.id)?.toLocaleString()}</span>
                  </button>
                </Tooltip>
                {!readOnly && (
                  <div className="nav-opts">
                    <MenuButton
                      label={`Options for ${s.name}`}
                      title={`Rename or delete ${s.name}`}
                      icon={<MoreHorizontal size={14} strokeWidth={1.5} aria-hidden />}
                      items={[
                        { label: 'Rename…', title: 'Give this smart collection a new name', onSelect: () => setRenaming(s) },
                        {
                          label: 'Delete',
                          title: 'Remove it from the nav; your links stay as they are. Undo brings it back',
                          onSelect: () => remove(s),
                        },
                      ]}
                    />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {menu.el}
      {renaming && (
        <NameDialog
          title="Rename smart collection"
          initial={renaming.name}
          confirm="Rename"
          confirmTitle="Save the new name (Enter)"
          onSave={(name) =>
            editSmart(`Renamed “${renaming.name}” to “${name}”`, (list) => {
              const x = list.find((x) => x.id === renaming.id)
              if (x) x.name = name
            })
          }
          onClose={() => setRenaming(null)}
        />
      )}
    </NavSection>
  )
}
