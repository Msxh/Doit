import { useMemo } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { CalendarClock, GripVertical, LayoutGrid } from 'lucide-react'
import type { TaskDTO, TaskPatchInput } from '../../shared/types'
import { getQuadrant, quadrantPatch, type QuadrantId } from '../../shared/quadrant'
import { formatDate } from '../api'

interface Props {
  tasks: TaskDTO[]
  onSelect: (id: string) => void
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
}

const QUADRANTS: Array<{ id: QuadrantId; title: string; subtitle: string; number: string }> = [
  { id: 'important-urgent', title: '重要且紧急', subtitle: '立即处理', number: '01' },
  { id: 'important-not-urgent', title: '重要不紧急', subtitle: '规划时间', number: '02' },
  { id: 'not-important-urgent', title: '紧急不重要', subtitle: '快速处理或委派', number: '03' },
  { id: 'not-important-not-urgent', title: '不重要不紧急', subtitle: '稍后再看', number: '04' }
]

export default function QuadrantView({ tasks, onSelect, onUpdate }: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor))
  const grouped = useMemo(() => Object.fromEntries(QUADRANTS.map((quadrant) => [quadrant.id, tasks.filter((task) => getQuadrant(task) === quadrant.id)])) as Record<QuadrantId, TaskDTO[]>, [tasks])

  const move = async (task: TaskDTO, target: QuadrantId) => {
    if (getQuadrant(task) === target) return
    await onUpdate(task.id, quadrantPatch(target), task.revision)
  }
  const onDragEnd = (event: DragEndEvent) => {
    const task = tasks.find((item) => item.id === event.active.id)
    const target = event.over?.id as QuadrantId | undefined
    if (task && target && QUADRANTS.some((item) => item.id === target)) move(task, target)
  }

  return (
    <section className="feature-view quadrant-view" aria-labelledby="quadrant-title">
      <header className="feature-header">
        <div><span className="eyebrow"><LayoutGrid size={14} />决策视图</span><h1 id="quadrant-title">四象限</h1><p>高优先级代表重要，今天或逾期代表紧急。</p></div>
        <div className="view-stat"><strong>{tasks.length}</strong><span>待处理</span></div>
      </header>
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="quadrant-grid">
          {QUADRANTS.map((quadrant) => <QuadrantColumn key={quadrant.id} quadrant={quadrant} tasks={grouped[quadrant.id]} onSelect={onSelect} onMove={move} />)}
        </div>
      </DndContext>
    </section>
  )
}

function QuadrantColumn({ quadrant, tasks, onSelect, onMove }: {
  quadrant: typeof QUADRANTS[number]; tasks: TaskDTO[]; onSelect: (id: string) => void; onMove: (task: TaskDTO, target: QuadrantId) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: quadrant.id })
  return (
    <section ref={setNodeRef} className={`quadrant-column quadrant-${quadrant.id}${isOver ? ' over' : ''}`} aria-labelledby={`q-${quadrant.id}`}>
      <header><span className="quadrant-number">{quadrant.number}</span><div><h2 id={`q-${quadrant.id}`}>{quadrant.title}</h2><p>{quadrant.subtitle}</p></div><span className="quadrant-count">{tasks.length}</span></header>
      <div className="quadrant-items">
        {tasks.map((task) => <QuadrantCard key={task.id} task={task} onSelect={() => onSelect(task.id)} onMove={(target) => onMove(task, target)} />)}
        {tasks.length === 0 && <div className="quadrant-empty">拖动任务到这里</div>}
      </div>
    </section>
  )
}

function QuadrantCard({ task, onSelect, onMove }: { task: TaskDTO; onSelect: () => void; onMove: (target: QuadrantId) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id })
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform) }} className={`quadrant-card${isDragging ? ' dragging' : ''}`}>
      <button className="quadrant-card-main" onClick={onSelect}>
        <span className={`priority-bar priority-${task.priority}`} />
        <span className="quadrant-card-content"><strong>{task.title}</strong>{(task.dueAt || task.localDate) && <small><CalendarClock size={12} />{formatDate(task.dueAt, task.localDate)}</small>}</span>
      </button>
      <select value={getQuadrant(task)} onChange={(event) => onMove(event.target.value as QuadrantId)} aria-label={`移动“${task.title}”到其他象限`}>
        {QUADRANTS.map((quadrant) => <option key={quadrant.id} value={quadrant.id}>{quadrant.title}</option>)}
      </select>
      <button className="quadrant-drag" {...attributes} {...listeners} aria-label={`拖动“${task.title}”`}><GripVertical size={15} /></button>
    </article>
  )
}

