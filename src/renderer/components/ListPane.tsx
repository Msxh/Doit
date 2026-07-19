import { useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Ban, Check, CheckCircle2, ChevronDown, ChevronRight, FileText, Flag, FolderInput, GripVertical, MoreHorizontal, Plus, Tags, Trash2, X } from 'lucide-react'
import type { CreateTaskInput, EntityKind, GroupMode, HabitCheckInDTO, ListContentType, ListDTO, NoteDTO, RelocateTaskInput, SectionDTO, SettingsDTO, SortDirection, SortMode, TagDTO, TaskDTO, TaskPatchInput, ViewId } from '../../shared/types'
import { priorityClass } from '../../shared/priority'
import { dateKeyInTimeZone } from '../../shared/zonedDate'
import { formatDate, unwrap } from '../api'
import { useAppStore } from '../store'
import QuickAddBar from './QuickAddBar'
import TaskActionsMenu from './TaskActionsMenu'
import SectionManager from './SectionManager'
import ListIcon from './ListIcon'
import SettingsSelect from './SettingsSelect'
import TaskSchedulePicker, { type TaskScheduleValue } from './TaskSchedulePicker'
import { flattenTaskTree, groupTasks } from '../taskGrouping'
import type { SmartHabitEntry } from '../smartHabits'
import { HabitCheckInDialog, type HabitCheckInTarget } from './HabitsView'
import { useConfirmDialog } from './ConfirmDialog'

type Selection = { kind: EntityKind; id: string } | null
const EMPTY_SMART_HABIT_ENTRIES: SmartHabitEntry[] = []
const BATCH_DATE_VALUE: TaskScheduleValue = { startAt: null, dueAt: null, allDay: true, localDate: null }
type ListItem =
  | { key: string; kind: 'task'; task: TaskDTO; depth: number; hasChildren: boolean }
  | { key: string; kind: 'note'; note: NoteDTO }
  | { key: string; kind: 'habit'; entry: SmartHabitEntry }
  | { key: string; kind: 'group-heading'; title: string; count: number }
  | { key: 'completed-heading'; kind: 'completed-heading' }

interface Props {
  title: string
  activeList?: ListDTO | null
  view: ViewId
  loading: boolean
  tasks: TaskDTO[]
  notes: NoteDTO[]
  habitEntries?: SmartHabitEntry[]
  lists: ListDTO[]
  groupingLists?: ListDTO[]
  tags: TagDTO[]
  sections: SectionDTO[]
  groupMode: GroupMode
  sortMode?: SortMode
  sortDirection?: SortDirection
  weekStartsOn: 0 | 1
  timeZone: string
  contentType: ListContentType
  defaultTaskDate?: string | null
  settings?: SettingsDTO
  creationBlockedReason?: string | null
  emptyActionLabel?: string
  onEmptyAction?: () => void
  showCompletedSection: boolean
  showDetails?: boolean
  showCheckItems?: boolean
  completedCollapsed: boolean
  onToggleCompletedCollapsed: () => void
  selection: Selection
  onSelect: (selection: Selection) => void
  onCreateTask: (input: CreateTaskInput) => Promise<unknown>
  onCreateFromTemplate?: (templateId: string, overrides: Partial<CreateTaskInput>) => Promise<unknown>
  onCreateNote: (title: string) => Promise<unknown>
  onSetHabitCheckIn?: (habitId: string, localDate: string, amount: number, note: string, mood: HabitCheckInDTO['mood']) => Promise<unknown>
  onRemoveHabitCheckIn?: (habitId: string, localDate: string) => Promise<unknown>
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onAbandonTask?: (task: TaskDTO) => Promise<void>
  onSkipTaskOccurrence?: (task: TaskDTO, occurrenceKey: string) => Promise<void>
  onStartTaskFocus?: (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => Promise<void>
  onDuplicateTask?: (task: TaskDTO) => Promise<void>
  onCopyTaskLink?: (task: TaskDTO) => Promise<void>
  onOpenTaskStickyNote?: (task: TaskDTO) => Promise<void>
  onConvertTaskToNote?: (task: TaskDTO) => Promise<void>
  onCreateTag?: (name: string) => Promise<TagDTO>
  onUpdateTask: (task: TaskDTO, patch: TaskPatchInput) => Promise<unknown>
  onRemoveTask: (task: TaskDTO) => Promise<unknown>
  onRestoreTask: (task: TaskDTO) => Promise<unknown>
  onOpenSubtask: (task: TaskDTO) => void
  onReorder: (task: TaskDTO, position: number) => Promise<void>
  onRelocate: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<void>
  onCreateSection: (name: string) => Promise<void>
  onUpdateSection: (section: SectionDTO, name: string) => Promise<void>
  onRemoveSection: (section: SectionDTO) => Promise<void>
  onReorderSections?: (ids: string[]) => Promise<void>
  onEmptyTrash: () => Promise<void>
}

export default function ListPane(props: Props) {
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const [collapsedTasks, setCollapsedTasks] = useState<Set<string>>(() => new Set())
  const [batchSelected, setBatchSelected] = useState<Set<string>>(() => new Set())
  const [batchAnchor, setBatchAnchor] = useState<string | null>(null)
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchPriority, setBatchPriority] = useState('')
  const [batchListId, setBatchListId] = useState('')
  const [batchTagId, setBatchTagId] = useState('')
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const focusQuickAdd = useAppStore((state) => state.focusQuickAdd)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [menuState, setMenuState] = useState<{ taskId: string; revision: number; anchor: HTMLButtonElement; anchorPoint: { x: number; y: number } | null } | null>(null)
  const [habitCheckInTarget, setHabitCheckInTarget] = useState<HabitCheckInTarget | null>(null)
  const habitEntries = props.habitEntries ?? EMPTY_SMART_HABIT_ENTRIES

  useEffect(() => {
    if (!menuState) return
    const task = props.tasks.find((item) => item.id === menuState.taskId)
    if (!task || task.revision !== menuState.revision) setMenuState(null)
  }, [menuState, props.tasks])

  useEffect(() => {
    const available = new Set(props.tasks.map((task) => task.id))
    setBatchSelected((current) => {
      const next = new Set([...current].filter((id) => available.has(id)))
      return next.size === current.size ? current : next
    })
    if (batchAnchor && !available.has(batchAnchor)) setBatchAnchor(null)
  }, [batchAnchor, props.tasks])

  const primaryTasks = useMemo(
    () => props.showCompletedSection ? props.tasks.filter((task) => task.status === 'active') : props.tasks,
    [props.showCompletedSection, props.tasks]
  )
  const completedTasks = useMemo(() => {
    if (!props.showCompletedSection) return []
    return props.tasks
      .filter((task) => task.status === 'completed')
      .sort(compareCompletedTasks)
  }, [props.showCompletedSection, props.tasks])
  const orderedNotes = useMemo(() => sortNotes(props.notes, props.sortMode ?? 'manual', props.sortDirection ?? 'asc'), [props.notes, props.sortDirection, props.sortMode])
  const items = useMemo(() => {
    const next: ListItem[] = []
    const smartDateGrouping = props.groupMode === 'none' && (props.view === 'today' || props.view === 'next7')
    const taskGroups = smartDateGrouping
      ? groupSmartListTasks(primaryTasks, props.timeZone)
      : groupTasks(primaryTasks, props.groupMode, props.sections, props.groupingLists ?? props.lists, props.tags, props.timeZone)
    const groups = props.groupMode === 'tag' ? addNoteTagGroups(taskGroups, orderedNotes, props.tags) : taskGroups
    for (const [groupIndex, group] of groups.entries()) {
      const notes = smartDateGrouping
        ? groupIndex === 0 ? orderedNotes : []
        : orderedNotes.filter((note) => noteMatchesGroup(note, group.value, props.groupMode))
      if (props.groupMode !== 'none' || smartDateGrouping) next.push({ key: `group:${group.id}`, kind: 'group-heading', title: group.title, count: group.tasks.length + notes.length })
      const flattened = flattenTaskTree(group.tasks)
      for (const item of flattened) {
        if (item.task.parentPath.some((parent) => collapsedTasks.has(parent.id))) continue
        next.push({ key: `task:${item.task.id}`, kind: 'task', ...item })
      }
      next.push(...notes.map((note): ListItem => ({ key: `note:${note.id}`, kind: 'note', note })))
    }
    if (habitEntries.length > 0) {
      if (props.view === 'next7') {
        const byDate = new Map<string, SmartHabitEntry[]>()
        for (const entry of habitEntries) byDate.set(entry.localDate, [...(byDate.get(entry.localDate) ?? []), entry])
        for (const [localDate, entries] of byDate) {
          next.push({ key: `group:habits:${localDate}`, kind: 'group-heading', title: smartHabitGroupTitle(localDate, props.timeZone), count: entries.length })
          next.push(...entries.map((entry): ListItem => ({ key: `habit:${entry.id}`, kind: 'habit', entry })))
        }
      } else {
        next.push({ key: 'group:habits', kind: 'group-heading', title: '今日习惯', count: habitEntries.length })
        next.push(...habitEntries.map((entry): ListItem => ({ key: `habit:${entry.id}`, kind: 'habit', entry })))
      }
    }
    if (completedTasks.length > 0) {
      next.push({ key: 'completed-heading', kind: 'completed-heading' })
      if (!props.completedCollapsed) {
        next.push(...completedTasks.map((task): ListItem => ({ key: `task:${task.id}`, kind: 'task', task, depth: 0, hasChildren: false })))
      }
    }
    return next
  }, [collapsedTasks, completedTasks, habitEntries, orderedNotes, primaryTasks, props.completedCollapsed, props.groupMode, props.groupingLists, props.lists, props.sections, props.tags, props.timeZone])

  const virtualizer = useVirtualizer({ count: items.length, getScrollElement: () => scrollRef.current, estimateSize: (index) => ['completed-heading', 'group-heading'].includes(items[index]?.kind) ? 40 : 44, overscan: 12 })
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { delay: 160, tolerance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const selectedTasks = useMemo(() => props.tasks.filter((task) => batchSelected.has(task.id)), [batchSelected, props.tasks])

  const selectTask = (task: TaskDTO, event: React.MouseEvent<HTMLButtonElement>) => {
    if (event.ctrlKey || event.metaKey) {
      setBatchSelected((current) => { const next = new Set(current); if (next.has(task.id)) next.delete(task.id); else next.add(task.id); return next })
      setBatchAnchor(task.id)
      props.onSelect(null)
      return
    }
    if (event.shiftKey) {
      const orderedIds = items.filter((item): item is Extract<ListItem, { kind: 'task' }> => item.kind === 'task').map((item) => item.task.id)
      const anchorIndex = orderedIds.indexOf(batchAnchor ?? task.id)
      const taskIndex = orderedIds.indexOf(task.id)
      const [start, end] = anchorIndex <= taskIndex ? [anchorIndex, taskIndex] : [taskIndex, anchorIndex]
      setBatchSelected(new Set(orderedIds.slice(Math.max(0, start), end + 1)))
      if (!batchAnchor) setBatchAnchor(task.id)
      props.onSelect(null)
      return
    }
    setBatchSelected(new Set())
    setBatchAnchor(task.id)
    props.onSelect({ kind: 'task', id: task.id })
  }

  const runBatch = async (action: (task: TaskDTO) => Promise<unknown>) => {
    if (!selectedTasks.length || batchBusy) return
    setBatchBusy(true)
    const results = await Promise.allSettled(selectedTasks.map(action))
    setBatchBusy(false)
    if (results.every((result) => result.status === 'fulfilled')) { setBatchSelected(new Set()); setBatchAnchor(null) }
  }

  const dragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return
    const active = primaryTasks.find((task) => `task:${task.id}` === event.active.id)
    const target = primaryTasks.find((task) => `task:${task.id}` === event.over!.id)
    if (!active || !target) return
    if (event.delta.x > 24) void props.onRelocate(active, { parentTaskId: target.id, position: Date.now() })
    else if (event.delta.x < -24 && active.parentTaskId) void props.onRelocate(active, { parentTaskId: active.parentPath.at(-2)?.id ?? null, position: target.position + 0.5 })
    else {
      const from = primaryTasks.indexOf(active)
      const to = primaryTasks.indexOf(target)
      props.onReorder(active, target.position + (from < to ? 0.5 : -0.5))
    }
  }

  return (
    <section className="list-pane" aria-labelledby="list-title">
      <header className="list-header" style={{ position: 'relative' }}>
        <div className="list-header-copy">
          <span className="list-header-mark" aria-hidden="true"><ListHeaderIcon list={props.activeList} /></span>
          <h1 id="list-title" data-detail-focus-fallback tabIndex={-1}>{props.title}</h1>
          <span className="list-header-count">{primaryTasks.length + props.notes.length + habitEntries.length} 项</span>
          <span aria-hidden="true" style={{ position: 'absolute', top: '50%', right: 55, transform: 'translateY(-50%)', color: 'var(--text-secondary)', fontSize: 15, fontWeight: 400, lineHeight: 1 }}>{primaryTasks.length + props.notes.length + habitEntries.length}</span>
        </div>
        <div className="list-actions">
          {props.view === 'trash' && items.length > 0 && <button className="danger-button" onClick={() => void (async () => { if (await confirmAction({ title: '清空回收站', message: '回收站中的全部内容将被永久删除，此操作无法撤销。', confirmLabel: '永久删除', tone: 'danger' })) await props.onEmptyTrash() })()}><Trash2 size={15} />清空</button>}
          {props.groupMode === 'custom' && <SectionManager sections={props.sections} onCreate={props.onCreateSection} onUpdate={props.onUpdateSection} onRemove={props.onRemoveSection} onReorder={props.onReorderSections ?? (async () => undefined)} />}
        </div>
      </header>

      {selectedTasks.length > 0 && <div className="batch-task-toolbar" role="toolbar" aria-label="批量任务操作" aria-busy={batchBusy}>
        <strong>已选择 {selectedTasks.length} 项</strong>
        <button type="button" disabled={batchBusy} onClick={() => void runBatch((task) => props.onToggleCompletion(task))}><CheckCircle2 size={15} />完成/恢复</button>
        {props.onAbandonTask && <button type="button" disabled={batchBusy || !selectedTasks.some((task) => task.status === 'active')} onClick={() => void runBatch((task) => task.status === 'active' ? props.onAbandonTask!(task) : Promise.resolve())}><Ban size={15} />放弃</button>}
        <div className="batch-action-select" title="批量优先级"><Flag size={15} /><SettingsSelect className="batch-task-select" ariaLabel="批量优先级" value={batchPriority} disabled={batchBusy} onChange={(value) => { setBatchPriority(''); const priority = value as TaskDTO['priority']; if (priority) void runBatch((task) => props.onUpdateTask(task, { priority })) }} options={[{ value: '', label: '优先级', disabled: true }, { value: 'high', label: '高' }, { value: 'medium', label: '中' }, { value: 'low', label: '低' }, { value: 'none', label: '无' }]} /></div>
        <div className="batch-action-select" title="批量移动"><FolderInput size={15} /><SettingsSelect className="batch-task-select" ariaLabel="批量移动到" value={batchListId} disabled={batchBusy} onChange={(listId) => { setBatchListId(''); if (listId) void runBatch((task) => props.onRelocate(task, { listId, sectionId: null, parentTaskId: null })) }} options={[{ value: '', label: '移动到', disabled: true }, ...props.lists.filter((list) => list.contentType !== 'note').map((list) => ({ value: list.id, label: list.name }))]} /></div>
        <div className="batch-action-select" title="批量标签"><Tags size={15} /><SettingsSelect className="batch-task-select" ariaLabel="批量添加标签" value={batchTagId} disabled={batchBusy} onChange={(tagId) => { setBatchTagId(''); if (tagId) void runBatch((task) => props.onUpdateTask(task, { tags: [...new Set([...task.tags.map((tag) => tag.id), tagId])] })) }} options={[{ value: '', label: '添加标签', disabled: true }, ...props.tags.map((tag) => ({ value: tag.id, label: tag.name }))]} /></div>
        <TaskSchedulePicker variant="batch" dateOnly value={{ ...BATCH_DATE_VALUE, timezone: props.timeZone }} disabled={batchBusy} weekStartsOn={props.weekStartsOn} onApply={(patch) => void runBatch((task) => props.onUpdateTask(task, { startAt: patch.startAt, dueAt: patch.dueAt, allDay: patch.allDay, localDate: patch.localDate, timezone: patch.timezone }))} />
        <button className="danger" type="button" disabled={batchBusy} onClick={() => void (async () => { if (await confirmAction({ title: `删除 ${selectedTasks.length} 个任务`, message: '选中的任务将移至回收站，可从回收站恢复。', confirmLabel: '移至回收站', tone: 'danger' })) await runBatch((task) => props.onRemoveTask(task)) })()}><Trash2 size={15} />删除</button>
        <button className="batch-close" type="button" disabled={batchBusy} aria-label="取消批量选择" onClick={() => { setBatchSelected(new Set()); setBatchAnchor(null) }}><X size={15} /></button>
      </div>}

      {!['completed', 'abandoned', 'trash'].includes(props.view) && !props.creationBlockedReason && (
        <QuickAddBar contentType={props.contentType} focusSignal={quickAddSignal} defaultTaskDate={props.defaultTaskDate} lists={props.lists} tags={props.tags} settings={props.settings} onCreateTask={props.onCreateTask} onCreateFromTemplate={props.onCreateFromTemplate} onCreateNote={props.onCreateNote} />
      )}

      {props.loading ? <ListSkeleton /> : items.length === 0 ? <EmptyState view={props.view} onAdd={props.onEmptyAction ?? focusQuickAdd} actionLabel={props.emptyActionLabel} blockedReason={props.creationBlockedReason} /> : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={primaryTasks.filter((task) => task.status === 'active').map((task) => `task:${task.id}`)} strategy={verticalListSortingStrategy}>
            <div className="item-scroll" ref={scrollRef}>
              <div className="virtual-list" style={{ height: virtualizer.getTotalSize() }}>
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const item = items[virtualRow.index]
                  return (
                    <div key={item.key} className="virtual-row" style={{ transform: `translateY(${virtualRow.start}px)`, height: virtualRow.size }}>
                      {item.kind === 'completed-heading' ? (
                        <button className="completed-section-heading" type="button" aria-expanded={!props.completedCollapsed} aria-label={props.completedCollapsed ? `展开已完成任务，共 ${completedTasks.length} 项` : `折叠已完成任务，共 ${completedTasks.length} 项`} onClick={props.onToggleCompletedCollapsed}>
                          {props.completedCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                          <span>已完成</span>
                          <small>{completedTasks.length}</small>
                        </button>
                      ) : item.kind === 'group-heading' ? (
                        <div className="task-group-heading"><span>{item.title}</span><small>{item.count}</small></div>
                      ) : item.kind === 'task' ? (
                        <TaskRow task={item.task} listName={props.activeList?.id === item.task.listId ? null : props.lists.find((list) => list.id === item.task.listId)?.name ?? null} depth={item.depth} hasChildren={item.hasChildren} expanded={!collapsedTasks.has(item.task.id)} indentTargetId={findPreviousTask(items, virtualRow.index)?.id ?? null} selected={batchSelected.has(item.task.id) || (batchSelected.size === 0 && props.selection?.kind === 'task' && props.selection.id === item.task.id)} batchMode={batchSelected.size > 0} menuOpen={menuState?.taskId === item.task.id} timeZone={props.timeZone} showDetails={props.showDetails ?? true} showCheckItems={props.showCheckItems ?? true} onToggleExpanded={() => setCollapsedTasks((current) => { const next = new Set(current); if (next.has(item.task.id)) next.delete(item.task.id); else next.add(item.task.id); return next })} onRelocate={(patch) => props.onRelocate(item.task, patch)} onSelect={(event) => selectTask(item.task, event)} onToggleCompletion={() => props.onToggleCompletion(item.task)} onOpenMenu={(anchor, anchorPoint = null) => setMenuState({ taskId: item.task.id, revision: item.task.revision, anchor, anchorPoint })} />
                      ) : item.kind === 'habit' ? (
                        <SmartHabitRow entry={item.entry} showDate={props.view === 'today' || props.view === 'next7'} onCheckIn={() => setHabitCheckInTarget({ habit: item.entry.habit, localDate: item.entry.localDate, existing: item.entry.checkIn })} />
                      ) : (
                        <NoteRow note={item.note} showTags={props.groupMode !== 'tag'} selected={props.selection?.kind === 'note' && props.selection.id === item.note.id} onSelect={() => props.onSelect({ kind: 'note', id: item.note.id })} />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </SortableContext>
        </DndContext>
      )}
      {menuState && (() => {
        const task = props.tasks.find((item) => item.id === menuState.taskId)
        return task ? <TaskActionsMenu task={task} anchor={menuState.anchor} anchorPoint={menuState.anchorPoint} lists={props.lists} tags={props.tags} weekStartsOn={props.weekStartsOn} timeZone={props.timeZone} focusMinutes={props.settings?.focus?.focusMinutes ?? 25} onLoadSections={async (targetListId) => unwrap(await window.doit.sections.list(targetListId))} onClose={() => setMenuState(null)} onUpdate={(patch) => props.onUpdateTask(task, patch)} onRelocate={(patch) => props.onRelocate(task, patch)} onComplete={() => props.onToggleCompletion(task)} onAbandon={props.onAbandonTask ? () => props.onAbandonTask!(task) : undefined} onSkipOccurrence={props.onSkipTaskOccurrence ? (occurrenceKey) => props.onSkipTaskOccurrence!(task, occurrenceKey) : undefined} onRestore={() => props.onRestoreTask(task)} onRemove={() => props.onRemoveTask(task)} onOpenSubtask={() => props.onOpenSubtask(task)} onStartFocus={props.onStartTaskFocus ? (mode) => props.onStartTaskFocus!(task, mode) : undefined} onDuplicate={props.onDuplicateTask ? () => props.onDuplicateTask!(task) : undefined} onCopyLink={props.onCopyTaskLink ? () => props.onCopyTaskLink!(task) : undefined} onOpenStickyNote={() => props.onOpenTaskStickyNote ? props.onOpenTaskStickyNote(task) : Promise.resolve(props.onSelect({ kind: 'task', id: task.id }))} onConvertToNote={props.onConvertTaskToNote ? () => props.onConvertTaskToNote!(task) : undefined} onCreateTag={props.onCreateTag} /> : null
      })()}
      {habitCheckInTarget && props.onSetHabitCheckIn && <HabitCheckInDialog target={habitCheckInTarget} onClose={() => setHabitCheckInTarget(null)} onSave={async (amount, note, mood) => {
        try { await props.onSetHabitCheckIn!(habitCheckInTarget.habit.id, habitCheckInTarget.localDate, amount, note, mood); setHabitCheckInTarget(null) }
        catch { /* App-level feedback keeps the dialog available for retry. */ }
      }} onRemove={habitCheckInTarget.existing && props.onRemoveHabitCheckIn ? async () => {
        try { await props.onRemoveHabitCheckIn!(habitCheckInTarget.habit.id, habitCheckInTarget.localDate); setHabitCheckInTarget(null) }
        catch { /* App-level feedback keeps the dialog available for retry. */ }
      } : undefined} />}
      {confirmDialog}
    </section>
  )
}

function SmartHabitRow({ entry, showDate, onCheckIn }: { entry: SmartHabitEntry; showDate: boolean; onCheckIn: () => void }) {
  const completed = Boolean(entry.checkIn?.completed)
  const completion = completed && entry.habit.checkedStyle === 'icon' ? entry.habit.icon : completed ? <Check size={12} strokeWidth={2.4} /> : null
  return <article className={`item-row habit-smart-row${completed ? ' completed' : ''}`}>
    <button type="button" className={`task-check habit-smart-check${completed ? ' completed' : ''}`} style={{ '--habit-color': entry.habit.color } as React.CSSProperties} aria-label={`打卡 ${entry.habit.name} ${entry.localDate}`} onClick={onCheckIn}>{completion}</button>
    <button type="button" className="item-row-main" onClick={onCheckIn}><span className="habit-smart-icon" style={{ '--habit-color': entry.habit.color } as React.CSSProperties}>{entry.habit.icon}</span><span className="item-body"><span className="item-title">{entry.habit.name}</span><span className="item-meta">{showDate ? <span className="date-meta">{formatDate(null, entry.localDate)}</span> : <span>目标 {entry.habit.targetAmount}{entry.habit.unit}</span>}{entry.checkIn && <span>{entry.checkIn.amount}{entry.habit.unit}</span>}</span></span></button>
  </article>
}

function ListHeaderIcon({ list }: { list?: ListDTO | null }) {
  if (list) return <ListIcon icon={list.icon} color={list.color} size={20} decorative />
  return <TickTickWorkspaceGlyph />
}

function smartHabitGroupTitle(localDate: string, timeZone: string): string {
  const date = new Date(`${localDate}T00:00:00`)
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(date)
  if (localDate === dateKeyInTimeZone(new Date(), timeZone)) return `今日习惯，${weekday}`
  return `${date.getMonth() + 1}月${date.getDate()}日，${weekday}`
}

function groupSmartListTasks(tasks: TaskDTO[], timeZone: string) {
  const grouped = new Map<string, TaskDTO[]>()
  const today = dateKeyInTimeZone(new Date(), timeZone)
  for (const task of tasks) {
    const localDate = task.localDate ?? task.dueAt?.slice(0, 10) ?? task.startAt?.slice(0, 10) ?? 'unscheduled'
    const groupKey = localDate !== 'unscheduled' && localDate < today ? 'overdue' : localDate
    grouped.set(groupKey, [...(grouped.get(groupKey) ?? []), task])
  }
  const orderedDates = [...grouped.keys()].sort((left, right) => {
    if (left === 'overdue') return -1
    if (right === 'overdue') return 1
    if (left === 'unscheduled') return 1
    if (right === 'unscheduled') return -1
    return left.localeCompare(right)
  })
  return orderedDates.map((localDate) => ({
    id: `smart-date:${localDate}`,
    title: localDate === 'overdue' ? '已逾期' : localDate === 'unscheduled' ? '未安排' : smartTaskGroupTitle(localDate, today),
    value: null,
    tasks: grouped.get(localDate) ?? []
  }))
}

function smartTaskGroupTitle(localDate: string, today: string): string {
  const date = new Date(`${localDate}T00:00:00`)
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(date)
  if (localDate === today) return `今天，${weekday}`
  return `${date.getMonth() + 1}月${date.getDate()}日，${weekday}`
}

function TickTickWorkspaceGlyph() {
  return (
    <svg data-ticktick-workspace-glyph="navigation" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 5.5h17M3.5 12h12M3.5 18.5h17" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" />
    </svg>
  )
}

function TaskRow({ task, listName, depth, hasChildren, expanded, indentTargetId, selected, batchMode, menuOpen, timeZone, showDetails, showCheckItems, onToggleExpanded, onRelocate, onSelect, onToggleCompletion, onOpenMenu }: {
  task: TaskDTO; listName: string | null; depth: number; hasChildren: boolean; expanded: boolean; indentTargetId: string | null; selected: boolean; batchMode: boolean; menuOpen: boolean; timeZone: string; showDetails: boolean; showCheckItems: boolean
  onToggleExpanded: () => void
  onRelocate: (patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<void>
  onSelect: (event: React.MouseEvent<HTMLButtonElement>) => void; onToggleCompletion: () => void; onOpenMenu: (anchor: HTMLButtonElement, anchorPoint?: { x: number; y: number } | null) => void
}) {
  const sortable = task.status === 'active'
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `task:${task.id}`, disabled: !sortable })
  const completionLabel = task.status === 'active'
    ? `完成任务：${task.title}`
    : task.status === 'completed'
      ? `恢复为未完成：${task.title}`
      : task.status === 'abandoned'
        ? `恢复不会做任务：${task.title}`
      : `任务状态：已删除`
  const overdue = isTaskOverdue(task, timeZone)
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, paddingInlineStart: `${depth * 24}px` }} className={`item-row task-row status-${task.status}${selected ? ' selected' : ''}${isDragging ? ' dragging' : ''}${menuOpen ? ' menu-open' : ''}`} data-entity-id={task.id} onContextMenu={(event) => {
      const anchor = event.currentTarget.querySelector<HTMLButtonElement>('.task-more')
      if (!anchor) return
      event.preventDefault()
      onOpenMenu(anchor, { x: event.clientX, y: event.clientY })
    }} onKeyDown={(event) => {
      if ((event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) {
        const anchor = event.currentTarget.querySelector<HTMLButtonElement>('.task-more')
        if (anchor) { event.preventDefault(); const bounds = anchor.getBoundingClientRect(); onOpenMenu(anchor, { x: bounds.left, y: bounds.bottom }) }
        return
      }
      if (!event.altKey || task.status !== 'active') return
      if (event.key === 'ArrowLeft' && task.parentTaskId) { event.preventDefault(); void onRelocate({ parentTaskId: task.parentPath.at(-2)?.id ?? null }) }
      if (event.key === 'ArrowRight' && indentTargetId) { event.preventDefault(); void onRelocate({ parentTaskId: indentTargetId }) }
    }}>
      {sortable && <button className="drag-handle" {...attributes} {...listeners} onClick={(event) => event.stopPropagation()} aria-label={`拖动排序：${task.title}`}><GripVertical size={16} /></button>}
      {hasChildren ? <button className="task-tree-toggle" onClick={onToggleExpanded} aria-label={`${expanded ? '收起' : '展开'}子任务`} aria-expanded={expanded}>{expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button> : <span className="task-tree-spacer" />}
      <button disabled={task.status === 'deleted'} className={`task-check status-${task.status} ${priorityClass(task.priority)}`} onClick={(event) => { event.stopPropagation(); onToggleCompletion() }} onKeyDown={(event) => event.stopPropagation()} aria-label={completionLabel} title={task.status === 'completed' || task.status === 'abandoned' ? '恢复为未完成' : undefined}>
        {task.status === 'completed' ? <Check size={12} strokeWidth={2.4} /> : task.status === 'abandoned' ? <Ban size={11} /> : <span className="task-check-mark" />}
      </button>
      <button className="item-row-main" onClick={onSelect} aria-current={!batchMode && selected ? 'true' : undefined} aria-pressed={batchMode ? selected : undefined}>
      <div className="item-body">
        <div className="item-title" title={task.title}>{task.title}</div>
        {showDetails && <div className="item-meta">
          {task.parentPath.length > 0 && <span className="parent-path">{task.parentPath.map((parent) => parent.title).join(' › ')}</span>}
          {listName && <span className="list-meta">{listName}</span>}
          {(task.dueAt || task.localDate) && <span className={`date-meta${overdue ? ' overdue' : ''}`}>{formatDate(task.dueAt, task.localDate)}</span>}
          {task.tags.slice(0, 2).map((tag) => <span className="tag-chip" key={tag.id} style={{ '--tag-color': tag.color } as React.CSSProperties}>{tag.name}</span>)}
          {showCheckItems && task.checkItems.length > 0 && <span>{task.checkItems.filter((item) => item.completed).length}/{task.checkItems.length}</span>}
        </div>}
      </div>
      </button>
      <button className="task-more" onClick={(event) => { event.stopPropagation(); onOpenMenu(event.currentTarget, null) }} aria-label={`更多操作：${task.title}`} aria-haspopup="menu" aria-expanded={menuOpen}><MoreHorizontal size={16} /></button>
    </article>
  )
}

function NoteRow({ note, showTags, selected, onSelect }: { note: NoteDTO; showTags: boolean; selected: boolean; onSelect: () => void }) {
  return (
    <article className={`item-row note-row${selected ? ' selected' : ''}`} onClick={onSelect} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect() } }} role="button" tabIndex={0} aria-current={selected ? 'true' : undefined}>
      <span className="note-icon" aria-hidden="true"><FileText size={17} /></span>
      <div className="item-body"><div className="item-title" title={note.title}>{note.title}</div><div className="item-meta"><span>笔记</span>{showTags && note.tags.slice(0, 2).map((tag) => <span className="tag-chip" key={tag.id} style={{ '--tag-color': tag.color } as React.CSSProperties}>{tag.name}</span>)}</div></div>
    </article>
  )
}

function EmptyState({ view, onAdd, actionLabel = '添加第一项', blockedReason }: { view: ViewId; onAdd: () => void; actionLabel?: string; blockedReason?: string | null }) {
  const readOnly = view === 'completed' || view === 'abandoned' || view === 'trash'
  const isToday = view === 'today'
  const heading = isToday ? '今天没有任务' : readOnly ? '这里还没有内容' : blockedReason ? '先创建一个任务清单' : '从一件小事开始'
  const description = isToday ? '夜深了，早点休息' : readOnly ? '完成或删除的任务会出现在这里。' : blockedReason ?? '把脑海中的事项先记录下来，再慢慢安排。'
  return (
    <div className={`empty-state${isToday ? ' ticktick-today-empty-state' : ''}`}>
      <span className={`empty-illustration${isToday ? ' ticktick-today-empty-art' : ''}`}>{isToday ? <TickTickTodayEmptyArt /> : null}</span>
      <h2>{heading}</h2>
      <p>{description}</p>
      {!readOnly && !isToday && <button className="primary-button" type="button" onClick={onAdd}><Plus size={16} />{actionLabel}</button>}
    </div>
  )
}

function TickTickTodayEmptyArt() {
  return (
    <svg data-ticktick-empty-art="today" viewBox="0 0 180 132" aria-hidden="true">
      <path d="M19 65c0-21 20-41 49-46 17-3 33 0 43 6 20-6 41 4 41 20 0 7-5 14-13 18 9 8 11 19 4 29-9 13-25 17-42 14-18 14-44 14-58 2-17 3-29-6-29-17 0-9 5-18 14-23-6-1-9-2-9-3Z" fill="#f6f6f7" />
      <path d="M87 37c-15 8-24 25-19 41 6 20 29 31 48 23-6 6-15 10-24 10-22 0-40-18-40-40 0-18 12-33 29-38 2-1 4-1 6-1Z" fill="#4d73f6" />
      <path d="M102 92c5-8 17-9 24-2 4 3 6 7 7 12H92c2-4 5-8 10-10Z" fill="#fff" />
      <path d="M27 66c5-9 18-11 25-4 4 3 6 7 7 12H20c1-3 3-6 7-8ZM107 29c5-7 16-8 22-2 3 2 5 6 6 10h-37c1-3 4-6 9-8Z" fill="#fff" />
      <path d="m40 47 2.1 5.3 5.4 2-5.4 2.1-2.1 5.3-2-5.3-5.4-2.1 5.4-2 2-5.3ZM133 47l2.1 5.3 5.4 2-5.4 2.1-2.1 5.3-2-5.3-5.4-2.1 5.4-2 2-5.3ZM60 100l1.8 4.5 4.6 1.8-4.6 1.8-1.8 4.6-1.8-4.6-4.6-1.8 4.6-1.8 1.8-4.5Z" fill="#233661" />
    </svg>
  )
}

function ListSkeleton() {
  return <div className="list-skeleton" aria-label="正在加载">{Array.from({ length: 8 }, (_, index) => <div key={index}><span /><i /></div>)}</div>
}

function compareCompletedTasks(a: TaskDTO, b: TaskDTO): number {
  return (b.completedAt ?? '').localeCompare(a.completedAt ?? '')
    || b.updatedAt.localeCompare(a.updatedAt)
    || a.id.localeCompare(b.id)
}

function isTaskOverdue(task: TaskDTO, timeZone: string, now = new Date()): boolean {
  if (task.status !== 'active') return false
  if (task.localDate) return task.localDate < dateKeyInTimeZone(now, timeZone)
  return Boolean(task.dueAt && new Date(task.dueAt).getTime() < now.getTime())
}

function noteMatchesGroup(note: NoteDTO, value: string | null, mode: GroupMode): boolean {
  if (mode === 'none') return true
  if (mode === 'custom') return value ? note.sectionId === value : !note.sectionId
  if (mode === 'list') return value ? note.listId === value : false
  if (mode === 'tag') return value ? note.tags[0]?.id === value : note.tags.length === 0
  return false
}

function addNoteTagGroups(groups: ReturnType<typeof groupTasks>, notes: NoteDTO[], tags: TagDTO[]): ReturnType<typeof groupTasks> {
  const existing = new Set(groups.map((group) => group.value).filter((value): value is string => Boolean(value)))
  const noteTagIds = new Set(notes.flatMap((note) => note.tags.slice(0, 1).map((tag) => tag.id)))
  const orderedIds = [
    ...tags.filter((tag) => noteTagIds.has(tag.id) && !existing.has(tag.id)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.position - b.position).map((tag) => tag.id),
    ...[...noteTagIds].filter((id) => !existing.has(id) && !tags.some((tag) => tag.id === id))
  ]
  const added = orderedIds.map((id) => ({ id: `tag:${id}`, title: notes.flatMap((note) => note.tags).find((tag) => tag.id === id)?.name ?? '标签', value: id, tasks: [] }))
  const ungroupedIndex = groups.findIndex((group) => group.id === 'ungrouped')
  if (ungroupedIndex < 0) return [...groups, ...added]
  return [...groups.slice(0, ungroupedIndex), ...added, ...groups.slice(ungroupedIndex)]
}

function findPreviousTask(items: ListItem[], index: number): TaskDTO | null {
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) if (items[cursor]?.kind === 'task') return (items[cursor] as Extract<ListItem, { kind: 'task' }>).task
  return null
}

function sortNotes(notes: NoteDTO[], mode: SortMode, direction: SortDirection): NoteDTO[] {
  const factor = direction === 'desc' ? -1 : 1
  return [...notes].sort((left, right) => Number(right.pinned) - Number(left.pinned) || factor * (
    mode === 'title' ? left.title.localeCompare(right.title) : mode === 'created' ? left.createdAt.localeCompare(right.createdAt) : left.position - right.position
  ))
}
