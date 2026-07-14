import { useMemo } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { CalendarClock, Flag, GripVertical } from 'lucide-react'
import type { Priority, TaskDTO, TaskPatchInput } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import { formatDate } from '../api'
import { useAppStore } from '../store'
import QuickAddBar from './QuickAddBar'

interface Props {
  title: string
  tasks: TaskDTO[]
  loading: boolean
  onSelect: (id: string) => void
  onCreateTask: (title: string) => Promise<unknown>
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onRefresh: () => Promise<void>
}

const COLUMN_HINTS: Record<Priority, string> = { high: '优先处理', medium: '稳步推进', low: '有空处理', none: '尚未安排' }
const COLUMNS: Array<{ id: Priority; title: string; hint: string }> = PRIORITY_ORDER.map((id) => ({ id, title: PRIORITY_META[id].label, hint: COLUMN_HINTS[id] }))

export default function BoardView({ title, tasks, loading, onSelect, onCreateTask, onUpdate, onRefresh }: Props) {
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor))
  const grouped = useMemo(() => Object.fromEntries(COLUMNS.map((column) => [column.id, tasks.filter((task) => task.priority === column.id).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.position - b.position)])) as Record<Priority, TaskDTO[]>, [tasks])

  const move = async (task: TaskDTO, priority: Priority) => {
    if (task.priority === priority) return
    try { await onUpdate(task.id, { priority }, task.revision) } catch { await onRefresh() }
  }

  const dragEnd = (event: DragEndEvent) => {
    const task = tasks.find((item) => `board-task:${item.id}` === event.active.id)
    const priority = String(event.over?.id ?? '').replace('board-column:', '') as Priority
    if (task && COLUMNS.some((column) => column.id === priority)) void move(task, priority)
  }

  return (
    <section className="board-view" aria-labelledby="board-title">
      <header className="list-header"><div><h1 id="board-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1><span>{tasks.length} 项</span></div></header>
      <QuickAddBar contentType="task" focusSignal={quickAddSignal} onCreateTask={onCreateTask} onCreateNote={async () => undefined} />
      {loading ? <div className="board-loading" aria-label="正在加载" /> : <DndContext sensors={sensors} onDragEnd={dragEnd}><div className="board-columns">{COLUMNS.map((column) => <BoardColumn key={column.id} column={column} tasks={grouped[column.id]} onSelect={onSelect} />)}</div></DndContext>}
    </section>
  )
}

function BoardColumn({ column, tasks, onSelect }: { column: typeof COLUMNS[number]; tasks: TaskDTO[]; onSelect: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `board-column:${column.id}` })
  return (
    <section ref={setNodeRef} className={`board-column priority-${column.id}${isOver ? ' over' : ''}`} aria-labelledby={`board-${column.id}`}>
      <header><Flag className={`priority-indicator priority-${column.id}`} size={15} aria-label={PRIORITY_META[column.id].label} /><div><h2 id={`board-${column.id}`}>{column.title}</h2><p>{column.hint}</p></div><span>{tasks.length}</span></header>
      <div className="board-items">{tasks.map((task) => <BoardCard key={task.id} task={task} onSelect={() => onSelect(task.id)} />)}{tasks.length === 0 && <div className="board-empty">拖动任务到这里</div>}</div>
    </section>
  )
}

function BoardCard({ task, onSelect }: { task: TaskDTO; onSelect: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `board-task:${task.id}` })
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform) }} className={`board-card${isDragging ? ' dragging' : ''}`}>
      <button className="board-card-main" onClick={onSelect}><strong><Flag className={`priority-indicator priority-${task.priority}`} size={13} aria-label={PRIORITY_META[task.priority].label} />{task.title}</strong><span>{(task.dueAt || task.localDate) && <small><CalendarClock size={12} />{formatDate(task.dueAt, task.localDate)}</small>}{task.subtasks.length > 0 && <small>{task.subtasks.filter((item) => item.completed).length}/{task.subtasks.length}</small>}</span>{task.tags.length > 0 && <span className="board-tags">{task.tags.slice(0, 2).map((tag) => <i key={tag.id}>{tag.name}</i>)}</span>}</button>
      <button className="board-drag" {...attributes} {...listeners} aria-label={`拖动任务：${task.title}`}><GripVertical size={15} /></button>
    </article>
  )
}
