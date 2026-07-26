import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Ban, Briefcase, Check, CheckCircle2, ChevronDown, ChevronRight, Filter, MoreHorizontal,
  Plus, Sunrise, Tag, Trash2, X
} from 'lucide-react'
import type { FilterDTO, FolderDTO, ListDTO, SidebarCountMode, SmartListCountsDTO, SmartListKey, SmartListSettingsDTO, TagDTO, TaskListViewId, TaskScope, ViewId } from '../../shared/types'
import ListIcon from './ListIcon'
import TagIcon from './TagIcon'
import { useConfirmDialog } from './ConfirmDialog'
import FloatingMenu from './FloatingMenu'
import TagCreateDialog, { type TagCreateInput } from './TagCreateDialog'
import TagMergeDialog from './TagMergeDialog'

interface Props {
  view: ViewId
  listId: string | null
  scope?: TaskScope
  folders: FolderDTO[]
  lists: ListDTO[]
  archivedLists?: ListDTO[]
  tags?: TagDTO[]
  filters?: FilterDTO[]
  onNavigate: (view: ViewId, listId?: string | null) => void
  onNavigateScope?: (scope: TaskScope) => void
  onAddList: (folderId?: string | null) => void
  onEditList: (list: ListDTO) => void
  onRemoveList: (list: ListDTO) => void
  onCreateFolder: (name: string) => Promise<void>
  onUpdateFolder?: (folder: FolderDTO, name: string) => Promise<void>
  onDissolveFolder?: (folder: FolderDTO) => Promise<void>
  onReorderFolders?: (ids: string[]) => Promise<void>
  onMoveList?: (list: ListDTO, folderId: string | null, before?: ListDTO) => Promise<void>
  onPinList?: (list: ListDTO, pinned: boolean) => Promise<void> | void
  onDuplicateList?: (list: ListDTO) => Promise<void> | void
  onShareList?: (list: ListDTO) => Promise<void> | void
  onOpenListWindow?: (list: ListDTO) => Promise<void> | void
  onOpenTagWindow?: (tag: TagDTO) => Promise<void> | void
  onArchiveList?: (list: ListDTO) => Promise<void> | void
  onRestoreList?: (list: ListDTO) => Promise<void> | void
  onCreateFolderFromLists?: (source: ListDTO, target: ListDTO, name: string) => Promise<void>
  smartLists?: SmartListSettingsDTO
  smartCounts?: SmartListCountsDTO
  countMode?: SidebarCountMode
  showCounts?: boolean
  showListColors?: boolean
  showTags?: boolean
  showFilters?: boolean
  onCreateTag?: (input: TagCreateInput) => Promise<void>
  onUpdateTag?: (tag: TagDTO, input: TagCreateInput) => Promise<void>
  onMergeTag?: (source: TagDTO, target: TagDTO) => Promise<void>
  onToggleTagPinned?: (tag: TagDTO, pinned: boolean) => Promise<void>
  onRemoveTag?: (tag: TagDTO) => Promise<void>
  onCreateFilter?: () => void
  onEditFilter?: (filter: FilterDTO) => void
  onToggleFilterPinned?: (filter: FilterDTO, pinned: boolean) => Promise<void>
  onDuplicateFilter?: (filter: FilterDTO) => Promise<void> | void
  onOpenFilterWindow?: (filter: FilterDTO) => Promise<void> | void
  onRemoveFilter?: (filter: FilterDTO) => Promise<void>
}

interface PinnedShortcutItem {
  key: string
  label: string
  icon: React.ReactNode
  active: boolean
  onNavigate: () => void
  onUnpin?: () => void | Promise<void>
}

const smartItems = [
  { id: 'today' as const, label: '今天', glyph: 'today' as const },
  { id: 'tomorrow' as const, label: '明天', glyph: 'tomorrow' as const },
  { id: 'next7' as const, label: '最近7天', glyph: 'next7' as const }
]

function orderTagsForSidebar(source: TagDTO[]): TagDTO[] {
  const sourceIndex = new Map(source.map((tag, index) => [tag.id, index]))
  const byParent = new Map<string | null, TagDTO[]>()
  for (const tag of source) {
    const siblings = byParent.get(tag.parentTagId) ?? []
    siblings.push(tag)
    byParent.set(tag.parentTagId, siblings)
  }
  const compareSiblings = (left: TagDTO, right: TagDTO) => left.position - right.position || (sourceIndex.get(left.id)! - sourceIndex.get(right.id)!)
  for (const siblings of byParent.values()) siblings.sort(compareSiblings)

  const ordered: TagDTO[] = []
  const visited = new Set<string>()
  const visit = (tag: TagDTO) => {
    if (visited.has(tag.id)) return
    visited.add(tag.id)
    ordered.push(tag)
    for (const child of byParent.get(tag.id) ?? []) visit(child)
  }

  for (const root of byParent.get(null) ?? []) visit(root)
  for (const tag of [...source].sort(compareSiblings)) visit(tag)
  return ordered
}

export default function Sidebar(props: Props) {
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const fallbackView: TaskListViewId = ['inbox', 'today', 'tomorrow', 'next7', 'all', 'completed', 'abandoned', 'trash', 'quadrant', 'calendar'].includes(props.view) ? props.view as TaskListViewId : 'all'
  const scope: TaskScope = props.scope ?? (props.listId ? { kind: 'list', listId: props.listId } : { kind: 'smart', view: fallbackView })
  const tags = useMemo(() => orderTagsForSidebar(props.tags ?? []), [props.tags])
  const filters = props.filters ?? []
  const navigateScope = props.onNavigateScope ?? ((next: TaskScope) => props.onNavigate(next.kind === 'smart' ? next.view : 'all', next.kind === 'list' ? next.listId : null))
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [sectionCollapsed, setSectionCollapsed] = useState<Record<'lists' | 'tags' | 'filters', boolean>>({ lists: false, tags: false, filters: false })
  const [archivedListsCollapsed, setArchivedListsCollapsed] = useState(true)
  const [hoveredHeading, setHoveredHeading] = useState<'lists' | 'tags' | 'filters' | null>(null)
  const [creatingTagParentId, setCreatingTagParentId] = useState<string | null | undefined>(undefined)
  const [editingTag, setEditingTag] = useState<TagDTO | null>(null)
  const [mergingTag, setMergingTag] = useState<TagDTO | null>(null)
  const [hoveredTagId, setHoveredTagId] = useState<string | null>(null)
  const [hoveredFilterId, setHoveredFilterId] = useState<string | null>(null)
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const [folderRename, setFolderRename] = useState('')
  const [folderRenameError, setFolderRenameError] = useState<string | null>(null)
  const [pendingFolderPair, setPendingFolderPair] = useState<{ source: ListDTO; target: ListDTO } | null>(null)
  const [pairFolderName, setPairFolderName] = useState('新文件夹')
  const [pairFolderError, setPairFolderError] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [contextPoint, setContextPoint] = useState<{ menuId: string; x: number; y: number } | null>(null)
  const menuTriggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const listHeadingMoreTrigger = useRef<HTMLButtonElement>(null)
  const folderRenameSubmitting = useRef(false)
  const folderRenameCancelled = useRef(false)
  const pairFolderSubmitting = useRef(false)
  const inbox = props.lists.find((list) => list.id === 'inbox')
  const visible = props.smartLists ?? { inbox: 'show', today: 'show', tomorrow: 'hide', next7: 'show', all: 'hide', completed: 'show', abandoned: 'nonempty', trash: 'show' }
  const smartCounts = props.smartCounts ?? { inbox: inbox?.itemCount ?? 0, today: 0, tomorrow: 0, next7: 0, all: 0, completed: 0, abandoned: 0, trash: 0 }
  const countMode = props.countMode ?? (props.showCounts === false ? 'hidden' : 'all')
  const smartCount = (key: SmartListKey) => key === 'inbox' && countMode === 'tasks' ? inbox?.taskCount ?? (inbox?.contentType === 'note' ? 0 : inbox?.itemCount ?? 0) : smartCounts[key]
  const isSmartVisible = (key: SmartListKey) => {
    const value = visible[key]
    const mode = value === true ? 'show' : value === false ? 'hide' : value
    return mode === 'show' || (mode === 'nonempty' && (smartCounts[key] > 0 || (scope.kind === 'smart' && scope.view === key)))
  }
  const navCount = (key: SmartListKey) => countMode === 'hidden' ? undefined : smartCount(key)
  const customLists = props.lists.filter((list) => !list.system && !list.archivedAt)
  const archivedLists = (props.archivedLists ?? []).filter((list) => !list.system && list.archivedAt)
  const ungrouped = customLists.filter((list) => !list.folderId)
  const folders = useMemo(() => props.folders.map((folder) => ({ ...folder, lists: customLists.filter((list) => list.folderId === folder.id) })), [props.folders, customLists])
  const pinnedShortcuts: PinnedShortcutItem[] = [
    ...customLists.filter((list) => list.pinned).map((list) => ({
      key: `pinned:list:${list.id}`,
      label: list.name,
      icon: <ListIcon icon={list.icon} color={props.showListColors === false ? undefined : list.color} className={props.showListColors === false ? 'list-color-hidden' : ''} decorative />,
      active: scope.kind === 'list' && scope.listId === list.id,
      onNavigate: () => navigateScope({ kind: 'list', listId: list.id }),
      onUnpin: props.onPinList ? () => props.onPinList!(list, false) : undefined
    })),
    ...tags.filter((tag) => tag.pinned).map((tag) => ({
      key: `pinned:tag:${tag.id}`,
      label: tag.name,
      icon: <TagIcon tag={tag} className="sidebar-tag-icon" size={17} />,
      active: scope.kind === 'tag' && scope.tagId === tag.id,
      onNavigate: () => navigateScope({ kind: 'tag', tagId: tag.id }),
      onUnpin: props.onToggleTagPinned ? () => props.onToggleTagPinned!(tag, false) : undefined
    })),
    ...filters.filter((filter) => filter.pinned).map((filter) => ({
      key: `pinned:filter:${filter.id}`,
      label: filter.name,
      icon: <Filter size={17} aria-hidden="true" />,
      active: scope.kind === 'filter' && scope.filterId === filter.id,
      onNavigate: () => navigateScope({ kind: 'filter', filterId: filter.id }),
      onUnpin: props.onToggleFilterPinned ? () => props.onToggleFilterPinned!(filter, false) : undefined
    }))
  ]

  useEffect(() => {
    if (!menuId) return
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest('[data-sidebar-menu]') && !target.closest('[data-floating-tree^="sidebar-"]')) {
        setMenuId(null)
        setContextPoint(null)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [menuId])

  const startFolderRename = (folder: FolderDTO) => {
    folderRenameCancelled.current = false
    setMenuId(null)
    setRenamingFolderId(folder.id)
    setFolderRename(folder.name)
    setFolderRenameError(null)
  }
  const cancelFolderRename = () => {
    folderRenameCancelled.current = true
    setRenamingFolderId(null)
    setFolderRename('')
    setFolderRenameError(null)
  }
  const submitFolderRename = async (folder: FolderDTO) => {
    if (folderRenameCancelled.current || folderRenameSubmitting.current) return
    const nextName = folderRename.trim()
    if (!nextName) {
      setFolderRenameError('文件夹名称不能为空')
      return
    }
    if (nextName === folder.name) {
      setRenamingFolderId(null)
      setFolderRenameError(null)
      return
    }
    folderRenameSubmitting.current = true
    try {
      await props.onUpdateFolder?.(folder, nextName)
      setRenamingFolderId(null)
      setFolderRename('')
      setFolderRenameError(null)
    } catch {
      setFolderRenameError('重命名文件夹失败，请重试')
    } finally {
      folderRenameSubmitting.current = false
    }
  }
  const submitPairFolder = async () => {
    if (!pendingFolderPair || pairFolderSubmitting.current) return
    const nextName = pairFolderName.trim()
    if (!nextName) {
      setPairFolderError('文件夹名称不能为空')
      return
    }
    pairFolderSubmitting.current = true
    try {
      await props.onCreateFolderFromLists?.(pendingFolderPair.source, pendingFolderPair.target, nextName)
      setPendingFolderPair(null)
      setPairFolderName('新文件夹')
      setPairFolderError(null)
    } catch {
      setPairFolderError('创建文件夹失败，请重试')
    } finally {
      pairFolderSubmitting.current = false
    }
  }
  const draggedList = (event: React.DragEvent) => customLists.find((list) => list.id === event.dataTransfer.getData('application/x-doit-list'))
  const dropInto = (event: React.DragEvent, folderId: string | null, before?: ListDTO) => {
    event.preventDefault()
    const source = draggedList(event)
    if (source) void props.onMoveList?.(source, folderId, before)
  }

  return (
    <aside className="sidebar" aria-label="任务导航">
      <nav className="sidebar-scroll">
        {pinnedShortcuts.length > 0 && <div className="pinned-shortcuts" role="group" aria-label="置顶快捷入口">
          {pinnedShortcuts.map((item) => <PinnedShortcutButton key={item.key} item={item} menuOpen={menuId === item.key} contextPoint={contextPoint?.menuId === item.key ? contextPoint : null} onOpenMenu={(point) => { setContextPoint({ menuId: item.key, ...point }); setMenuId(item.key) }} onCloseMenu={() => { setMenuId(null); setContextPoint(null) }} />)}
        </div>}
        <div className="nav-section">
          {isSmartVisible('all') && <NavButton active={scope.kind === 'smart' && scope.view === 'all'} onClick={() => props.onNavigate('all')} icon={<Briefcase size={18} />} label="任务" count={navCount('all')} />}
          {smartItems.filter(({ id }) => isSmartVisible(id)).map(({ id, label, glyph }) => <NavButton key={id} active={scope.kind === 'smart' && scope.view === id} onClick={() => props.onNavigate(id)} icon={<TickTickSmartListGlyph name={glyph} />} label={label} count={navCount(id)} />)}
          {isSmartVisible('inbox') && <NavButton active={scope.kind === 'smart' && scope.view === 'inbox'} onClick={() => props.onNavigate('inbox')} icon={<ListIcon icon="inbox" decorative />} label="收集箱" count={navCount('inbox')} />}
        </div>

        <div className="sidebar-heading sidebar-section-heading" role="group" aria-label="清单" data-sidebar-menu data-hovered={hoveredHeading === 'lists' || menuId?.startsWith('heading:lists:') ? 'true' : undefined} onPointerEnter={() => setHoveredHeading('lists')} onPointerLeave={() => setHoveredHeading((value) => value === 'lists' ? null : value)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropInto(event, null)}>
          <div className="sidebar-heading-label"><button type="button" className="sidebar-heading-toggle" aria-label={`${sectionCollapsed.lists ? '展开' : '折叠'}清单`} aria-expanded={!sectionCollapsed.lists} onClick={() => setSectionCollapsed((state) => ({ ...state, lists: !state.lists }))}>{sectionCollapsed.lists ? <ChevronRight size={14} /> : <ChevronDown size={14} />}</button><span>清单</span></div>
          <div className="sidebar-heading-actions"><button ref={listHeadingMoreTrigger} type="button" onClick={() => setMenuId((value) => value === 'heading:lists:more' ? null : 'heading:lists:more')} aria-label="管理清单" aria-expanded={menuId === 'heading:lists:more'}><MoreHorizontal size={16} /></button><button type="button" onClick={() => props.onAddList()} aria-label="添加清单"><Plus size={18} /></button></div>
          {menuId === 'heading:lists:more' && <FloatingMenu anchor={listHeadingMoreTrigger.current} treeId="sidebar-heading-lists-more" className="list-menu sidebar-list-menu" label="管理清单菜单" onClose={() => setMenuId(null)}><button role="menuitem" onClick={() => { setSectionCollapsed((state) => ({ ...state, lists: true })); setMenuId(null) }}>折叠全部</button><button role="menuitem" onClick={() => { setSectionCollapsed((state) => ({ ...state, lists: false })); setMenuId(null) }}>展开全部</button></FloatingMenu>}
        </div>
        {pendingFolderPair && <>
          <div className="inline-creator folder-pair-creator">
            <input autoFocus value={pairFolderName} onChange={(event) => { setPairFolderName(event.target.value); setPairFolderError(null) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void submitPairFolder() } else if (event.key === 'Escape') { setPendingFolderPair(null); setPairFolderError(null) } }} aria-label={`为“${pendingFolderPair.source.name}”和“${pendingFolderPair.target.name}”创建文件夹`} />
            <button onClick={() => void submitPairFolder()} aria-label="创建文件夹"><Check size={15} /></button>
            <button onClick={() => { setPendingFolderPair(null); setPairFolderError(null) }} aria-label="取消创建文件夹"><X size={15} /></button>
          </div>
          {pairFolderError && <p className="sidebar-inline-error" role="alert">{pairFolderError}</p>}
        </>}

        {!sectionCollapsed.lists && <>
        {ungrouped.map((list) => <ListNavRow key={list.id} {...listRowProps(list, false)} />)}
        {folders.map((folder) => (
          <div className="folder-group" key={folder.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
            const sourceFolderId = event.dataTransfer.getData('application/x-doit-folder')
            if (sourceFolderId && sourceFolderId !== folder.id) {
              event.preventDefault()
              const ids = props.folders.filter((item) => item.id !== sourceFolderId).map((item) => item.id)
              ids.splice(ids.indexOf(folder.id), 0, sourceFolderId)
              void props.onReorderFolders?.(ids)
            } else dropInto(event, folder.id)
          }}>
            <div draggable={renamingFolderId !== folder.id} onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('application/x-doit-folder', folder.id) }} className={`folder-heading${scope.kind === 'folder' && scope.folderId === folder.id ? ' active' : ''}`}>
              <button className="folder-toggle" onClick={() => setCollapsed((state) => ({ ...state, [folder.id]: !state[folder.id] }))} aria-label={`${collapsed[folder.id] ? '展开' : '折叠'}${folder.name}`} aria-expanded={!collapsed[folder.id]}>{collapsed[folder.id] ? <ChevronRight size={15} /> : <ChevronDown size={15} />}</button>
              {renamingFolderId === folder.id
                ? <input className="folder-name-input" autoFocus value={folderRename} onChange={(event) => { setFolderRename(event.target.value); setFolderRenameError(null) }} onBlur={() => void submitFolderRename(folder)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void submitFolderRename(folder) } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelFolderRename() } }} aria-label={`文件夹名称：${folder.name}`} aria-invalid={Boolean(folderRenameError)} />
                : <button className="folder-name" onClick={() => navigateScope({ kind: 'folder', folderId: folder.id })}>{folder.name}</button>}
              <button ref={(node) => { menuTriggers.current[`folder:${folder.id}`] = node }} className="list-more" onClick={() => setMenuId((value) => value === `folder:${folder.id}` ? null : `folder:${folder.id}`)} aria-label={`管理文件夹：${folder.name}`}><MoreHorizontal size={15} /></button>
              {menuId === `folder:${folder.id}` && <FloatingMenu anchor={menuTriggers.current[`folder:${folder.id}`]} treeId={`sidebar-folder:${folder.id}`} className="list-menu sidebar-list-menu" label={`文件夹菜单：${folder.name}`} onClose={() => { setMenuId(null); requestAnimationFrame(() => menuTriggers.current[`folder:${folder.id}`]?.focus()) }}><button role="menuitem" onClick={() => startFolderRename(folder)}>重命名</button><button role="menuitem" onClick={() => { setMenuId(null); props.onAddList(folder.id) }}>添加清单</button><button role="menuitem" className="danger" onClick={() => { setMenuId(null); void (async () => { if (await confirmAction({ title: '解散文件夹', message: `解散“${folder.name}”后，其中的清单会保留并移到清单根目录。`, confirmLabel: '解散', tone: 'danger' })) await props.onDissolveFolder?.(folder) })() }}>解散文件夹</button></FloatingMenu>}
            </div>
            {renamingFolderId === folder.id && folderRenameError && <p className="sidebar-inline-error" role="alert">{folderRenameError}</p>}
            {!collapsed[folder.id] && folder.lists.map((list) => <ListNavRow key={list.id} {...listRowProps(list, true)} />)}
          </div>
        ))}
        </>}
        {archivedLists.length > 0 && <div className="sidebar-archived-lists">
          <button type="button" className="sidebar-archived-heading" aria-label={`已归档清单（${archivedLists.length}）`} aria-expanded={!archivedListsCollapsed} onClick={() => setArchivedListsCollapsed((value) => !value)}>{archivedListsCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<span>已归档清单（{archivedLists.length}）</span></button>
          {!archivedListsCollapsed && archivedLists.map((list) => <ListNavRow key={list.id} {...listRowProps(list, false, true)} />)}
        </div>}

        {props.showTags !== false && <>
          <div className="sidebar-heading sidebar-section-heading" role="group" aria-label="标签" data-sidebar-menu data-hovered={hoveredHeading === 'tags' || menuId?.startsWith('heading:tags:') ? 'true' : undefined} onPointerEnter={() => setHoveredHeading('tags')} onPointerLeave={() => setHoveredHeading((value) => value === 'tags' ? null : value)}>
            <div className="sidebar-heading-label"><button type="button" className="sidebar-heading-toggle" aria-label={`${sectionCollapsed.tags ? '展开' : '折叠'}标签`} aria-expanded={!sectionCollapsed.tags} onClick={() => setSectionCollapsed((state) => ({ ...state, tags: !state.tags }))}>{sectionCollapsed.tags ? <ChevronRight size={14} /> : <ChevronDown size={14} />}</button><span>标签</span></div>
            <div className="sidebar-heading-actions"><button type="button" onClick={() => { setCreatingTagParentId(null); setSectionCollapsed((state) => ({ ...state, tags: false })) }} aria-label="新建标签"><Plus size={18} /></button></div>
          </div>
          {creatingTagParentId !== undefined && props.onCreateTag && <TagCreateDialog tags={tags} initialParentTagId={creatingTagParentId} onCreate={props.onCreateTag} onClose={() => setCreatingTagParentId(undefined)} />}
          {editingTag && props.onUpdateTag && <TagCreateDialog tags={tags} tag={editingTag} onUpdate={props.onUpdateTag} onClose={() => setEditingTag(null)} />}
          {mergingTag && props.onMergeTag && <TagMergeDialog source={mergingTag} tags={tags} onMerge={async (target) => { await props.onMergeTag!(mergingTag, target) }} onClose={() => setMergingTag(null)} />}
          {!sectionCollapsed.tags && tags.map((tag) => { const rowMenuId = `tag:${tag.id}`; return <TagNavRow key={tag.id} tag={tag} active={scope.kind === 'tag' && scope.tagId === tag.id} hovered={hoveredTagId === tag.id} menuOpen={menuId === rowMenuId} contextPoint={contextPoint?.menuId === rowMenuId ? contextPoint : null} onHoverChange={(hovered) => setHoveredTagId(hovered ? tag.id : (current) => current === tag.id ? null : current)} onNavigate={() => navigateScope({ kind: 'tag', tagId: tag.id })} onToggleMenu={() => { setContextPoint(null); setMenuId((value) => value === rowMenuId ? null : rowMenuId) }} onOpenContextMenu={(point) => { setContextPoint({ menuId: rowMenuId, ...point }); setMenuId(rowMenuId) }} onCloseMenu={() => { setMenuId(null); setContextPoint(null) }} onEdit={() => { setMenuId(null); setEditingTag(tag) }} onTogglePin={() => { setMenuId(null); void props.onToggleTagPinned?.(tag, !tag.pinned) }} onCreateChild={() => { setMenuId(null); setCreatingTagParentId(tag.id); setSectionCollapsed((state) => ({ ...state, tags: false })) }} onMerge={() => { setMenuId(null); setMergingTag(tag) }} canMerge={Boolean(props.onMergeTag && tags.some((target) => target.id !== tag.id))} onOpenWindow={props.onOpenTagWindow ? () => props.onOpenTagWindow!(tag) : undefined} onRemove={() => { setMenuId(null); void (async () => { if (await confirmAction({ title: '删除标签', message: `删除“${tag.name}”后，任务上的该标签也会被移除。`, confirmLabel: '删除', tone: 'danger' })) await props.onRemoveTag?.(tag) })() }} /> })}
        </>}
        {props.showFilters !== false && <>
          <div className="sidebar-heading sidebar-section-heading" role="group" aria-label="过滤器" data-sidebar-menu data-hovered={hoveredHeading === 'filters' || menuId?.startsWith('heading:filters:') ? 'true' : undefined} onPointerEnter={() => setHoveredHeading('filters')} onPointerLeave={() => setHoveredHeading((value) => value === 'filters' ? null : value)}>
            <div className="sidebar-heading-label"><button type="button" className="sidebar-heading-toggle" aria-label={`${sectionCollapsed.filters ? '展开' : '折叠'}过滤器`} aria-expanded={!sectionCollapsed.filters} onClick={() => setSectionCollapsed((state) => ({ ...state, filters: !state.filters }))}>{sectionCollapsed.filters ? <ChevronRight size={14} /> : <ChevronDown size={14} />}</button><span>过滤器</span></div>
            <div className="sidebar-heading-actions"><button type="button" onClick={props.onCreateFilter} aria-label="新建过滤器"><Plus size={18} /></button></div>
          </div>
          {!sectionCollapsed.filters && filters.map((filter) => { const rowMenuId = `filter:${filter.id}`; return <FilterNavRow key={filter.id} filter={filter} active={scope.kind === 'filter' && scope.filterId === filter.id} hovered={hoveredFilterId === filter.id} menuOpen={menuId === rowMenuId} contextPoint={contextPoint?.menuId === rowMenuId ? contextPoint : null} onHoverChange={(hovered) => setHoveredFilterId(hovered ? filter.id : (current) => current === filter.id ? null : current)} onNavigate={() => navigateScope({ kind: 'filter', filterId: filter.id })} onToggleMenu={() => { setContextPoint(null); setMenuId((value) => value === rowMenuId ? null : rowMenuId) }} onOpenContextMenu={(point) => { setContextPoint({ menuId: rowMenuId, ...point }); setMenuId(rowMenuId) }} onCloseMenu={() => { setMenuId(null); setContextPoint(null) }} onEdit={() => { setMenuId(null); props.onEditFilter?.(filter) }} onTogglePin={() => { setMenuId(null); void props.onToggleFilterPinned?.(filter, !filter.pinned) }} onDuplicate={props.onDuplicateFilter ? () => props.onDuplicateFilter!(filter) : undefined} onOpenWindow={props.onOpenFilterWindow ? () => props.onOpenFilterWindow!(filter) : undefined} onRemove={() => { setMenuId(null); void (async () => { if (await confirmAction({ title: '删除过滤器', message: `删除“${filter.name}”不会删除其中匹配的任务。`, confirmLabel: '删除', tone: 'danger' })) await props.onRemoveFilter?.(filter) })() }} /> })}
        </>}
        <div className="sidebar-footer" role="group" aria-label="任务归档">
          {isSmartVisible('completed') && <NavButton active={scope.kind === 'smart' && scope.view === 'completed'} onClick={() => props.onNavigate('completed')} icon={<CheckCircle2 size={18} />} label="已完成" count={navCount('completed')} />}
          {isSmartVisible('abandoned') && <NavButton active={scope.kind === 'smart' && scope.view === 'abandoned'} onClick={() => props.onNavigate('abandoned')} icon={<Ban size={18} />} label="不会做" count={navCount('abandoned')} />}
          {isSmartVisible('trash') && <NavButton active={scope.kind === 'smart' && scope.view === 'trash'} onClick={() => props.onNavigate('trash')} icon={<Trash2 size={18} />} label="回收站" count={navCount('trash')} />}
        </div>
      </nav>
      {confirmDialog}
    </aside>
  )

  function listRowProps(list: ListDTO, inset: boolean, archived = false) {
    return {
      list: { ...list, itemCount: countMode === 'hidden' ? 0 : countMode === 'tasks' ? list.taskCount ?? (list.contentType === 'note' ? 0 : list.itemCount) : list.itemCount }, inset, archived, active: !archived && scope.kind === 'list' && scope.listId === list.id,
      showListColors: props.showListColors !== false,
      menuOpen: menuId === list.id,
      contextPoint: contextPoint?.menuId === list.id ? { x: contextPoint.x, y: contextPoint.y } : null,
      triggerRef: (node: HTMLButtonElement | null) => { menuTriggers.current[list.id] = node },
      onNavigate: () => { if (!archived) navigateScope({ kind: 'list', listId: list.id }) },
      onToggleMenu: () => { setContextPoint(null); setMenuId((value) => value === list.id ? null : list.id) },
      onOpenContextMenu: (point: { x: number; y: number }) => { setContextPoint({ menuId: list.id, ...point }); setMenuId(list.id) },
      onCloseMenu: () => { setMenuId(null); setContextPoint(null); requestAnimationFrame(() => menuTriggers.current[list.id]?.focus()) },
      onEdit: () => { setMenuId(null); props.onEditList(list) },
      onRemove: () => { setMenuId(null); props.onRemoveList(list) },
      onPin: !archived && props.onPinList ? () => props.onPinList!(list, !list.pinned) : undefined,
      onDuplicate: !archived && props.onDuplicateList ? () => props.onDuplicateList!(list) : undefined,
      onShare: props.onShareList ? () => props.onShareList!(list) : undefined,
      onOpenWindow: props.onOpenListWindow ? () => props.onOpenListWindow!(list) : undefined,
      onArchive: !archived && props.onArchiveList ? () => props.onArchiveList!(list) : undefined,
      onRestore: archived && props.onRestoreList ? () => props.onRestoreList!(list) : undefined,
      onDragStart: (event: React.DragEvent) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('application/x-doit-list', list.id) },
      onDrop: (event: React.DragEvent) => {
        event.preventDefault(); event.stopPropagation()
        const source = draggedList(event)
        if (!source || source.id === list.id) return
        if (!source.folderId && !list.folderId) {
          setPendingFolderPair({ source, target: list })
          setPairFolderName('新文件夹')
          setPairFolderError(null)
        }
        else void props.onMoveList?.(source, list.folderId, list)
      }
    }
  }
}

function PinnedShortcutButton({ item, menuOpen, contextPoint, onOpenMenu, onCloseMenu }: {
  item: PinnedShortcutItem; menuOpen: boolean; contextPoint: { x: number; y: number } | null; onOpenMenu: (point: { x: number; y: number }) => void; onCloseMenu: () => void
}) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const openKeyboardMenu = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu')) return
    event.preventDefault()
    const bounds = event.currentTarget.getBoundingClientRect()
    onOpenMenu({ x: bounds.left + bounds.width / 2, y: bounds.bottom })
  }
  return <div className="pinned-shortcut-shell" data-sidebar-menu>
    <button ref={buttonRef} type="button" className={`pinned-shortcut${item.active ? ' active' : ''}`} aria-current={item.active ? 'page' : undefined} aria-haspopup="menu" aria-expanded={menuOpen} title={item.label} onClick={item.onNavigate} onContextMenu={(event) => { event.preventDefault(); onOpenMenu({ x: event.clientX, y: event.clientY }) }} onKeyDown={openKeyboardMenu}>
      <span className="pinned-shortcut-icon" aria-hidden="true">{item.icon}</span><span className="pinned-shortcut-label">{item.label}</span>
    </button>
    {menuOpen && <FloatingMenu anchor={buttonRef.current} anchorPoint={contextPoint} anchorPointPlacement="below-point" treeId={`sidebar-${item.key}`} className="tag-menu pinned-shortcut-menu" label={`置顶项菜单：${item.label}`} onClose={onCloseMenu}><button type="button" role="menuitem" disabled={!item.onUnpin} onClick={() => { onCloseMenu(); if (item.onUnpin) void Promise.resolve(item.onUnpin()).catch(() => undefined) }}>取消置顶</button></FloatingMenu>}
  </div>
}

function TickTickSmartListGlyph({ name }: { name: 'today' | 'tomorrow' | 'next7' }) {
  if (name === 'tomorrow') return <Sunrise size={18} />
  const now = new Date()
  const label = name === 'today'
    ? String(now.getDate())
    : new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(now).slice(0, 2)
  return (
    <svg data-ticktick-smart-glyph={name} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.8" y="3.7" width="18.4" height="17.5" rx="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M2.8 9.2h18.4M7.5 2.6v3.6M16.5 2.6v3.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <text x="12" y="17.1" fill="currentColor" fontSize={name === 'today' ? '7.2' : '6.2'} fontWeight="650" textAnchor="middle">{label}</text>
    </svg>
  )
}

function ListNavRow({ list, active, inset, archived, menuOpen, contextPoint, showListColors, triggerRef, onNavigate, onToggleMenu, onOpenContextMenu, onCloseMenu, onEdit, onRemove, onPin, onDuplicate, onShare, onOpenWindow, onArchive, onRestore, onDragStart, onDrop }: {
  list: ListDTO; active: boolean; inset: boolean; archived: boolean; menuOpen: boolean; contextPoint: { x: number; y: number } | null; showListColors: boolean; triggerRef: (node: HTMLButtonElement | null) => void; onNavigate: () => void; onToggleMenu: () => void; onOpenContextMenu: (point: { x: number; y: number }) => void; onCloseMenu: () => void; onEdit: () => void; onRemove: () => void; onPin?: () => void | Promise<void>; onDuplicate?: () => void | Promise<void>; onShare?: () => void | Promise<void>; onOpenWindow?: () => void | Promise<void>; onArchive?: () => void | Promise<void>; onRestore?: () => void | Promise<void>; onDragStart: (event: React.DragEvent) => void; onDrop: (event: React.DragEvent) => void
}) {
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const run = (action?: () => void | Promise<void>) => {
    if (!action) return
    void Promise.resolve(action()).finally(onCloseMenu)
  }
  return <div className={`list-nav-row${active ? ' active' : ''}${inset ? ' inset' : ''}${archived ? ' archived' : ''}`} draggable={!archived} onContextMenu={(event) => { event.preventDefault(); onOpenContextMenu({ x: event.clientX, y: event.clientY }) }} onDragStart={onDragStart} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} data-sidebar-menu>
    <button className="list-nav-main" onClick={onNavigate} disabled={archived} aria-current={active ? 'page' : undefined}><ListIcon icon={list.icon} color={showListColors ? list.color : undefined} className={showListColors ? '' : 'list-color-hidden'} decorative /><span className="nav-label">{list.name}</span>{list.itemCount > 0 && <span className="nav-count">{list.itemCount}</span>}</button>
    <button ref={(node) => { menuTriggerRef.current = node; triggerRef(node) }} className="list-more" onClick={onToggleMenu} aria-label={`管理清单：${list.name}`} aria-haspopup="menu" aria-expanded={menuOpen}><MoreHorizontal size={16} /></button>
    {menuOpen && <FloatingMenu anchor={menuTriggerRef.current} anchorPoint={contextPoint} anchorPointPlacement="below-point" treeId={`sidebar-list:${list.id}`} className="list-menu sidebar-list-menu list-context-menu" label={`清单菜单：${list.name}`} onClose={onCloseMenu}>
      {!archived && <><button role="menuitem" onClick={onEdit}>编辑</button>
      <button role="menuitem" disabled={!onPin} onClick={() => run(onPin)}>{list.pinned ? '取消置顶' : '置顶'}</button>
      <button role="menuitem" disabled={!onDuplicate} onClick={() => run(onDuplicate)}>复制</button>
      <button role="menuitem" disabled={!onShare} onClick={() => run(onShare)}>共享</button>
      <button role="menuitem" disabled={!onOpenWindow} onClick={() => run(onOpenWindow)}>打开新窗口</button>
      <button role="menuitem" disabled={!onArchive} onClick={() => run(onArchive)}>归档</button></>}
      {archived && <button role="menuitem" disabled={!onRestore} onClick={() => run(onRestore)}>恢复</button>}
      <button role="menuitem" className="danger" onClick={onRemove}>删除</button>
    </FloatingMenu>}
  </div>
}

function NavButton({ active, icon, label, count, trailing, onClick }: { active: boolean; icon: React.ReactNode; label: string; count?: number; trailing?: React.ReactNode; onClick: () => void }) {
  return <button className={`nav-item${active ? ' active' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}><span className="nav-icon" aria-hidden="true">{icon}</span><span className="nav-label">{label}</span>{trailing}{count !== undefined && count > 0 && <span className="nav-count">{count}</span>}</button>
}

function TagNavRow({ tag, active, hovered, menuOpen, contextPoint, onHoverChange, onNavigate, onToggleMenu, onOpenContextMenu, onCloseMenu, onEdit, onTogglePin, onCreateChild, onMerge, canMerge, onOpenWindow, onRemove }: {
  tag: TagDTO; active: boolean; hovered: boolean; menuOpen: boolean; contextPoint: { x: number; y: number } | null; onHoverChange: (hovered: boolean) => void; onNavigate: () => void; onToggleMenu: () => void; onOpenContextMenu: (point: { x: number; y: number }) => void; onCloseMenu: () => void; onEdit: () => void; onTogglePin: () => void; onCreateChild: () => void; onMerge: () => void; canMerge: boolean; onOpenWindow?: () => void | Promise<void>; onRemove: () => void
}) {
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  return <div className={`tag-nav-row${active ? ' active' : ''}${tag.parentTagId ? ' inset' : ''}`} data-sidebar-menu data-hovered={hovered || menuOpen ? 'true' : undefined} onPointerEnter={() => onHoverChange(true)} onPointerLeave={() => onHoverChange(false)} onContextMenu={(event) => { event.preventDefault(); onOpenContextMenu({ x: event.clientX, y: event.clientY }) }}>
    <button className="tag-nav-main" onClick={onNavigate} aria-current={active ? 'page' : undefined}><TagIcon tag={tag} className="sidebar-tag-icon" size={16} /><span className="nav-label">{tag.name}</span><span className="sidebar-tag-dot" style={{ backgroundColor: tag.color }} /></button>
    <button ref={menuTriggerRef} className="tag-more" type="button" aria-label={`管理标签：${tag.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={onToggleMenu}><MoreHorizontal size={16} /></button>
    {menuOpen && <FloatingMenu anchor={menuTriggerRef.current} anchorPoint={contextPoint} anchorPointPlacement="below-point" placement="right-start" treeId={`sidebar-tag:${tag.id}`} className={`tag-menu${contextPoint ? ' list-context-menu' : ''}`} label={`标签菜单：${tag.name}`} onClose={onCloseMenu}><button type="button" role="menuitem" onClick={onEdit}>编辑</button><button type="button" role="menuitem" onClick={onTogglePin}>{tag.pinned ? '取消置顶' : '置顶'}</button><button type="button" role="menuitem" onClick={onCreateChild}>添加子标签</button><button type="button" role="menuitem" disabled={!canMerge} onClick={onMerge}>合并标签到...</button><button type="button" role="menuitem" disabled={!onOpenWindow} onClick={() => { if (onOpenWindow) void Promise.resolve(onOpenWindow()).finally(onCloseMenu) }}>打开新窗口</button><button type="button" role="menuitem" className="danger" onClick={onRemove}>删除</button></FloatingMenu>}
  </div>
}

function FilterNavRow({ filter, active, hovered, menuOpen, contextPoint, onHoverChange, onNavigate, onToggleMenu, onOpenContextMenu, onCloseMenu, onEdit, onTogglePin, onDuplicate, onOpenWindow, onRemove }: {
  filter: FilterDTO; active: boolean; hovered: boolean; menuOpen: boolean; contextPoint: { x: number; y: number } | null; onHoverChange: (hovered: boolean) => void; onNavigate: () => void; onToggleMenu: () => void; onOpenContextMenu: (point: { x: number; y: number }) => void; onCloseMenu: () => void; onEdit: () => void; onTogglePin: () => void; onDuplicate?: () => void | Promise<void>; onOpenWindow?: () => void | Promise<void>; onRemove: () => void
}) {
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const run = (action?: () => void | Promise<void>) => {
    if (!action) return
    void Promise.resolve(action()).finally(onCloseMenu)
  }
  return <div className={`tag-nav-row filter-nav-row${active ? ' active' : ''}`} data-sidebar-menu data-hovered={hovered || menuOpen ? 'true' : undefined} onPointerEnter={() => onHoverChange(true)} onPointerLeave={() => onHoverChange(false)} onContextMenu={(event) => { event.preventDefault(); onOpenContextMenu({ x: event.clientX, y: event.clientY }) }}>
    <button className="tag-nav-main" onClick={onNavigate} aria-current={active ? 'page' : undefined}><Filter size={16} aria-hidden="true" /><span className="nav-label">{filter.name}</span></button>
    <button ref={menuTriggerRef} className="tag-more" type="button" aria-label={`管理过滤器：${filter.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={onToggleMenu}><MoreHorizontal size={16} /></button>
    {menuOpen && <FloatingMenu anchor={menuTriggerRef.current} anchorPoint={contextPoint} anchorPointPlacement="below-point" placement="right-start" treeId={`sidebar-filter:${filter.id}`} className={`tag-menu${contextPoint ? ' list-context-menu' : ''}`} label={`过滤器菜单：${filter.name}`} onClose={onCloseMenu}><button type="button" role="menuitem" onClick={onEdit}>编辑</button><button type="button" role="menuitem" onClick={onTogglePin}>{filter.pinned ? '取消置顶' : '置顶'}</button><button type="button" role="menuitem" disabled={!onDuplicate} onClick={() => run(onDuplicate)}>复制</button><button type="button" role="menuitem" disabled={!onOpenWindow} onClick={() => run(onOpenWindow)}>打开新窗口</button><button type="button" role="menuitem" className="danger" onClick={onRemove}>删除</button></FloatingMenu>}
  </div>
}
