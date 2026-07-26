import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, GripVertical, MoreHorizontal, MoveRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { CreateTaskInput, DateDisplayMode, GroupMode, ListDTO, RelocateTaskInput, SectionDTO, SettingsDTO, TagDTO, TaskDTO, TaskPatchInput, TaskScope } from '../../shared/types'
import { addCalendarDays } from '../../shared/zonedDate'
import { formatTaskDate } from '../api'
import { groupSmartTimeTasks, groupTasks, smartTaskTimeGroup, type TaskGroup } from '../taskGrouping'
import { buildAllDayPatch, buildDateShortcutPatch, clearTaskDatePatch, todayDateKey } from '../taskDates'
import { useConfirmDialog } from './ConfirmDialog'
import FloatingMenu from './FloatingMenu'
import ListIcon from './ListIcon'
import TaskViewActionsMenu, { contextMenuState, type TaskViewMenuState } from './TaskViewActionsMenu'

interface Props {
  title: string
  listId?: string | null
  scope?: TaskScope
  tasks: TaskDTO[]
  lists?: ListDTO[]
  sections?: SectionDTO[]
  tags?: TagDTO[]
  settings?: SettingsDTO
  groupMode?: GroupMode
  dateDisplayMode?: DateDisplayMode
  loading: boolean
  addSectionSignal?: number
  onActivateCustomGrouping?: () => Promise<void>
  onSelect: (id: string) => void
  defaultTaskDate?: string | null
  onCreateTask: (input: CreateTaskInput) => Promise<unknown>
  onCreateFromTemplate?: (templateId: string, overrides: Partial<CreateTaskInput>) => Promise<unknown>
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onRelocate?: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<void>
  weekStartsOn?: 0 | 1
  timeZone?: string
  onToggleCompletion?: (task: TaskDTO) => Promise<unknown>
  onAbandonTask?: (task: TaskDTO) => Promise<unknown>
  onSkipTaskOccurrence?: (task: TaskDTO, occurrenceKey: string) => Promise<unknown>
  onRestoreTask?: (task: TaskDTO) => Promise<unknown>
  onRemoveTask?: (task: TaskDTO) => Promise<unknown>
  onOpenSubtask?: (task: TaskDTO) => void
  onStartTaskFocus?: (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => Promise<unknown>
  onDuplicateTask?: (task: TaskDTO) => Promise<unknown>
  onCopyTaskLink?: (task: TaskDTO) => Promise<unknown>
  onOpenTaskStickyNote?: (task: TaskDTO) => Promise<unknown>
  onConvertTaskToNote?: (task: TaskDTO) => Promise<unknown>
  onCreateTag?: (name: string) => Promise<TagDTO>
  onCreateSection?: (name: string) => Promise<SectionDTO | void>
  onUpdateSection?: (section: SectionDTO, name: string) => Promise<void>
  onMoveSection?: (section: SectionDTO, targetListId: string) => Promise<void>
  onRemoveSection?: (section: SectionDTO) => Promise<void>
  onReorderSections?: (ids: string[]) => Promise<void>
  onRefresh: () => Promise<void>
}

export default function BoardView({ title, listId = null, scope, tasks, lists = [], sections = [], tags = [], settings, groupMode = 'none', dateDisplayMode = 'task-time', loading, addSectionSignal = 0, onActivateCustomGrouping, onSelect, defaultTaskDate, onCreateTask, onUpdate, onRelocate = async () => undefined, weekStartsOn = 0, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, onToggleCompletion, onAbandonTask, onSkipTaskOccurrence, onRestoreTask, onRemoveTask, onOpenSubtask, onStartTaskFocus, onDuplicateTask, onCopyTaskLink, onOpenTaskStickyNote, onConvertTaskToNote, onCreateTag, onCreateSection, onUpdateSection, onMoveSection, onRemoveSection, onReorderSections, onRefresh }: Props) {
  const [menuState, setMenuState] = useState<TaskViewMenuState | null>(null)
  const [creatingAt, setCreatingAt] = useState<number | null>(null)
  const [postponingOverdue, setPostponingOverdue] = useState(false)
  const handledCreateSignal = useRef(addSectionSignal)
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor))
  const activeList = listId ? lists.find((list) => list.id === listId) ?? null : null
  const editableSections = Boolean(listId && onCreateSection && onUpdateSection && onMoveSection && onRemoveSection && onReorderSections)
  const smartScope = scope?.kind === 'smart' ? scope : null
  const columnGroupMode: GroupMode = smartScope ? (groupMode === 'custom' || groupMode === 'none' ? 'time' : groupMode) : 'custom'
  const innerGroupMode: GroupMode = smartScope ? 'none' : groupMode === 'custom' ? 'time' : groupMode
  const columns = useMemo(() => {
    if (smartScope) {
      const grouped = columnGroupMode === 'time'
        ? groupSmartTimeTasks(tasks, timeZone)
        : groupTasks(tasks, columnGroupMode, sections, lists, tags, timeZone)
      if (columnGroupMode !== 'time') return grouped.filter((group) => group.tasks.length > 0)
      const availableValues = smartScope.view === 'today' ? new Set(['overdue', 'today']) : null
      return availableValues ? grouped.filter((group) => availableValues.has(group.value ?? '')) : grouped.filter((group) => group.tasks.length > 0)
    }
    if (listId && groupMode !== 'custom') return [{ id: `list:${listId}`, title: activeList?.name ?? title, value: null, tasks }]
    const sectionIds = new Set(sections.map((section) => section.id))
    const result: TaskGroup[] = sections.map((section) => ({ id: `section:${section.id}`, title: section.name, value: section.id, tasks: tasks.filter((task) => task.sectionId === section.id) }))
    const ungrouped = tasks.filter((task) => !task.sectionId || !sectionIds.has(task.sectionId))
    if (result.length === 0 || ungrouped.length > 0) result.push({ id: 'ungrouped', title: '未分组', value: null, tasks: ungrouped })
    return result
  }, [activeList?.name, columnGroupMode, groupMode, listId, lists, sections, smartScope, tags, tasks, timeZone, title])

  const beginCreate = (index: number) => {
    if (!editableSections) return
    setCreatingAt(Math.max(0, Math.min(index, sections.length)))
    if (groupMode !== 'custom') void onActivateCustomGrouping?.()
  }

  useEffect(() => {
    if (handledCreateSignal.current === addSectionSignal) return
    handledCreateSignal.current = addSectionSignal
    if (editableSections) setCreatingAt(sections.length)
  }, [addSectionSignal, editableSections, sections.length])

  const createSectionAt = async (name: string, index: number) => {
    if (!onCreateSection) return
    const created = await onCreateSection(name)
    if (created && onReorderSections) {
      const ids = sections.map((section) => section.id)
      ids.splice(Math.max(0, Math.min(index, ids.length)), 0, created.id)
      await onReorderSections(ids)
    }
    setCreatingAt(null)
  }

  const moveTask = async (task: TaskDTO, column: TaskGroup) => {
    if (smartScope) {
      const patch = boardGroupTaskPatch(columnGroupMode, column.value, task, timeZone)
      if (patch) {
        try { await onUpdate(task.id, patch, task.revision) }
        catch { await onRefresh() }
        return
      }
      if (columnGroupMode === 'list' && column.value && task.listId !== column.value) {
        try { await onRelocate(task, { listId: column.value, ...(task.parentTaskId ? { parentTaskId: null } : {}) }) }
        catch { await onRefresh() }
      }
      return
    }
    if (task.sectionId === column.value) return
    try { await onRelocate(task, { sectionId: column.value, ...(task.parentTaskId ? { parentTaskId: null } : {}) }) }
    catch { await onRefresh() }
  }

  const dragEnd = (event: DragEndEvent) => {
    const task = tasks.find((item) => `board-task:${item.id}` === event.active.id)
    const column = columns.find((item) => `board-column:${item.id}` === event.over?.id)
    if (task && column) void moveTask(task, column)
  }

  const deleteSection = async (section: SectionDTO) => {
    if (!onRemoveSection) return
    const accepted = await confirmAction({ title: '删除分组', message: `删除“${section.name}”后，其中的任务会移到未分组。`, confirmLabel: '删除', tone: 'danger' })
    if (accepted) await onRemoveSection(section)
  }

  const postponeOverdueTasks = async (overdueTasks: TaskDTO[]) => {
    if (!overdueTasks.length || postponingOverdue) return
    setPostponingOverdue(true)
    const patch = buildDateShortcutPatch('today', new Date(), weekStartsOn, timeZone)
    await Promise.allSettled(overdueTasks.filter((task) => task.status === 'active').map((task) => onUpdate(task.id, patch, task.revision)))
    setPostponingOverdue(false)
  }

  return <section className="board-view" aria-labelledby="board-title">
    <header className="list-header board-list-header"><div className="list-header-copy">
      <span className="list-header-mark" aria-hidden="true"><svg data-ticktick-workspace-glyph="board" width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3.5 5.5h17M3.5 12h12M3.5 18.5h17" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" /></svg></span>
      {activeList && !activeList.system && <span className="board-list-header-identity" aria-hidden="true"><ListIcon icon={activeList.icon} color={activeList.color} size={20} decorative /></span>}
      <h1 id="board-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1>
    </div></header>
    {loading ? <div className="board-loading" aria-label="正在加载" /> : <DndContext sensors={sensors} onDragEnd={dragEnd}><div className="board-columns">
      {columns.map((column, index) => {
        const section = column.value ? sections.find((item) => item.id === column.value) ?? null : null
        return <Fragment key={column.id}>
          {creatingAt === index && <BoardSectionComposer onSubmit={(name) => createSectionAt(name, index)} onCancel={() => setCreatingAt(null)} />}
          <BoardColumn
            column={column}
            section={section}
            sectionIndex={section ? sections.findIndex((item) => item.id === section.id) : -1}
            columnGroupMode={columnGroupMode}
            innerGroupMode={innerGroupMode}
            lists={lists}
            sections={sections}
            tags={tags}
            showTaskList={Boolean(smartScope)}
            dateDisplayMode={dateDisplayMode}
            defaultTaskDate={defaultTaskDate}
            timeZone={timeZone}
            editableSections={editableSections}
            currentListId={listId}
            onSelect={onSelect}
            onCreateTask={onCreateTask}
            onRenameSection={onUpdateSection}
            onAddSectionAt={beginCreate}
            onMoveSection={onMoveSection}
            onDeleteSection={deleteSection}
            onOpenMenu={(task, anchor, anchorPoint) => setMenuState(contextMenuState(task, anchor, anchorPoint))}
            onPostponeToToday={smartScope?.view === 'today' && columnGroupMode === 'time' && column.value === 'overdue' && column.tasks.some((task) => task.status === 'active') ? () => void postponeOverdueTasks(column.tasks) : undefined}
            postponingOverdue={postponingOverdue}
          />
        </Fragment>
      })}
      {creatingAt === columns.length && <BoardSectionComposer onSubmit={(name) => createSectionAt(name, sections.length)} onCancel={() => setCreatingAt(null)} />}
      {editableSections && creatingAt === null && <button className="board-add-section" type="button" onClick={() => beginCreate(sections.length)}><Plus size={17} />添加分组</button>}
    </div></DndContext>}
    <TaskViewActionsMenu state={menuState} tasks={tasks} lists={lists} tags={tags} weekStartsOn={weekStartsOn} timeZone={timeZone} focusMinutes={settings?.focus?.focusMinutes ?? 25} onClose={() => setMenuState(null)} onSelect={onSelect} onUpdate={(task, patch) => onUpdate(task.id, patch, task.revision)} onRelocate={onRelocate} onToggleCompletion={onToggleCompletion} onAbandonTask={onAbandonTask} onSkipTaskOccurrence={onSkipTaskOccurrence} onRestoreTask={onRestoreTask} onRemoveTask={onRemoveTask} onOpenSubtask={onOpenSubtask} onStartTaskFocus={onStartTaskFocus} onDuplicateTask={onDuplicateTask} onCopyTaskLink={onCopyTaskLink} onOpenTaskStickyNote={onOpenTaskStickyNote} onConvertTaskToNote={onConvertTaskToNote} onCreateTag={onCreateTag} />
    {confirmDialog}
  </section>
}

function BoardColumn({ column, section, sectionIndex, columnGroupMode, innerGroupMode, lists, sections, tags, showTaskList, dateDisplayMode, defaultTaskDate, timeZone, editableSections, currentListId, onSelect, onCreateTask, onRenameSection, onAddSectionAt, onMoveSection, onDeleteSection, onOpenMenu, onPostponeToToday, postponingOverdue }: {
  column: TaskGroup
  section: SectionDTO | null
  sectionIndex: number
  columnGroupMode: GroupMode
  innerGroupMode: GroupMode
  lists: ListDTO[]
  sections: SectionDTO[]
  tags: TagDTO[]
  showTaskList: boolean
  dateDisplayMode: DateDisplayMode
  defaultTaskDate?: string | null
  timeZone: string
  editableSections: boolean
  currentListId: string | null
  onSelect: (id: string) => void
  onCreateTask: (input: CreateTaskInput) => Promise<unknown>
  onRenameSection?: (section: SectionDTO, name: string) => Promise<void>
  onAddSectionAt: (index: number) => void
  onMoveSection?: (section: SectionDTO, targetListId: string) => Promise<void>
  onDeleteSection: (section: SectionDTO) => Promise<void>
  onOpenMenu: (task: TaskDTO, anchor: HTMLButtonElement, anchorPoint: { x: number; y: number } | null) => void
  onPostponeToToday?: () => void
  postponingOverdue: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `board-column:${column.id}` })
  const [addingGroupId, setAddingGroupId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [renaming, setRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState(section?.name ?? '')
  const activeTasks = column.tasks.filter((task) => task.status === 'active')
  const completedTasks = column.tasks.filter((task) => task.status === 'completed')
  const groups = useMemo(() => {
    if (innerGroupMode === 'none') return [{ id: 'all', title: '', value: null, tasks: activeTasks }]
    return groupTasks(activeTasks, innerGroupMode, sections, lists, tags, timeZone).filter((group) => group.tasks.length > 0)
  }, [activeTasks, innerGroupMode, lists, sections, tags, timeZone])

  useEffect(() => { if (section && !renaming) setRenameDraft(section.name) }, [renaming, section])

  const defaultsFor = (group?: TaskGroup): Partial<CreateTaskInput> => ({
    ...(columnGroupMode === 'custom'
      ? (column.value ? { sectionId: column.value } : {})
      : boardGroupTaskDefaults(columnGroupMode, column.value, defaultTaskDate, timeZone)),
    ...boardGroupTaskDefaults(group ? innerGroupMode : 'none', group?.value ?? null, defaultTaskDate, timeZone)
  })
  const submitTask = async (group?: TaskGroup) => {
    if (!draft.trim() || saving) return
    setSaving(true)
    try { await onCreateTask({ title: draft.trim(), ...defaultsFor(group) }); setDraft(''); setAddingGroupId(null) }
    catch { /* Keep the inline draft available for retry. */ }
    finally { setSaving(false) }
  }
  const startAdding = (key: string) => { setAddingGroupId(key); setDraft(''); setCollapsed((current) => { const next = new Set(current); next.delete(key); return next }) }
  const cancelAdding = () => { setAddingGroupId(null); setDraft('') }
  const commitRename = async () => {
    if (!section || !onRenameSection) return
    const next = renameDraft.trim()
    if (!next || next === section.name) { setRenameDraft(section.name); setRenaming(false); return }
    setSaving(true)
    try { await onRenameSection(section, next); setRenaming(false) }
    catch { /* Keep the inline rename active for retry. */ }
    finally { setSaving(false) }
  }

  return <section ref={setNodeRef} className={`board-column${isOver ? ' over' : ''}`} aria-labelledby={`board-${column.id}`}>
    <header className="board-section-header">
      <div className="board-section-title">
        {renaming && section ? <input autoFocus aria-label={`重命名分组：${section.name}`} value={renameDraft} disabled={saving} onChange={(event) => setRenameDraft(event.target.value)} onBlur={() => void commitRename()} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void commitRename() } else if (event.key === 'Escape') { event.preventDefault(); setRenameDraft(section.name); setRenaming(false) } }} /> : <h2 id={`board-${column.id}`}>{column.title}</h2>}
        <span>{column.tasks.length}</span>
      </div>
      {onPostponeToToday && <button className="board-column-postpone" type="button" aria-label="将全部过期任务顺延到今天" disabled={postponingOverdue} onClick={onPostponeToToday}>顺延</button>}
      <button className="board-column-add" type="button" aria-label={`在${column.title}中添加任务`} onClick={() => startAdding('column')}><Plus size={18} /></button>
      {section && editableSections && <BoardSectionMenu section={section} currentListId={currentListId!} lists={lists} onRename={() => setRenaming(true)} onAddLeft={() => onAddSectionAt(sectionIndex)} onAddRight={() => onAddSectionAt(sectionIndex + 1)} onMove={(targetListId) => onMoveSection?.(section, targetListId)} onDelete={() => onDeleteSection(section)} />}
    </header>
    <div className="board-items">
      {addingGroupId === 'column' && <BoardTaskComposer label={`在${column.title}中添加任务`} value={draft} saving={saving} onChange={setDraft} onSubmit={() => submitTask()} onCancel={cancelAdding} />}
      {groups.map((group) => {
        const groupCollapsed = collapsed.has(group.id)
        return <section className="board-task-group" key={group.id}>
          {innerGroupMode !== 'none' && <header className="board-task-group-header"><button type="button" aria-expanded={!groupCollapsed} onClick={() => setCollapsed((current) => { const next = new Set(current); if (next.has(group.id)) next.delete(group.id); else next.add(group.id); return next })}>{groupCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<h3>{group.title}</h3><span>{group.tasks.length}</span></button><button type="button" aria-label={`在${group.title}中添加任务`} onClick={() => startAdding(group.id)}><Plus size={17} /></button></header>}
          {!groupCollapsed && <div className="board-task-group-items">
            {addingGroupId === group.id && <BoardTaskComposer label={`在${group.title}中添加任务`} value={draft} saving={saving} onChange={setDraft} onSubmit={() => submitTask(group)} onCancel={cancelAdding} />}
            {group.tasks.map((task) => <BoardCard key={task.id} task={task} list={showTaskList ? lists.find((list) => list.id === task.listId) ?? null : null} draggable dateDisplayMode={dateDisplayMode} timeZone={timeZone} onSelect={() => onSelect(task.id)} onOpenMenu={onOpenMenu} />)}
          </div>}
        </section>
      })}
      {completedTasks.length > 0 && <BoardCompletedGroup tasks={completedTasks} lists={lists} showTaskList={showTaskList} dateDisplayMode={dateDisplayMode} timeZone={timeZone} onSelect={onSelect} onOpenMenu={onOpenMenu} />}
      {activeTasks.length === 0 && completedTasks.length === 0 && addingGroupId === null && <div className="board-empty">暂无任务</div>}
    </div>
  </section>
}

function BoardCompletedGroup({ tasks, lists, showTaskList, dateDisplayMode, timeZone, onSelect, onOpenMenu }: { tasks: TaskDTO[]; lists: ListDTO[]; showTaskList: boolean; dateDisplayMode: DateDisplayMode; timeZone: string; onSelect: (id: string) => void; onOpenMenu: (task: TaskDTO, anchor: HTMLButtonElement, anchorPoint: { x: number; y: number } | null) => void }) {
  const [collapsed, setCollapsed] = useState(false)
  return <section className="board-task-group board-completed-group"><header className="board-task-group-header"><button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed((current) => !current)}>{collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<h3>已完成</h3><span>{tasks.length}</span></button></header>{!collapsed && <div className="board-task-group-items">{tasks.map((task) => <BoardCard key={task.id} task={task} list={showTaskList ? lists.find((list) => list.id === task.listId) ?? null : null} draggable dateDisplayMode={dateDisplayMode} timeZone={timeZone} onSelect={() => onSelect(task.id)} onOpenMenu={onOpenMenu} />)}</div>}</section>
}

function BoardTaskComposer({ label, value, saving, onChange, onSubmit, onCancel }: { label: string; value: string; saving: boolean; onChange: (value: string) => void; onSubmit: () => void; onCancel: () => void }) {
  return <form className="board-column-composer" onSubmit={(event) => { event.preventDefault(); onSubmit() }}><input autoFocus aria-label={label} value={value} disabled={saving} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onCancel() } }} placeholder="任务名称" /><button type="submit" disabled={saving || !value.trim()} aria-label="保存任务"><Check size={14} /></button><button type="button" disabled={saving} aria-label="取消添加" onClick={onCancel}><X size={14} /></button></form>
}

function BoardSectionComposer({ onSubmit, onCancel }: { onSubmit: (name: string) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    if (!name.trim() || busy) return
    setBusy(true); setError('')
    try { await onSubmit(name.trim()) }
    catch { setError('添加分组失败，请重试') }
    finally { setBusy(false) }
  }
  return <form className="board-section-composer" onSubmit={(event) => { event.preventDefault(); void submit() }}><div><input autoFocus aria-label="新分组名称" value={name} disabled={busy} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onCancel() } }} placeholder="分组名称" /><button type="submit" disabled={busy || !name.trim()} aria-label="保存分组"><Check size={15} /></button><button type="button" disabled={busy} aria-label="取消添加分组" onClick={onCancel}><X size={15} /></button></div>{error && <p role="alert">{error}</p>}</form>
}

function BoardSectionMenu({ section, currentListId, lists, onRename, onAddLeft, onAddRight, onMove, onDelete }: { section: SectionDTO; currentListId: string; lists: ListDTO[]; onRename: () => void; onAddLeft: () => void; onAddRight: () => void; onMove: (targetListId: string) => Promise<void> | void; onDelete: () => Promise<void> | void }) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const moveButtonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const menuTreeId = `board-section-menu-${section.id}`
  const availableLists = lists.filter((list) => list.contentType !== 'note' && !list.archivedAt && list.name.toLocaleLowerCase('zh-CN').includes(query.trim().toLocaleLowerCase('zh-CN')))

  const closeAnd = (action: () => void) => { setOpen(false); setMoveOpen(false); action() }
  const move = async (targetListId: string) => {
    if (targetListId === currentListId || busy) { setOpen(false); setMoveOpen(false); return }
    setBusy(true)
    try { await onMove(targetListId); setOpen(false); setMoveOpen(false) }
    finally { setBusy(false) }
  }

  return <div className="board-section-menu-root">
    <button ref={triggerRef} className="board-section-menu-trigger" type="button" aria-label={`分组操作：${section.name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => { setOpen((current) => !current); setMoveOpen(false); setQuery('') }}><MoreHorizontal size={19} /></button>
    {open && <FloatingMenu anchor={triggerRef.current} treeId={menuTreeId} placement="bottom-end" sideOffset={3} alignOffset={40} className="board-section-menu" label={`分组操作：${section.name}`} onClose={() => { setOpen(false); setMoveOpen(false); setQuery('') }}>
      <button type="button" role="menuitem" onClick={() => closeAnd(onRename)}><Pencil size={16} /><span>重命名</span></button>
      <button type="button" role="menuitem" onClick={() => closeAnd(onAddLeft)}><ArrowLeft size={16} /><span>在左侧添加分组</span></button>
      <button type="button" role="menuitem" onClick={() => closeAnd(onAddRight)}><ArrowRight size={16} /><span>在右侧添加分组</span></button>
      <button ref={moveButtonRef} className={moveOpen ? 'active' : ''} type="button" role="menuitem" aria-haspopup="menu" aria-expanded={moveOpen} data-submenu-trigger="true" onPointerEnter={() => setMoveOpen(true)} onClick={() => setMoveOpen(true)}><MoveRight size={16} /><span>移动到</span><ChevronRight className="board-section-menu-branch" size={15} /></button>
      <button className="board-section-delete" type="button" role="menuitem" onClick={() => closeAnd(() => { void onDelete() })}><Trash2 size={16} /><span>删除</span></button>
      {moveOpen && <FloatingMenu anchor={moveButtonRef.current} treeId={`${menuTreeId}-move`} parentTreeId={menuTreeId} placement="right-start" sideOffset={1} className="board-section-move-menu" label={`移动分组：${section.name}`} onClose={() => setMoveOpen(false)}>
        <label><Search size={17} /><input autoFocus aria-label="搜索清单" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索" /></label>
        <div>{availableLists.map((list) => <button key={list.id} type="button" role="menuitemradio" aria-checked={list.id === currentListId} disabled={busy} onClick={() => void move(list.id)}><ListIcon icon={list.icon} color={list.color} decorative size={16} /><span>{list.name}</span>{list.id === currentListId && <Check size={15} />}</button>)}{availableLists.length === 0 && <p>没有匹配的清单</p>}</div>
      </FloatingMenu>}
    </FloatingMenu>}
  </div>
}

function BoardCard({ task, list, draggable, dateDisplayMode, timeZone, onSelect, onOpenMenu }: { task: TaskDTO; list: ListDTO | null; draggable: boolean; dateDisplayMode: DateDisplayMode; timeZone: string; onSelect: () => void; onOpenMenu: (task: TaskDTO, anchor: HTMLButtonElement, anchorPoint: { x: number; y: number } | null) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `board-task:${task.id}`, disabled: !draggable })
  const overdue = task.status === 'active' && smartTaskTimeGroup(task, timeZone) === 'overdue'
  const keyboardMenu = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault(); onOpenMenu(task, event.currentTarget, null)
  }
  return <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform) }} className={`board-card${isDragging ? ' dragging' : ''}${task.status === 'completed' ? ' completed' : ''}`}>
    <button className="board-card-main" onClick={onSelect} onContextMenu={(event) => { event.preventDefault(); onOpenMenu(task, event.currentTarget, { x: event.clientX, y: event.clientY }) }} onKeyDown={keyboardMenu}><strong><span className={`board-card-check priority-${task.priority}`} aria-hidden="true">{task.status === 'completed' && <Check size={11} />}</span><span>{task.title}</span></strong>{task.parentPath.length > 0 && <small className="parent-path">{task.parentPath.map((parent) => parent.title).join(' › ')}</small>}<span className="board-card-meta">{(task.dueAt || task.startAt || task.localDate) && <small className={`board-card-date${overdue ? ' overdue' : ''}`}>{formatTaskDate(task, dateDisplayMode, timeZone)}</small>}{list && <small className="board-card-list">{list.id !== 'inbox' && <ListIcon icon={list.icon} color={list.color} size={12} decorative />}<span>{list.name}</span></small>}{task.checkItems.length > 0 && <small>{task.checkItems.filter((item) => item.completed).length}/{task.checkItems.length}</small>}</span>{task.tags.length > 0 && <span className="board-tags">{task.tags.slice(0, 2).map((tag) => <i key={tag.id} style={{ '--tag-color': tag.color } as React.CSSProperties}>{tag.name}</i>)}</span>}</button>
    <button className="board-card-menu" type="button" aria-label={`任务操作：${task.title}`} onClick={(event) => onOpenMenu(task, event.currentTarget, null)} onKeyDown={keyboardMenu}><MoreHorizontal size={15} /></button>
    {draggable && <button className="board-drag" {...attributes} {...listeners} aria-label={`拖动任务：${task.title}`}><GripVertical size={15} /></button>}
  </article>
}

export function boardGroupTaskDefaults(mode: GroupMode, value: string | null, defaultTaskDate: string | null | undefined, timeZone: string, now = new Date()): Partial<CreateTaskInput> {
  if (mode === 'created') return {}
  let result: Partial<CreateTaskInput> = defaultTaskDate ? { ...buildAllDayPatch(defaultTaskDate, timeZone), timezone: timeZone } : {}
  if (mode === 'custom') result.sectionId = value
  if (mode === 'list') {
    if (!value) return result
    result.listId = value
  }
  if (mode === 'priority' && value) result.priority = value as TaskDTO['priority']
  if (mode === 'tag' && value) result.tags = [value]
  if (mode === 'time') {
    if (value === null) result = { ...clearTaskDatePatch(), timezone: timeZone }
    else {
      const today = todayDateKey(now, timeZone)
      const offset = value === 'overdue' ? -1 : value === 'tomorrow' ? 1 : value === 'next7' ? 2 : value === 'future' ? 8 : 0
      result = { ...buildAllDayPatch(addCalendarDays(today, offset), timeZone), timezone: timeZone }
    }
  }
  return result
}

export function boardGroupTaskPatch(mode: GroupMode, value: string | null, task: TaskDTO, timeZone: string, now = new Date()): TaskPatchInput | null {
  if (mode === 'tag') return { tags: value ? [value, ...task.tags.map((tag) => tag.id).filter((id) => id !== value)] : [] }
  if (mode === 'time') {
    const defaults = boardGroupTaskDefaults(mode, value, null, timeZone, now)
    const { allDay, localDate, startAt, dueAt, timezone } = defaults
    return { allDay, localDate, startAt, dueAt, timezone }
  }
  return null
}
