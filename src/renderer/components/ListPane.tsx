import { useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useVirtualizer } from '@tanstack/react-virtual'
import { CalendarClock, Check, ChevronDown, ChevronRight, Circle, FileText, GripVertical, ListFilter, MoreHorizontal, Plus, SearchX, Trash2 } from 'lucide-react'
import type { EntityKind, ListContentType, ListDTO, NoteDTO, TagDTO, TaskDTO, TaskPatchInput, ViewId } from '../../shared/types'
import { PRIORITY_META, priorityClass } from '../../shared/priority'
import { formatDate } from '../api'
import { useAppStore } from '../store'
import QuickAddBar from './QuickAddBar'
import TaskActionsMenu from './TaskActionsMenu'

type Selection = { kind: EntityKind; id: string } | null
type ListItem =
  | { key: string; kind: 'task'; task: TaskDTO }
  | { key: string; kind: 'note'; note: NoteDTO }
  | { key: 'completed-heading'; kind: 'completed-heading' }

interface Props {
  title: string
  view: ViewId
  loading: boolean
  tasks: TaskDTO[]
  notes: NoteDTO[]
  lists: ListDTO[]
  tags: TagDTO[]
  weekStartsOn: 0 | 1
  timeZone: string
  contentType: ListContentType
  showCompletedSection: boolean
  completedCollapsed: boolean
  onToggleCompletedCollapsed: () => void
  selection: Selection
  onSelect: (selection: Selection) => void
  onCreateTask: (title: string) => Promise<unknown>
  onCreateNote: (title: string) => Promise<unknown>
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onUpdateTask: (task: TaskDTO, patch: TaskPatchInput) => Promise<unknown>
  onRemoveTask: (task: TaskDTO) => Promise<unknown>
  onRestoreTask: (task: TaskDTO) => Promise<unknown>
  onOpenSubtask: (task: TaskDTO) => void
  onReorder: (task: TaskDTO, position: number) => Promise<void>
  onEmptyTrash: () => Promise<void>
}

export default function ListPane(props: Props) {
  const [sort, setSort] = useState<'manual' | 'due' | 'priority' | 'title'>('manual')
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const focusQuickAdd = useAppStore((state) => state.focusQuickAdd)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [menuState, setMenuState] = useState<{ taskId: string; revision: number; anchor: HTMLButtonElement } | null>(null)

  useEffect(() => {
    if (!menuState) return
    const task = props.tasks.find((item) => item.id === menuState.taskId)
    if (!task || task.revision !== menuState.revision) setMenuState(null)
  }, [menuState, props.tasks])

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
  const sortedPrimaryTasks = useMemo(() => {
    const items = [...primaryTasks]
    if (sort === 'due') items.sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'))
    if (sort === 'priority') items.sort((a, b) => PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank)
    if (sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
    return items
  }, [primaryTasks, sort])

  const items = useMemo(() => {
    const next: ListItem[] = [
      ...sortedPrimaryTasks.map((task): ListItem => ({ key: `task:${task.id}`, kind: 'task', task })),
      ...props.notes.map((note): ListItem => ({ key: `note:${note.id}`, kind: 'note', note }))
    ]
    if (completedTasks.length > 0) {
      next.push({ key: 'completed-heading', kind: 'completed-heading' })
      if (!props.completedCollapsed) {
        next.push(...completedTasks.map((task): ListItem => ({ key: `task:${task.id}`, kind: 'task', task })))
      }
    }
    return next
  }, [completedTasks, props.completedCollapsed, props.notes, sortedPrimaryTasks])

  const virtualizer = useVirtualizer({ count: items.length, getScrollElement: () => scrollRef.current, estimateSize: (index) => items[index]?.kind === 'completed-heading' ? 36 : 42, overscan: 12 })
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))

  const dragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return
    const active = sortedPrimaryTasks.find((task) => `task:${task.id}` === event.active.id)
    const target = sortedPrimaryTasks.find((task) => `task:${task.id}` === event.over!.id)
    if (!active || !target) return
    const from = sortedPrimaryTasks.indexOf(active)
    const to = sortedPrimaryTasks.indexOf(target)
    props.onReorder(active, target.position + (from < to ? 0.5 : -0.5))
  }

  return (
    <section className="list-pane" aria-labelledby="list-title">
      <header className="list-header">
        <div>
          <h1 id="list-title" data-detail-focus-fallback tabIndex={-1}>{props.title}</h1>
          <span>{primaryTasks.length + props.notes.length} 项</span>
        </div>
        <div className="list-actions">
          {props.view === 'trash' && items.length > 0 && <button className="danger-button" onClick={() => { if (window.confirm('永久删除回收站中的全部内容？此操作无法撤销。')) props.onEmptyTrash() }}><Trash2 size={15} />清空</button>}
          <label className="sort-control" title="排序方式"><ListFilter size={16} /><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="排序方式"><option value="manual">手动排序</option><option value="due">按日期</option><option value="priority">按优先级</option><option value="title">按标题</option></select></label>
        </div>
      </header>

      {!['completed', 'trash'].includes(props.view) && (
        <QuickAddBar contentType={props.contentType} focusSignal={quickAddSignal} onCreateTask={props.onCreateTask} onCreateNote={props.onCreateNote} />
      )}

      {props.loading ? <ListSkeleton /> : items.length === 0 ? <EmptyState view={props.view} onAdd={focusQuickAdd} /> : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={sortedPrimaryTasks.filter((task) => task.status === 'active').map((task) => `task:${task.id}`)} strategy={verticalListSortingStrategy}>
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
                      ) : item.kind === 'task' ? (
                        <TaskRow task={item.task} selected={props.selection?.kind === 'task' && props.selection.id === item.task.id} menuOpen={menuState?.taskId === item.task.id} onSelect={() => props.onSelect({ kind: 'task', id: item.task.id })} onToggleCompletion={() => props.onToggleCompletion(item.task)} onOpenMenu={(anchor) => setMenuState({ taskId: item.task.id, revision: item.task.revision, anchor })} />
                      ) : (
                        <NoteRow note={item.note} selected={props.selection?.kind === 'note' && props.selection.id === item.note.id} onSelect={() => props.onSelect({ kind: 'note', id: item.note.id })} />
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
        return task ? <TaskActionsMenu task={task} anchor={menuState.anchor} lists={props.lists} tags={props.tags} weekStartsOn={props.weekStartsOn} timeZone={props.timeZone} onClose={() => setMenuState(null)} onUpdate={(patch) => props.onUpdateTask(task, patch)} onComplete={() => props.onToggleCompletion(task)} onRestore={() => props.onRestoreTask(task)} onRemove={() => props.onRemoveTask(task)} onOpenSubtask={() => props.onOpenSubtask(task)} /> : null
      })()}
    </section>
  )
}

function TaskRow({ task, selected, menuOpen, onSelect, onToggleCompletion, onOpenMenu }: { task: TaskDTO; selected: boolean; menuOpen: boolean; onSelect: () => void; onToggleCompletion: () => void; onOpenMenu: (anchor: HTMLButtonElement) => void }) {
  const sortable = task.status === 'active'
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `task:${task.id}`, disabled: !sortable })
  const completionLabel = task.status === 'active'
    ? `完成任务：${task.title}，${PRIORITY_META[task.priority].label}`
    : task.status === 'completed'
      ? `恢复为未完成：${task.title}，${PRIORITY_META[task.priority].label}`
      : `任务状态：已删除，${PRIORITY_META[task.priority].label}`
  const overdue = isTaskOverdue(task)
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`item-row task-row status-${task.status}${selected ? ' selected' : ''}${isDragging ? ' dragging' : ''}${menuOpen ? ' menu-open' : ''}`} data-entity-id={task.id}>
      <button disabled={task.status === 'deleted'} className={`task-check status-${task.status} ${priorityClass(task.priority)}`} onClick={(event) => { event.stopPropagation(); onToggleCompletion() }} onKeyDown={(event) => event.stopPropagation()} aria-label={completionLabel} title={task.status === 'completed' ? '恢复为未完成' : undefined}>
        {task.status === 'completed' ? <Check size={14} /> : <Circle size={16} />}
      </button>
      <button className="item-row-main" onClick={onSelect} aria-current={selected ? 'true' : undefined}>
      <div className="item-body">
        <div className="item-title" title={task.title}>{task.title}</div>
        <div className="item-meta">
          {(task.dueAt || task.localDate) && <span className={`date-meta${overdue ? ' overdue' : ''}`}><CalendarClock size={13} />{formatDate(task.dueAt, task.localDate)}</span>}
          {task.tags.slice(0, 2).map((tag) => <span className="tag-chip" key={tag.id}>{tag.name}</span>)}
          {task.subtasks.length > 0 && <span>{task.subtasks.filter((item) => item.completed).length}/{task.subtasks.length}</span>}
        </div>
      </div>
      </button>
      <button className="task-more" onClick={(event) => { event.stopPropagation(); onOpenMenu(event.currentTarget) }} aria-label={`更多操作：${task.title}`} aria-haspopup="menu" aria-expanded={menuOpen}><MoreHorizontal size={16} /></button>
      {sortable && <button className="drag-handle" {...attributes} {...listeners} onClick={(event) => event.stopPropagation()} aria-label={`拖动排序：${task.title}`}><GripVertical size={16} /></button>}
    </article>
  )
}

function NoteRow({ note, selected, onSelect }: { note: NoteDTO; selected: boolean; onSelect: () => void }) {
  return (
    <article className={`item-row note-row${selected ? ' selected' : ''}`} onClick={onSelect} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect() } }} role="button" tabIndex={0} aria-current={selected ? 'true' : undefined}>
      <span className="note-icon" aria-hidden="true"><FileText size={17} /></span>
      <div className="item-body"><div className="item-title" title={note.title}>{note.title}</div><div className="item-meta"><span>笔记</span>{note.tags.slice(0, 2).map((tag) => <span className="tag-chip" key={tag.id}>{tag.name}</span>)}</div></div>
    </article>
  )
}

function EmptyState({ view, onAdd }: { view: ViewId; onAdd: () => void }) {
  const readOnly = view === 'completed' || view === 'trash'
  return (
    <div className="empty-state">
      <span className="empty-illustration"><SearchX size={28} /></span>
      <h2>{readOnly ? '这里还没有内容' : '从一件小事开始'}</h2>
      <p>{readOnly ? '完成或删除的任务会出现在这里。' : '把脑海中的事项先记录下来，再慢慢安排。'}</p>
      {!readOnly && <button className="primary-button" onClick={onAdd}><Plus size={16} />添加第一项</button>}
    </div>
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

function isTaskOverdue(task: TaskDTO, now = new Date()): boolean {
  if (task.status !== 'active') return false
  if (task.localDate) return task.localDate < now.toLocaleDateString('sv-SE')
  return Boolean(task.dueAt && new Date(task.dueAt).getTime() < now.getTime())
}
