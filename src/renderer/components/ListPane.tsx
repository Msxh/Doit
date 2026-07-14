import { useEffect, useMemo, useRef, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useVirtualizer } from '@tanstack/react-virtual'
import { CalendarClock, Check, Circle, FileText, GripVertical, ListFilter, Plus, SearchX, Trash2 } from 'lucide-react'
import type { EntityKind, NoteDTO, Priority, TaskDTO, ViewId } from '../../shared/types'
import { formatDate } from '../api'
import { useAppStore } from '../store'

type Selection = { kind: EntityKind; id: string } | null

interface Props {
  title: string
  view: ViewId
  loading: boolean
  tasks: TaskDTO[]
  notes: NoteDTO[]
  selection: Selection
  onSelect: (selection: Selection) => void
  onCreateTask: (title: string) => Promise<unknown>
  onCreateNote: (title: string) => Promise<unknown>
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onReorder: (task: TaskDTO, position: number) => Promise<void>
  onEmptyTrash: () => Promise<void>
}

export default function ListPane(props: Props) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<EntityKind>('task')
  const [submitting, setSubmitting] = useState(false)
  const [sort, setSort] = useState<'manual' | 'due' | 'priority' | 'title'>('manual')
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => { if (quickAddSignal) inputRef.current?.focus() }, [quickAddSignal])

  const sortedTasks = useMemo(() => {
    const items = [...props.tasks]
    if (sort === 'due') items.sort((a, b) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999'))
    if (sort === 'priority') items.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
    if (sort === 'title') items.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
    return items
  }, [props.tasks, sort])

  const items = useMemo(() => [
    ...sortedTasks.map((task) => ({ key: `task:${task.id}`, kind: 'task' as const, task })),
    ...props.notes.map((note) => ({ key: `note:${note.id}`, kind: 'note' as const, note }))
  ], [sortedTasks, props.notes])

  const virtualizer = useVirtualizer({ count: items.length, getScrollElement: () => scrollRef.current, estimateSize: () => 56, overscan: 12 })
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))

  const add = async () => {
    if (!title.trim() || submitting) return
    setSubmitting(true)
    try {
      if (kind === 'task') await props.onCreateTask(title.trim())
      else await props.onCreateNote(title.trim())
      setTitle('')
      inputRef.current?.focus()
    } finally { setSubmitting(false) }
  }

  const dragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return
    const active = props.tasks.find((task) => `task:${task.id}` === event.active.id)
    const target = props.tasks.find((task) => `task:${task.id}` === event.over!.id)
    if (!active || !target) return
    const from = props.tasks.indexOf(active)
    const to = props.tasks.indexOf(target)
    props.onReorder(active, target.position + (from < to ? 0.5 : -0.5))
  }

  return (
    <section className="list-pane" aria-labelledby="list-title">
      <header className="list-header">
        <div>
          <h1 id="list-title">{props.title}</h1>
          <span>{props.tasks.length + props.notes.length} 项</span>
        </div>
        <div className="list-actions">
          {props.view === 'trash' && items.length > 0 && <button className="danger-button" onClick={() => { if (window.confirm('永久删除回收站中的全部内容？此操作无法撤销。')) props.onEmptyTrash() }}><Trash2 size={15} />清空</button>}
          <label className="sort-control" title="排序方式"><ListFilter size={16} /><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="排序方式"><option value="manual">手动排序</option><option value="due">按日期</option><option value="priority">按优先级</option><option value="title">按标题</option></select></label>
        </div>
      </header>

      {!['completed', 'trash'].includes(props.view) && (
        <div className="quick-add">
          <div className="quick-kind" role="group" aria-label="新增类型">
            <button className={kind === 'task' ? 'active' : ''} onClick={() => setKind('task')}>任务</button>
            <button className={kind === 'note' ? 'active' : ''} onClick={() => setKind('note')}>笔记</button>
          </div>
          <Plus size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') add() }}
            placeholder={kind === 'task' ? '添加任务，按 Enter 保存' : '添加一条笔记'}
            aria-label={kind === 'task' ? '新任务标题' : '新笔记标题'}
          />
          <button className="quick-submit" onClick={add} disabled={!title.trim() || submitting} aria-label="保存">
            {submitting ? <span className="spinner" /> : <Check size={17} />}
          </button>
        </div>
      )}

      {props.loading ? <ListSkeleton /> : items.length === 0 ? <EmptyState view={props.view} onAdd={() => inputRef.current?.focus()} /> : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={sortedTasks.map((task) => `task:${task.id}`)} strategy={verticalListSortingStrategy}>
            <div className="item-scroll" ref={scrollRef}>
              <div className="virtual-list" style={{ height: virtualizer.getTotalSize() }}>
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const item = items[virtualRow.index]
                  return (
                    <div key={item.key} className="virtual-row" style={{ transform: `translateY(${virtualRow.start}px)`, height: virtualRow.size }}>
                      {item.kind === 'task' ? (
                        <TaskRow task={item.task} selected={props.selection?.kind === 'task' && props.selection.id === item.task.id} onSelect={() => props.onSelect({ kind: 'task', id: item.task.id })} onToggleCompletion={() => props.onToggleCompletion(item.task)} />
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
    </section>
  )
}

function TaskRow({ task, selected, onSelect, onToggleCompletion }: { task: TaskDTO; selected: boolean; onSelect: () => void; onToggleCompletion: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `task:${task.id}` })
  const completionLabel = task.status === 'active'
    ? `完成任务：${task.title}`
    : task.status === 'completed'
      ? `恢复为未完成：${task.title}`
      : '任务状态：已删除'
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`item-row task-row status-${task.status}${selected ? ' selected' : ''}${isDragging ? ' dragging' : ''}`} onClick={onSelect} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect() } }} role="button" tabIndex={0} aria-current={selected ? 'true' : undefined}>
      <button disabled={task.status === 'deleted'} className={`task-check status-${task.status} priority-${task.priority}`} onClick={(event) => { event.stopPropagation(); onToggleCompletion() }} onKeyDown={(event) => event.stopPropagation()} aria-label={completionLabel} title={task.status === 'completed' ? '恢复为未完成' : undefined}>
        {task.status === 'completed' ? <Check size={14} /> : <Circle size={16} />}
      </button>
      <div className="item-body">
        <div className="item-title" title={task.title}>{task.title}</div>
        <div className="item-meta">
          {(task.dueAt || task.localDate) && <span className="date-meta"><CalendarClock size={13} />{formatDate(task.dueAt, task.localDate)}</span>}
          {task.tags.slice(0, 2).map((tag) => <span className="tag-chip" key={tag.id}>{tag.name}</span>)}
          {task.subtasks.length > 0 && <span>{task.subtasks.filter((item) => item.completed).length}/{task.subtasks.length}</span>}
        </div>
      </div>
      <button className="drag-handle" {...attributes} {...listeners} onClick={(event) => event.stopPropagation()} aria-label={`拖动排序：${task.title}`}><GripVertical size={16} /></button>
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

function priorityRank(priority: Priority): number {
  return ({ high: 0, medium: 1, low: 2, none: 3 })[priority]
}
