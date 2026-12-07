import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useBlocked, useLibrary } from '../store/library'
import { collectLinks, findGroup, findLink } from '../model/tree'
import { sortedDeep, sortedLinks } from '../model/sort'
import type { Collection, Group, Id, Link } from '../model/types'
import { TopBar } from './TopBar'
import { GroupTree } from './GroupTree'
import { LinkList } from './LinkList'
import { isSafeUrl } from '../model/url'
import { DetailPanel } from './DetailPanel'
import { DetailSheet } from './DetailSheet'
import { LinkForm } from './LinkForm'
import { GroupForm } from './GroupForm'
import { YamlEditor } from './YamlEditor'
import { useOpenTabs } from './PopupGuide'
import { DndShell } from './Dnd'
import { MoveToMenu } from './MoveToMenu'
import { Toaster } from './kit/toast'
import { Confirm } from './kit/Confirm'
import { TrashView } from './TrashView'
import { useTrashActions } from './useTrashActions'
import { linkCount } from './trashFormat'
import { plural } from '../text/plural'
import { useSearchView } from './useSearchView'
import { FilterChips } from './FilterChips'
import { GroupEmpty, LibraryEmpty, NoMatch, OpenFailed, SmartEmpty } from './EmptyViews'
import { LoadingRows, useOpening } from './LoadingRows'
import { UnsavedToast } from './UnsavedToast'
import { LibraryDialogs } from './LibraryDialogs'
import { useUi, type DialogId } from '../store/ui'
import { DropLayer } from './DropLayer'
import { useDrawer } from './useDrawer'
import { useShellKeys } from './useShellKeys'
import { KeyboardHelp } from './KeyboardHelp'
import { HelpPanel } from './help/HelpPanel'
import { Tour } from './tour/Tour'
import { startTour } from './tour/tourStore'
import { useHelpRoute } from './help/useHelpRoute'
import { addToken } from '../search/query'
import { Palette } from './Palette'
import { usePalette } from './usePalette'
import type { SaveStatus } from '../store/library'
import { GroupLayoutCtx, useThemeController } from '../theme/useTheme'
import { groupOverride, groupVars } from '../theme/groupOverride'
import { useGroupPreview } from '../theme/groupPreview'
import { CustomCssStyle } from './CustomCssStyle'
import { BackgroundLayer } from './BackgroundLayer'
import { ThemePanel } from './theme-panel/ThemePanel'
import { bucketLinks, isBucketLens, type Lens } from '../views/lens'
import { useViewMode } from './views/useViewMode'
import { useLensCursor } from './views/useLensCursor'
import { columnsOf, idsOf, useStartFold, visibleStartLinks } from './views/startCols'
import { useSections } from './views/startSections'
import { FilterToggle } from './views/TableHead'
import { activeFilters } from './views/tableFilter'
import { useTable } from './views/tableState'
import { ViewSwitcher } from './views/ViewSwitcher'
import { DOCK } from './topFold'
import { onUnlockRequest } from './welcomeRequest'
import { LensSelect } from './views/LensSelect'
import { SortSelect } from './views/SortSelect'
import type { GroupActions } from './navMenu'
import { shown as shownOrder } from './selection/store'
import { useSelectionKeys } from './selection/useSelectionKeys'
import { BulkActions } from './selection/BulkActions'
import { BulkDialogs } from './selection/BulkDialogs'
import { SelectionDetail } from './selection/SelectionSummary'

type Form = { kind: 'link'; linkId?: Id; groupId?: Id; picker?: boolean; initial?: Partial<Link> } | { kind: 'group'; groupId?: Id; parentId?: Id } | null

/** Archived links in a group and its subgroups. */
const archivedIn = (g: Group): number => g.links.filter((l) => l.archived).length + g.groups.reduce((n, s) => n + archivedIn(s), 0)
const allLinks = (c: Collection) => c.groups.flatMap((g) => collectLinks(g, true))
/** Pin or unpin a link: one undo step. */
const togglePin = (id: Id) =>
  useLibrary.getState().edit((d) => {
    const f = findLink(d, id)
    if (f) f.link.pinned = f.link.pinned ? undefined : true
  })

interface ShellProps {
  onSources?: () => void
  onStatus?: (s: SaveStatus) => void
  /** A full-width notice under the top bar (sample, read-only). */
  banner?: ReactNode
}

const noop = () => {}

export function Shell({ onSources = noop, onStatus = noop, banner }: ShellProps = {}) {
  const theme = useThemeController()
  const { sidebar } = theme.layout
  const navAside = sidebar === 'hidden' || sidebar === 'floating'
  const collection = useLibrary((s) => s.collection)
  const { groupId, linkId } = useLibrary((s) => s.selection)
  const select = useLibrary((s) => s.select)
  const loading = useLibrary((s) => s.loading)
  const openFailed = useLibrary((s) => s.openFailed)
  const opening = useOpening()
  const blocked = useBlocked() || opening // nothing to show or edit until the source opens
  const readOnly = useLibrary((s) => s.readOnly) || blocked
  const [form, setFormState] = useState<Form>(null)
  const [yamlOpen, setYamlOpen] = useState(false)
  const [moveId, setMoveId] = useState<Id | null>(null)
  const [query, setQuery] = useState('')
  const [navOpen, setNavOpen] = useState(false)
  const [view, setView] = useState<'library' | 'trash'>('library')
  const [askGroup, setAskGroup] = useState<Id | null>(null)
  const setDialog = (id: DialogId) => useUi.getState().openDialog(id)
  const helpOpen = useUi((s) => s.dialog?.id === 'keyboard')
  // a dialog open when the Shell goes away must not reopen with the next one
  useEffect(() => () => useUi.getState().closeDialog(), [])
  // Unlock buttons in the sidebar, stats and header of a locked library ask for the passphrase dialog (T4)
  useEffect(() => onUnlockRequest(() => onStatus('locked')), [onStatus])
  const [themeOpen, setThemeOpen] = useState(false)
  // Every form opens in front: a docked Appearance panel closes first, however the form was opened (click, keys,
  // palette), so it never lands under the panel.
  const setForm = (f: Form) => {
    if (f) setThemeOpen(false)
    setFormState(f)
  }
  // A docked panel's width, which the app gives up from 1280px (layout.css): the top bar folds to the room left.
  const helpPanel = useUi((s) => s.help.open)
  const dock = form ? DOCK.sheet : helpPanel ? DOCK.help : themeOpen ? DOCK.appearance : 0
  const [lens, setLens] = useState<Lens>('tree') // per session, never saved
  const [tableRows, setTableRows] = useState<Link[] | null>(null) // the table's rows in its column order
  const { trash } = useTrashActions()
  const focusList = useRef(false)

  // After choosing a group or tag, hand focus to the list so j/k/Enter act on it.
  useEffect(() => {
    if (!focusList.current) return
    focusList.current = false
    const el = document.querySelector<HTMLElement>('[role=listbox], [role=grid]') ?? document.querySelector<HTMLElement>('main')
    el?.focus()
  })

  const everything = useMemo(() => allLinks(collection), [collection])
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of everything) for (const t of l.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1)
    return [...m].sort((a, b) => a[0].localeCompare(b[0]))
  }, [everything])

  const views = useViewMode()
  // Start with nothing chosen is the library's launchpad: no first-group fallback
  const startHome = (views.shown === 'start' || views.shown === 'miller') && view === 'library' && !groupId && collection.groups.length > 0 && !blocked
  const group = startHome || blocked ? undefined : (groupId && findGroup(collection, groupId)) || collection.groups[0]
  const sv = useSearchView(query)
  const searching = sv.active
  const plainGroup = group && !searching ? group : undefined
  const table = view === 'library' && views.shown === 'table'
  const [smartEntry, setSmartEntry] = useState<{ id: string } | null>(null) // FilterChips: the collection to update
  const smart = searching ? collection.settings.smart.find((s) => s.query === query.trim()) : undefined
  const tag = (searching && tagCounts.find(([t]) => addToken('', 'tag', t) === query.trim())?.[0]) || null
  const flat = lens !== 'tree'
  const [title, listed, hidden] = useMemo((): [string, Link[], number] => {
    if (searching) return [smart?.name ?? sv.title, sv.links, 0]
    if (!group) return ['Library', startHome ? collection.groups.flatMap((g) => collectLinks(g, true)) : [], 0]
    if (flat) return [group.name, sortedLinks(group, true), archivedIn(group)]
    const live = sortedLinks(group, false)
    return [group.name, live, group.links.length - live.length]
  }, [searching, smart, sv.title, sv.links, group, flat, startHome, collection.groups])
  const { settings } = collection
  const buckets = useMemo(() => (isBucketLens(lens) && listed.length ? bucketLinks(listed, lens, settings) : null), [listed, lens, settings])
  // what Delete and the detail panel walk: bucket order, each link once (j/k walk every copy: useLensCursor)
  const links = useMemo(() => (buckets ? [...new Set(buckets.flatMap((b) => b.links))] : listed), [buckets, listed])
  const lc = useLensCursor(buckets, links)
  // the table walks its own rows (its column sort, each link once); lists walk every lens copy
  const keyRows = table && tableRows ? tableRows : null
  const tableFilters = useTable().filters
  // what the multi-selection ranges over: each visible link once, in the order shown
  // Start shows its group's subgroups as columns too: j/k, ranges, Ctrl+A and block drops walk what is on screen
  const startCols = useMemo(
    () => (views.shown === 'start' && view === 'library' && !searching ? columnsOf(collection, group?.id ?? null) : null),
    [views.shown, view, searching, collection, group?.id],
  )
  const startIds = useMemo(() => startCols && idsOf(startCols), [startCols])
  const fold = useStartFold()
  const sections = useSections()
  const startRows = useMemo(() => startCols && visibleStartLinks(startCols, fold, linkId, sections), [startCols, fold, linkId, sections])
  const keyList = startRows ?? keyRows
  const order = useMemo(() => (keyList ?? links).map((l) => l.id), [keyList, links])
  useEffect(() => void (shownOrder.order = order), [order])
  useSelectionKeys(lc.onSelect)

  // A plain group view opens the group and its subgroups; a search opens what it lists.
  // A search opens every match, even past the rendered rows: gathered at click time.
  const { everyLink } = sv
  const groupUrls = useMemo(() => (group ? (flat ? sortedLinks(group, true) : sortedDeep(group)) : links).map((l) => l.url).filter(isSafeUrl), [group, links, flat])
  // Column filters narrow the table: the count and Open all follow the rows it shows.
  const tableFiltered = table && !!tableRows && activeFilters(tableFilters) > 0 ? tableRows : null
  const shownUrls = useMemo(() => tableFiltered?.map((l) => l.url).filter(isSafeUrl) ?? null, [tableFiltered])
  const openCount = shownUrls ? shownUrls.length : searching ? sv.openable : groupUrls.length
  const [openAll, guide, openList] = useOpenTabs(
    useMemo(() => shownUrls ?? (searching ? () => everyLink().map((l) => l.url) : groupUrls), [shownUrls, searching, everyLink, groupUrls]),
    collection.settings.openTabsConfirmAbove,
  )

  const found = linkId ? findLink(collection, linkId) : undefined

  /** Trash a link or group; a group with links asks first. A trashed link hands the selection to its neighbour. */
  const askTrash = useCallback((id: Id) => {
    if (readOnly) return
    const g = findGroup(collection, id)
    if (g) return linkCount(g) ? setAskGroup(id) : trash(id)
    const order = keyRows ?? links
    const i = order.findIndex((l) => l.id === id)
    const next = order[i + 1] ?? order[i - 1]
    trash(id)
    if (id === linkId && next) select({ linkId: next.id })
  }, [readOnly, collection, links, keyRows, linkId, trash, select])
  const askedGroup = askGroup ? findGroup(collection, askGroup) : undefined

  // Never keep a selection the list doesn't show: Enter must not open an invisible link.
  useEffect(() => {
    if (linkId && !(startIds ? startIds.includes(linkId) : links.some((l) => l.id === linkId))) select({ linkId: null })
  }, [startIds, links, linkId, select])

  const closeNav = useCallback(() => {
    // focus inside the closing nav goes back to its toggle
    if (document.getElementById('nav')?.contains(document.activeElement)) document.querySelector<HTMLElement>('.top .menu')?.focus()
    setNavOpen(false)
  }, [])
  useDrawer(navOpen, sidebar === 'hidden', closeNav)
  // Floating nav is a non-modal overlay: a click anywhere else (bar toggle aside) closes it.
  useEffect(() => {
    if (sidebar !== 'floating' || !navOpen) return
    const away = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (!t?.closest?.('#nav, .top .menu')) setNavOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [sidebar, navOpen])
  // The shown group's appearance (nearest ancestor wins): vars on .shell, its background replaces the global one.
  const shownId = view === 'library' ? (plainGroup?.id ?? null) : null
  const preview = useGroupPreview()
  const over = useMemo(() => groupOverride(collection, shownId, preview), [collection, shownId, preview])
  const shellVars = useMemo(() => groupVars(over, theme), [over, theme])
  const openHelp = useCallback(() => useUi.getState().openHelp(), [])
  const openKeys = () => useUi.getState().openDialog('keyboard')
  useHelpRoute()
  useShellKeys({
    links: keyList ?? lc.keyLinks, cursor: keyList ? undefined : lc.cursor, pick: keyList ? undefined : lc.pick, found: found?.link, readOnly, trashView: view === 'trash', openCount, openHelp, openGroupInTabs: openAll,
    askTrash, onMove: setMoveId, onEscape: closeNav,
    editSelected: (gid) => {
      const id = gid ?? (found ? undefined : plainGroup?.id)
      if (!gid && found) setForm({ kind: 'link', linkId: found.link.id })
      else if (id) setForm({ kind: 'group', groupId: id })
      else return false
    },
  })

  const onQuery = useCallback((v: string) => (setQuery(v), setView('library')), [])
  /** Run a search from the nav (tag or smart collection) and hand focus to the results. */
  const runQuery = (v: string) => {
    onQuery(v)
    setNavOpen(false)
    focusList.current = true
    select({ linkId: null })
  }
  const pickGroup = (id: Id) => {
    setView('library')
    setQuery('')
    setNavOpen(false)
    focusList.current = true
    select({ groupId: id, linkId: null })
  }
  /** The sidebar "Library" row: back to the launchpad (Start/Columns only; other views have no root). */
  const home = views.shown === 'start' || views.shown === 'miller'
    ? () => (setView('library'), setQuery(''), setNavOpen(false), (focusList.current = true), select({ groupId: null, linkId: null }))
    : undefined
  const move = (id: Id) => {
    if (readOnly) return
    select({ linkId: id })
    setMoveId(id)
  }
  const showTrash = () => (setView('trash'), setNavOpen(false), (focusList.current = true))
  const palette = usePalette({
    newLink: () => setForm(group ? { kind: 'link', groupId: group.id } : { kind: 'link' }), // as the top-bar + Link
    newGroup: () => setForm({ kind: 'group' }),
    trash: () => (setView('trash'), setNavOpen(false)),
    toggleYaml: () => setYamlOpen((o) => !o),
    dialog: setDialog,
    help: openHelp,
    tour: () => startTour(),
    keys: openKeys,
  })
  const navActions: GroupActions = readOnly
    ? { openUrls: openList }
    : {
        openUrls: openList,
        addLink: (id) => setForm({ kind: 'link', groupId: id }),
        newSubgroup: (id) => setForm({ kind: 'group', parentId: id }),
        edit: (id) => setForm({ kind: 'group', groupId: id }),
        move: setMoveId,
        trash: askTrash,
        newGroup: () => setForm({ kind: 'group' }),
      }
  const canDrag = !flat && !!plainGroup && (plainGroup.sort ?? 'manual') === 'manual'
  const pickTag = (t: string) => runQuery(t === tag ? '' : addToken('', 'tag', t))

  const detail = {
    link: found?.link,
    group: found?.group.name,
    scope: view === 'library' ? plainGroup : undefined,
    settings: collection.settings,
    onPickLink: (id: Id, gid: Id) => (pickGroup(gid), select({ linkId: id })),
    onSearch: runQuery,
    onEditLink: () => linkId && setForm({ kind: 'link', linkId }),
    onMoveLink: () => linkId && move(linkId),
    onTogglePin: () => linkId && togglePin(linkId),
    onTrashLink: () => linkId && askTrash(linkId),
  }

  return (
    // data-lr-root: custom CSS is scoped to it (display: contents, so the layout is unchanged)
    <div className="lr-root" data-lr-root>
      <BackgroundLayer bg={over.background ?? theme.background} base={theme.background} />
      <div className={`shell${yamlOpen ? ' with-yaml' : ''}${view === 'trash' && !yamlOpen ? ' no-detail' : ''}`} inert={!!moveId} style={shellVars as CSSProperties}>
        <GroupLayoutCtx.Provider value={over.layout}>
        <DndShell>
          <TopBar
            query={query}
            onQuery={onQuery}
            navOpen={navOpen}
            onToggleNav={() => setNavOpen((o) => !o)}
            // no group shown (an empty library, Trash, a search): the form picks one, or makes Inbox (P2-055)
            onAddLink={() => setForm(group ? { kind: 'link', groupId: group.id } : { kind: 'link' })}
            onAddGroup={() => setForm({ kind: 'group' })}
            yamlOpen={yamlOpen}
            onToggleYaml={() => setYamlOpen((o) => !o)}
            onSources={onSources}
            onAppearance={() => setThemeOpen(true)}
            onStatus={onStatus}
            dock={dock}
            appearanceOpen={themeOpen}
            menu={{ onImport: () => setDialog('import'), onExport: () => setDialog('export'), onDuplicates: () => setDialog('duplicates'), onTrash: showTrash, onHelp: openKeys }}
          />
          {banner}
          <CustomCssStyle />
          {blocked ? (
            <nav id="nav" className={`nav${navOpen ? ' open' : ''}`} aria-label="Library" aria-busy="true" hidden={navAside && !navOpen}>
              <LoadingRows quiet />
            </nav>
          ) : (
            <GroupTree
              groups={collection.groups}
              settings={collection.settings}
              tagCounts={tagCounts}
              groupId={view === 'trash' || searching ? null : (group?.id ?? null)}
              tag={view === 'trash' ? null : tag}
              open={navOpen}
              hidden={navAside && !navOpen}
              onGroup={pickGroup}
              onTag={pickTag}
              onMove={readOnly ? undefined : setMoveId}
              onSearch={runQuery}
              smartId={view === 'trash' ? null : (smart?.id ?? null)}
              onSmart={(s) => (setSmartEntry({ id: s.id }), runQuery(s.query))}
              actions={navActions}
              trashCount={collection.trash.length}
              trashActive={view === 'trash'}
              onTrash={showTrash}
              onLibrary={home}
              libraryActive={startHome && !searching}
            />
          )}
          <div className={`scrim${navOpen ? ' open' : ''}`} onClick={() => (setNavOpen(false), document.querySelector<HTMLElement>('.top .menu')?.focus())} aria-hidden />
          {view === 'trash' ? <TrashView /> : <LinkList
            title={title}
            links={links}
            hidden={hidden}
            settings={collection.settings}
            selectedId={linkId}
            openCount={openCount}
            openTitle={shownUrls ? `Open the ${plural(openCount, 'link')} the column filters show in new tabs` : searching ? `Open all ${plural(openCount, 'matching link')} in new tabs` : undefined}
            shown={tableFiltered?.length}
            canDrag={canDrag}
            buckets={buckets}
            view={(views.shown === 'start' || views.shown === 'miller') && (searching || view !== 'library') ? 'cards' : views.shown}
            lens={lens}
            onOrder={setTableRows}
            order={order}
            bulk={<BulkActions openList={openList} />}
            tools={<div className="mh-tools">{views.shown === 'table' && <FilterToggle />}{plainGroup && !flat && <SortSelect group={plainGroup} />}<LensSelect value={lens} onChange={(l) => (lc.reset(), setLens(l))} /><ViewSwitcher value={views.view} onChange={views.choose} /></div>}
            dropGroupId={plainGroup?.id ?? null}
            group={plainGroup ?? null}
            onSelectGroup={pickGroup}
            collection={collection}
            onHome={groupId && !searching && views.shown === 'start' && view === 'library' ? () => select({ groupId: null, linkId: null }) : undefined}
            onPath={(p) => select({ groupId: p[p.length - 1] ?? null, linkId: null })}
            onOpenAll={openAll}
            onSelect={lc.onSelect}
            activeBucket={lc.activeBucket}
            onMove={readOnly ? undefined : move}
            actions={readOnly ? undefined : { edit: (id) => setForm({ kind: 'link', linkId: id }), pin: togglePin, trash: askTrash }}
            onAddLink={plainGroup && !readOnly ? () => setForm({ kind: 'link', groupId: plainGroup.id }) : undefined}
            onAutoGroup={plainGroup && !readOnly ? () => setDialog('autogroup') : undefined}
            onEditLook={plainGroup && !readOnly ? () => setForm({ kind: 'group', groupId: plainGroup.id }) : undefined}
            filters={<FilterChips query={query} onQuery={onQuery} errors={sv.errors} entry={smartEntry} />}
            total={searching ? sv.total : undefined}
            search={searching ? query.trim() : undefined}
            empty={
              searching ? (
                smart ? <SmartEmpty query={smart.query} onEdit={() => document.getElementById('search')?.focus()} /> : <NoMatch query={query} onClear={() => runQuery('')} />
              ) : collection.groups.length === 0 ? (
                <LibraryEmpty readOnly={readOnly} onAdd={() => setForm({ kind: 'link', picker: true })} onImport={() => setDialog('import')} />
              ) : plainGroup && !readOnly ? (
                <GroupEmpty name={plainGroup.name} onAdd={() => setForm({ kind: 'link', groupId: plainGroup.id })} onRename={() => setForm({ kind: 'group', groupId: plainGroup.id })} onTrash={() => askTrash(plainGroup.id)} />
              ) : undefined
            }
            onShowArchived={() => runQuery('is:archived')}
            blocked={loading || opening ? <LoadingRows /> : openFailed ? <OpenFailed onSources={onSources} /> : undefined}
            onAddTo={readOnly ? undefined : (id) => setForm({ kind: 'link', groupId: id })}
          />}
        </DndShell>
        </GroupLayoutCtx.Provider>
        {yamlOpen ? (
          <YamlEditor onClose={() => setYamlOpen(false)} />
        ) : view === 'trash' || blocked ? null : (
          <SelectionDetail settings={collection.settings} openList={openList}>
          <DetailPanel {...detail} />
          </SelectionDetail>
        )}
      </div>
      {!yamlOpen && view !== 'trash' && !blocked && <DetailSheet {...detail} />}
      {form?.kind === 'link' && <LinkForm linkId={form.linkId} groupId={form.groupId} groupPicker={form.picker} initial={form.initial} onClose={() => setForm(null)} />}
      {guide}
      <BulkDialogs />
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
      {form?.kind === 'group' && <GroupForm key={form.groupId ?? form.parentId ?? 'new'} groupId={form.groupId} parentId={form.parentId} onClose={() => setForm(null)} />}
      <LibraryDialogs groupId={plainGroup?.id} />
      <DropLayer groupId={view === 'library' ? (plainGroup?.id ?? null) : null} />
      <Palette {...palette} onGroup={pickGroup} onSearch={runQuery} onAddShort={readOnly ? undefined : (short) => setForm({ kind: 'link', groupId: plainGroup?.id, picker: true, initial: { short } })} />
      <HelpPanel onTour={() => startTour('[data-tour=help]')} />
      <Tour />
      <KeyboardHelp open={helpOpen} onClose={() => useUi.getState().closeDialog()} />
      <ThemePanel open={themeOpen} onClose={() => setThemeOpen(false)} />
      <UnsavedToast onStatus={onStatus} />
      <Toaster />
    </div>
  )
}
