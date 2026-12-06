import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLibrary } from '../store/library'
import { collectLinks, findGroup, findLink } from '../model/tree'
import type { Collection, Id, Link } from '../model/types'
import { TopBar } from './TopBar'
import { GroupTree } from './GroupTree'
import { LinkList, openLink } from './LinkList'
import { isSafeUrl } from '../model/url'
import { DetailPanel } from './DetailPanel'
import { LinkForm } from './LinkForm'
import { GroupForm } from './GroupForm'
import { YamlEditor } from './YamlEditor'
import { useOpenTabs } from './PopupGuide'
import { DndShell, isDragging } from './Dnd'
import { MoveToMenu } from './MoveToMenu'
import { Toaster } from './kit/toast'
import { Confirm } from './kit/Confirm'
import { TrashView } from './TrashView'
import { useTrashActions } from './useTrashActions'
import { linkCount, plural } from './trashFormat'
import { EmptyState } from './kit/EmptyState'
import { LibraryDialogs, type LibraryDialog } from './LibraryDialogs'
import type { SaveStatus } from '../store/library'

type Form = { kind: 'link'; linkId?: Id; groupId?: Id } | { kind: 'group'; groupId?: Id } | null

/** Mirror prefers-color-scheme onto <html data-mode>. */
function useColorMode() {
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)')
    const apply = () => (document.documentElement.dataset.mode = mq?.matches ? 'light' : 'dark')
    apply()
    mq?.addEventListener('change', apply)
    return () => mq?.removeEventListener('change', apply)
  }, [])
}

const allLinks = (c: Collection) => c.groups.flatMap((g) => collectLinks(g, true))

function matches(l: Link, q: string) {
  return [l.title, l.url, l.short, l.desc, ...(l.tags ?? [])].some((s) => s?.toLowerCase().includes(q))
}

/** The group id of a focused nav item, if any. */
const navGroup = (t: EventTarget | null) => (t instanceof HTMLElement && t.dataset.groupId) || null

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

interface ShellProps {
  onSources?: () => void
  onStatus?: (s: SaveStatus) => void
  /** A full-width notice under the top bar (sample, read-only). */
  banner?: ReactNode
}

const noop = () => {}

export function Shell({ onSources = noop, onStatus = noop, banner }: ShellProps = {}) {
  useColorMode()
  const collection = useLibrary((s) => s.collection)
  const { groupId, linkId } = useLibrary((s) => s.selection)
  const select = useLibrary((s) => s.select)
  const readOnly = useLibrary((s) => s.readOnly)
  const { undo, redo } = useLibrary.getState()
  const [form, setForm] = useState<Form>(null)
  const [yamlOpen, setYamlOpen] = useState(false)
  const [moveId, setMoveId] = useState<Id | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [navOpen, setNavOpen] = useState(false)
  const [view, setView] = useState<'library' | 'trash'>('library')
  const [askGroup, setAskGroup] = useState<Id | null>(null)
  const [dialog, setDialog] = useState<LibraryDialog>(null)
  const { trash } = useTrashActions()
  const focusList = useRef(false)

  // After choosing a group or tag, hand focus to the list so j/k/Enter act on it.
  useEffect(() => {
    if (!focusList.current) return
    focusList.current = false
    const el = document.querySelector<HTMLElement>('[role=listbox]') ?? document.querySelector<HTMLElement>('main')
    el?.focus()
  })

  const everything = useMemo(() => allLinks(collection), [collection])
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of everything) for (const t of l.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1)
    return [...m].sort((a, b) => a[0].localeCompare(b[0]))
  }, [everything])

  const group = (groupId && findGroup(collection, groupId)) || collection.groups[0]
  const q = query.trim().toLowerCase()
  const [title, links, hidden] = useMemo((): [string, Link[], number] => {
    if (q) return [`Search: ${query.trim()}`, everything.filter((l) => matches(l, q)), 0]
    if (tag) return [`#${tag}`, everything.filter((l) => l.tags?.includes(tag)), 0]
    if (!group) return ['Library', [], 0]
    const live = collectLinks(group, false)
    return [group.name, live, group.links.length - live.length]
  }, [q, query, tag, group, everything])

  // A plain group view opens the group and its subgroups; search and tag views open what they list.
  const openSet = useMemo(() => (!q && !tag && group ? collectLinks(group, true) : links).filter((l) => isSafeUrl(l.url)), [q, tag, group, links])
  const [openAll, guide] = useOpenTabs(useMemo(() => openSet.map((l) => l.url), [openSet]), collection.settings.openTabsConfirmAbove)

  const found = linkId ? findLink(collection, linkId) : undefined

  /** Trash a link or group; a group with links asks first. A trashed link hands the selection to its neighbour. */
  const askTrash = useCallback((id: Id) => {
    if (readOnly) return
    const g = findGroup(collection, id)
    if (g) return linkCount(g) ? setAskGroup(id) : trash(id)
    const i = links.findIndex((l) => l.id === id)
    const next = links[i + 1] ?? links[i - 1]
    trash(id)
    if (id === linkId && next) select({ linkId: next.id })
  }, [readOnly, collection, links, linkId, trash, select])
  const askedGroup = askGroup ? findGroup(collection, askGroup) : undefined

  // Never keep a selection the list doesn't show: Enter must not open an invisible link.
  useEffect(() => {
    if (linkId && !links.some((l) => l.id === linkId)) select({ linkId: null })
  }, [links, linkId, select])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]') || isDragging()) return // a modal or a drag owns the keyboard
      if (e.key === 'Escape') setNavOpen(false)
      if (typing(e.target)) return
      const k = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (k === 'z' || (k === 'y' && e.ctrlKey))) {
        e.preventDefault()
        if (k === 'y' || e.shiftKey) redo()
        else undo()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (view === 'trash') return // the list keys act on a list that isn't shown
      const inList = e.target instanceof HTMLElement && e.target.getAttribute('role') === 'listbox'
      const i = links.findIndex((l) => l.id === linkId)
      let next = -1
      if (e.key === 'j' || (inList && e.key === 'ArrowDown')) next = Math.min(i + 1, links.length - 1)
      else if (e.key === 'k' || (inList && e.key === 'ArrowUp')) next = i < 0 ? 0 : Math.max(i - 1, 0)
      else if (e.key === 'Enter' && found && (inList || e.target === document.body)) openLink(found.link.url)
      else if (e.key === 'o' && !e.repeat && openSet.length) openAll()
      else if (e.key === '/') document.getElementById('search')?.focus()
      else if (e.key === 'm' && !readOnly && (navGroup(e.target) || found)) setMoveId(navGroup(e.target) ?? linkId)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly && (navGroup(e.target) || (found && (inList || e.target === document.body))))
        askTrash(navGroup(e.target) ?? linkId!)
      else return
      e.preventDefault()
      if (next >= 0 && links[next]) select({ linkId: links[next].id })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [links, linkId, found, readOnly, select, undo, redo, openSet, openAll, view, askTrash])

  const pickGroup = (id: Id) => {
    setView('library')
    setTag(null)
    setQuery('')
    setNavOpen(false)
    focusList.current = true
    select({ groupId: id, linkId: null })
  }
  const move = (id: Id) => {
    if (readOnly) return
    select({ linkId: id })
    setMoveId(id)
  }
  const showTrash = () => (setView('trash'), setNavOpen(false), (focusList.current = true))
  const plainGroup = group && !q && !tag ? group : undefined
  const canDrag = !readOnly && !!plainGroup && (plainGroup.sort ?? 'manual') === 'manual'
  const pickTag = (t: string) => {
    setView('library')
    setTag(t === tag ? null : t)
    setQuery('')
    setNavOpen(false)
    focusList.current = true
    select({ linkId: null })
  }

  return (
    <>
      <div className={`shell${yamlOpen ? ' with-yaml' : ''}${view === 'trash' && !yamlOpen ? ' no-detail' : ''}${banner ? ' has-banner' : ''}`} inert={!!form || !!moveId}>
        <DndShell>
          <TopBar
            query={query}
            onQuery={(v) => (setQuery(v), setView('library'))}
            navOpen={navOpen}
            onToggleNav={() => setNavOpen((o) => !o)}
            onAddLink={group ? () => setForm({ kind: 'link', groupId: group.id }) : undefined}
            onAddGroup={() => setForm({ kind: 'group' })}
            yamlOpen={yamlOpen}
            onToggleYaml={() => setYamlOpen((o) => !o)}
            onSources={onSources}
            onStatus={onStatus}
            menu={{ onImport: () => setDialog('import'), onExport: () => setDialog('export'), onDuplicates: () => setDialog('duplicates'), onTrash: showTrash }}
          />
          {banner}
          <GroupTree
            groups={collection.groups}
            settings={collection.settings}
            tagCounts={tagCounts}
            groupId={view === 'trash' ? null : (group?.id ?? null)}
            tag={view === 'trash' ? null : tag}
            open={navOpen}
            onGroup={pickGroup}
            onTag={pickTag}
            onMove={readOnly ? undefined : setMoveId}
            trashCount={collection.trash.length}
            trashActive={view === 'trash'}
            onTrash={showTrash}
          />
          <div className={`scrim${navOpen ? ' open' : ''}`} onClick={() => setNavOpen(false)} aria-hidden />
          {view === 'trash' ? <TrashView /> : <LinkList
            title={title}
            links={links}
            hidden={hidden}
            settings={collection.settings}
            selectedId={linkId}
            openCount={openSet.length}
            canDrag={canDrag}
            onOpenAll={openAll}
            onSelect={(id) => select({ linkId: id })}
            onMove={readOnly ? undefined : move}
            onAddLink={plainGroup && !readOnly ? () => setForm({ kind: 'link', groupId: plainGroup.id }) : undefined}
            empty={
              collection.groups.length === 0 && !q ? (
                <EmptyState title="Empty library" helper="Start with a group, a shelf for related links. Then add links to it.">
                  {!readOnly && (
                    <button className="btn pri" onClick={() => setForm({ kind: 'group' })} title="Add a top-level group">
                      Add a group
                    </button>
                  )}
                </EmptyState>
              ) : undefined
            }
          />}
        </DndShell>
        {yamlOpen ? (
          <YamlEditor onClose={() => setYamlOpen(false)} />
        ) : view === 'trash' ? null : (
          <DetailPanel
            link={found?.link}
            group={found?.group.name}
            settings={collection.settings}
            onEditLink={() => linkId && setForm({ kind: 'link', linkId })}
            onMoveLink={() => linkId && move(linkId)}
            onEditGroup={plainGroup && (() => setForm({ kind: 'group', groupId: plainGroup.id }))}
            onMoveGroup={plainGroup && (() => setMoveId(plainGroup.id))}
            onTrashLink={() => linkId && askTrash(linkId)}
            onTrashGroup={plainGroup && (() => askTrash(plainGroup.id))}
          />
        )}
      </div>
      {form?.kind === 'link' && <LinkForm linkId={form.linkId} groupId={form.groupId} onClose={() => setForm(null)} />}
      {guide}
      {moveId && <MoveToMenu itemId={moveId} onClose={() => setMoveId(null)} onTrash={() => (setMoveId(null), askTrash(moveId))} />}
      {askedGroup && (
        <Confirm
          title="Move to Trash"
          message={`Move “${askedGroup.name}” and its ${plural(linkCount(askedGroup), 'link')} to Trash?`}
          confirm="Move to Trash"
          confirmTitle="Kept in Trash for 30 days; Undo or Restore brings it back"
          onConfirm={() => trash(askedGroup.id)}
          onClose={() => setAskGroup(null)}
        />
      )}
      {form?.kind === 'group' && <GroupForm groupId={form.groupId} onClose={() => setForm(null)} />}
      <LibraryDialogs open={dialog} onClose={() => setDialog(null)} groupId={plainGroup?.id} />
      <Toaster />
    </>
  )
}
