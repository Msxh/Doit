import { useMemo, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { CalendarClock, Check, Flag, GripVertical, MoreHorizontal, Plus, X } from 'lucide-react'
import type { CreateTaskInput, GroupMode, ListDTO, RelocateTaskInput, SectionDTO, SettingsDTO, TagDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { addCalendarDays } from '../../shared/zonedDate'
import { formatDate } from '../api'
import { useAppStore } from '../store'
import { groupTasks, type TaskGroup } from '../taskGrouping'
import { buildAllDayPatch, clearTaskDatePatch, todayDateKey } from '../taskDates'
import QuickAddBar from './QuickAddBar'
import SectionManager from './SectionManager'
import TaskViewActionsMenu, { contextMenuState, type TaskViewMenuState } from './TaskViewActionsMenu'

interface Props {
  title: string
  tasks: TaskDTO[]
  lists?: ListDTO[]
  sections?: SectionDTO[]
  tags?: TagDTO[]
  settings?: SettingsDTO
  groupMode?: GroupMode
  loading: boolean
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
  onCreateSection?: (name: string) => Promise<void>
  onUpdateSection?: (section: SectionDTO, name: string) => Promise<void>
  onRemoveSection?: (section: SectionDTO) => Promise<void>
  onReorderSections?: (ids: string[]) => Promise<void>
  onRefresh: () => Promise<void>
}

export default function BoardView({ title, tasks, lists = [], sections = [], tags = [], settings, groupMode = 'none', loading, onSelect, defaultTaskDate, onCreateTask, onCreateFromTemplate, onUpdate, onRelocate = async () => undefined, weekStartsOn = 0, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, onToggleCompletion, onAbandonTask, onSkipTaskOccurrence, onRestoreTask, onRemoveTask, onOpenSubtask, onStartTaskFocus, onDuplicateTask, onCopyTaskLink, onOpenTaskStickyNote, onConvertTaskToNote, onCreateTag, onCreateSection, onUpdateSection, onRemoveSection, onReorderSections, onRefresh }: Props) {
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const [menuState, setMenuState] = useState<TaskViewMenuState | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor))
  const effectiveGroup: GroupMode = groupMode
  const groups = useMemo(() => groupTasks(tasks, effectiveGroup, sections, lists, tags, timeZone), [effectiveGroup, lists, sections, tags, tasks, timeZone])
  const mutable = effectiveGroup !== 'none'

  const move = async (task: TaskDTO, group: TaskGroup) => {
    try {
      if (effectiveGroup === 'priority') await onUpdate(task.id, { priority: group.value as TaskDTO['priority'] }, task.revision)
      if (effectiveGroup === 'custom') await onRelocate(task, { sectionId: group.value, ...(task.parentTaskId ? { parentTaskId: null } : {}) })
      if (effectiveGroup === 'list' && group.value) await onRelocate(task, { listId: group.value, sectionId: null, parentTaskId: null })
      const patch = boardGroupTaskPatch(effectiveGroup, group.value, task, timeZone)
      if (patch) await onUpdate(task.id, patch, task.revision)
    } catch { await onRefresh() }
  }

  const dragEnd = (event: DragEndEvent) => {
    if (!mutable) return
    const task = tasks.find((item) => `board-task:${item.id}` === event.active.id)
    const group = groups.find((item) => `board-column:${item.id}` === event.over?.id)
    if (task && group) void move(task, group)
  }

  return <section className="board-view" aria-labelledby="board-title">
    <header className="list-header"><div><h1 id="board-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1><span>{tasks.length} 项</span></div>{effectiveGroup === 'custom' && onCreateSection && onUpdateSection && onRemoveSection && onReorderSections && <SectionManager sections={sections} onCreate={onCreateSection} onUpdate={onUpdateSection} onRemove={onRemoveSection} onReorder={onReorderSections} />}</header>
    <QuickAddBar contentType="task" focusSignal={quickAddSignal} defaultTaskDate={defaultTaskDate} lists={lists} tags={tags} settings={settings} onCreateTask={onCreateTask} onCreateFromTemplate={onCreateFromTemplate} onCreateNote={async () => undefined} />
    {loading ? <div className="board-loading" aria-label="正在加载" /> : <DndContext sensors={sensors} onDragEnd={dragEnd}><div className="board-columns">{groups.map((group) => {
      const defaults = boardGroupTaskDefaults(effectiveGroup, group.value, defaultTaskDate, timeZone)
      return <BoardColumn key={group.id} group={group} mutable={mutable} onSelect={onSelect} onCreate={defaults ? (taskTitle) => onCreateTask({ title: taskTitle, ...defaults }) : undefined} onOpenMenu={(task, anchor, anchorPoint) => setMenuState(contextMenuState(task, anchor, anchorPoint))} />
    })}</div></DndContext>}
    <TaskViewActionsMenu state={menuState} tasks={tasks} lists={lists} tags={tags} weekStartsOn={weekStartsOn} timeZone={timeZone} focusMinutes={settings?.focus?.focusMinutes ?? 25} onClose={() => setMenuState(null)} onSelect={onSelect} onUpdate={(task, patch) => onUpdate(task.id, patch, task.revision)} onRelocate={onRelocate} onToggleCompletion={onToggleCompletion} onAbandonTask={onAbandonTask} onSkipTaskOccurrence={onSkipTaskOccurrence} onRestoreTask={onRestoreTask} onRemoveTask={onRemoveTask} onOpenSubtask={onOpenSubtask} onStartTaskFocus={onStartTaskFocus} onDuplicateTask={onDuplicateTask} onCopyTaskLink={onCopyTaskLink} onOpenTaskStickyNote={onOpenTaskStickyNote} onConvertTaskToNote={onConvertTaskToNote} onCreateTag={onCreateTag} />
  </section>
}

export function boardGroupTaskDefaults(mode: GroupMode, value: string | null, defaultTaskDate: string | null | undefined, timeZone: string, now = new Date()): Partial<CreateTaskInput> | null {
  let result: Partial<CreateTaskInput> = defaultTaskDate ? { ...buildAllDayPatch(defaultTaskDate, timeZone), timezone: timeZone } : {}
  if (mode === 'custom') result.sectionId = value
  if (mode === 'list') {
    if (!value) return null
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
    if (!defaults) return null
    const { allDay, localDate, startAt, dueAt, timezone } = defaults
    return { allDay, localDate, startAt, dueAt, timezone }
  }
  return null
}

function BoardColumn({ group, mutable, onSelect, onCreate, onOpenMenu }: { group: TaskGroup; mutable: boolean; onSelect: (id: string) => void; onCreate?: (title: string) => Promise<unknown>; onOpenMenu: (task: TaskDTO, anchor: HTMLButtonElement, anchorPoint: { x: number; y: number } | null) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `board-column:${group.id}`, disabled: !mutable })
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const label = group.title || '任务'
  const submit = async () => {
    if (!onCreate || !title.trim() || saving) return
    setSaving(true)
    try { await onCreate(title.trim()); setTitle(''); setAdding(false) }
    catch { /* The app-level mutation reports the error; keep the draft for retry. */ }
    finally { setSaving(false) }
  }
  return <section ref={setNodeRef} className={`board-column${isOver ? ' over' : ''}`} aria-labelledby={`board-${group.id}`}>
    <header><Flag size={15} aria-hidden="true" /><div><h2 id={`board-${group.id}`}>{label}</h2><p>{mutable ? '可拖动任务调整分组' : '此分组通过任务属性修改'}</p></div>{onCreate && <button className="board-column-add" type="button" aria-label={`在${label}中添加任务`} onClick={() => setAdding(true)}><Plus size={15} /></button>}<span>{group.tasks.length}</span></header>
    <div className="board-items">
      {adding && <form className="board-column-composer" onSubmit={(event) => { event.preventDefault(); void submit() }}><input autoFocus aria-label={`在${label}中添加任务`} value={title} disabled={saving} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); setTitle(''); setAdding(false) } }} placeholder="任务名称" /><button type="submit" disabled={saving || !title.trim()} aria-label="保存任务"><Check size={14} /></button><button type="button" disabled={saving} aria-label="取消添加" onClick={() => { setTitle(''); setAdding(false) }}><X size={14} /></button></form>}
      {group.tasks.map((task) => <BoardCard key={task.id} task={task} draggable={mutable} onSelect={() => onSelect(task.id)} onOpenMenu={onOpenMenu} />)}{group.tasks.length === 0 && !adding && <div className="board-empty">{mutable ? '拖动任务到这里' : '暂无任务'}</div>}
    </div>
  </section>
}

function BoardCard({ task, draggable, onSelect, onOpenMenu }: { task: TaskDTO; draggable: boolean; onSelect: () => void; onOpenMenu: (task: TaskDTO, anchor: HTMLButtonElement, anchorPoint: { x: number; y: number } | null) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `board-task:${task.id}`, disabled: !draggable })
  const keyboardMenu = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    onOpenMenu(task, event.currentTarget, null)
  }
  return <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform) }} className={`board-card${isDragging ? ' dragging' : ''}`}>
    <button className="board-card-main" onClick={onSelect} onContextMenu={(event) => { event.preventDefault(); onOpenMenu(task, event.currentTarget, { x: event.clientX, y: event.clientY }) }} onKeyDown={keyboardMenu}><strong><Flag className={`priority-indicator priority-${task.priority}`} size={13} aria-hidden="true" />{task.title}</strong>{task.parentPath.length > 0 && <small className="parent-path">{task.parentPath.map((parent) => parent.title).join(' › ')}</small>}<span>{(task.dueAt || task.localDate) && <small><CalendarClock size={12} />{formatDate(task.dueAt, task.localDate)}</small>}{task.checkItems.length > 0 && <small>{task.checkItems.filter((item) => item.completed).length}/{task.checkItems.length}</small>}</span>{task.tags.length > 0 && <span className="board-tags">{task.tags.slice(0, 2).map((tag) => <i key={tag.id} style={{ '--tag-color': tag.color } as React.CSSProperties}>{tag.name}</i>)}</span>}</button>
    <button className="board-card-menu" type="button" aria-label={`任务操作：${task.title}`} onClick={(event) => onOpenMenu(task, event.currentTarget, null)} onKeyDown={keyboardMenu}><MoreHorizontal size={15} /></button>
    {draggable && <button className="board-drag" {...attributes} {...listeners} aria-label={`拖动任务：${task.title}`}><GripVertical size={15} /></button>}
  </article>
}
