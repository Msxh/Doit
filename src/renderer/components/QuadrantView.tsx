import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, GripVertical, MoreHorizontal, RotateCw } from 'lucide-react'
import { PRIORITY_META, priorityClass } from '../../shared/priority'
import type { ListDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import {
  getQuadrant,
  getQuadrantDateGroup,
  quadrantPatch,
  type QuadrantDateGroup,
  type QuadrantId
} from '../../shared/quadrant'
import { compareQuadrantTasks, formatQuadrantDueDate } from '../quadrantPresentation'
import ListIcon from './ListIcon'

interface Props {
  tasks: TaskDTO[]
  lists: ListDTO[]
  taskLoading: boolean
  listLoading: boolean
  taskError: boolean
  listError: boolean
  retrying: boolean
  onRetry: () => Promise<void>
  onSelect: (id: string) => void
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onShowRules: (trigger: HTMLElement) => void
  now?: Date
}

const QUADRANTS: Array<{ id: QuadrantId; title: string; number: string }> = [
  { id: 'important-urgent', title: '重要且紧急', number: 'I' },
  { id: 'important-not-urgent', title: '重要不紧急', number: 'II' },
  { id: 'not-important-urgent', title: '不重要但紧急', number: 'III' },
  { id: 'not-important-not-urgent', title: '不重要不紧急', number: 'IV' }
]

const DATE_GROUPS: Array<{ id: QuadrantDateGroup; title: string }> = [
  { id: 'overdue', title: '过期' },
  { id: 'today', title: '今天' },
  { id: 'tomorrow', title: '明天' },
  { id: 'later', title: '更远' },
  { id: 'no-date', title: '无日期' }
]

type GroupedTasks = Record<QuadrantId, Record<QuadrantDateGroup, TaskDTO[]>>

export default function QuadrantView({
  tasks,
  lists,
  taskLoading,
  listLoading,
  taskError,
  listError,
  retrying,
  onRetry,
  onSelect,
  onUpdate,
  onToggleCompletion,
  onShowRules,
  now
}: Props) {
  const currentNow = useQuadrantNow(now)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor))
  const grouped = useMemo(() => groupTasks(tasks, currentNow), [tasks, currentNow])
  const listById = useMemo(() => new Map(lists.map((list) => [list.id, list])), [lists])
  const groupKeys = useMemo(() => QUADRANTS.flatMap((quadrant) => DATE_GROUPS
    .filter((group) => grouped[quadrant.id][group.id].length > 0)
    .map((group) => `${quadrant.id}:${group.id}`)), [grouped])
  const groupKeySignature = groupKeys.join('|')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [menuOpen, setMenuOpen] = useState(false)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const valid = new Set(groupKeys)
    setCollapsed((current) => {
      const next = new Set([...current].filter((key) => valid.has(key)))
      return next.size === current.size ? current : next
    })
  }, [groupKeySignature])

  useEffect(() => {
    if (!menuOpen) return
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus())
    const close = (event: PointerEvent) => {
      const target = event.target as Node
      if (!menuRef.current?.contains(target) && !moreButtonRef.current?.contains(target)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menuOpen])

  const move = async (task: TaskDTO, target: QuadrantId) => {
    if (getQuadrant(task, currentNow) === target) return
    await onUpdate(task.id, quadrantPatch(target, currentNow), task.revision)
  }

  const onDragEnd = (event: DragEndEvent) => {
    const task = tasks.find((item) => item.id === event.active.id)
    const target = event.over?.id as QuadrantId | undefined
    if (task && target && QUADRANTS.some((item) => item.id === target)) void move(task, target).catch(() => undefined)
  }

  const toggleGroup = (key: string) => setCollapsed((current) => {
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      setMenuOpen(false)
      moreButtonRef.current?.focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const offset = event.key === 'ArrowDown' ? 1 : -1
      items[(index + offset + items.length) % items.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (event.key === 'Tab') {
      setMenuOpen(false)
    }
  }

  return (
    <section className="feature-view quadrant-view" aria-labelledby="quadrant-title">
      <header className="quadrant-header">
        <h1 id="quadrant-title" data-detail-focus-fallback tabIndex={-1}>四象限</h1>
        {listError && !taskError && (
          <div className="quadrant-list-warning" role="status">
            清单信息加载失败
            <button onClick={() => void onRetry()} disabled={retrying} aria-busy={retrying}>{retrying ? '重试中…' : '重试'}</button>
          </div>
        )}
        <button
          ref={moreButtonRef}
          className="quadrant-more"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="四象限更多操作"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <MoreHorizontal size={19} />
        </button>
        {menuOpen && (
          <div ref={menuRef} className="quadrant-menu" role="menu" aria-label="四象限操作" onKeyDown={onMenuKeyDown}>
            <button role="menuitem" onClick={() => { setCollapsed(new Set()); setMenuOpen(false); requestAnimationFrame(() => moreButtonRef.current?.focus()) }}>全部展开</button>
            <button role="menuitem" onClick={() => { setCollapsed(new Set(groupKeys)); setMenuOpen(false); requestAnimationFrame(() => moreButtonRef.current?.focus()) }}>全部折叠</button>
            <button role="menuitem" onClick={() => {
              setMenuOpen(false)
              if (moreButtonRef.current) onShowRules(moreButtonRef.current)
            }}>四象限规则说明</button>
          </div>
        )}
      </header>

      {taskError ? (
        <div className="quadrant-error" role="alert">
          <strong>任务加载失败</strong>
          <span>请检查本地数据后重试。</span>
          <button onClick={() => void onRetry()} disabled={retrying} aria-busy={retrying}>
            <RotateCw size={14} className={retrying ? 'spinning' : ''} />{retrying ? '重试中…' : '重新加载'}
          </button>
        </div>
      ) : taskLoading ? (
        <div className="quadrant-grid" aria-label="正在加载四象限">
          {QUADRANTS.map((quadrant) => <QuadrantSkeleton key={quadrant.id} quadrant={quadrant} />)}
        </div>
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="quadrant-grid">
            {QUADRANTS.map((quadrant) => (
              <QuadrantColumn
                key={quadrant.id}
                quadrant={quadrant}
                groups={grouped[quadrant.id]}
                collapsed={collapsed}
                hideLists={listLoading || listError}
                listById={listById}
                now={currentNow}
                onToggleGroup={toggleGroup}
                onSelect={onSelect}
                onToggleCompletion={onToggleCompletion}
              />
            ))}
          </div>
        </DndContext>
      )}
    </section>
  )
}

function QuadrantColumn({ quadrant, groups, collapsed, hideLists, listById, now, onToggleGroup, onSelect, onToggleCompletion }: {
  quadrant: typeof QUADRANTS[number]
  groups: Record<QuadrantDateGroup, TaskDTO[]>
  collapsed: Set<string>
  hideLists: boolean
  listById: Map<string, ListDTO>
  now: Date
  onToggleGroup: (key: string) => void
  onSelect: (id: string) => void
  onToggleCompletion: (task: TaskDTO) => Promise<void>
}) {
  const { setNodeRef, isOver } = useDroppable({ id: quadrant.id })
  return (
    <section ref={setNodeRef} className={`quadrant-column quadrant-${quadrant.id}${isOver ? ' over' : ''}`} aria-labelledby={`q-${quadrant.id}`}>
      <header className="quadrant-column-header">
        <span className="quadrant-number" aria-hidden="true">{quadrant.number}</span>
        <h2 id={`q-${quadrant.id}`}>{quadrant.title}</h2>
      </header>
      <div className="quadrant-items">
        {DATE_GROUPS.map((group) => {
          const groupTasks = groups[group.id]
          if (groupTasks.length === 0) return null
          const key = `${quadrant.id}:${group.id}`
          return (
            <QuadrantGroup
              key={key}
              id={key}
              title={group.title}
              dateGroup={group.id}
              tasks={groupTasks}
              collapsed={collapsed.has(key)}
              hideLists={hideLists}
              listById={listById}
              now={now}
              onToggle={() => onToggleGroup(key)}
              onSelect={onSelect}
              onToggleCompletion={onToggleCompletion}
            />
          )
        })}
      </div>
    </section>
  )
}

function QuadrantGroup({ id, title, dateGroup, tasks, collapsed, hideLists, listById, now, onToggle, onSelect, onToggleCompletion }: {
  id: string
  title: string
  dateGroup: QuadrantDateGroup
  tasks: TaskDTO[]
  collapsed: boolean
  hideLists: boolean
  listById: Map<string, ListDTO>
  now: Date
  onToggle: () => void
  onSelect: (id: string) => void
  onToggleCompletion: (task: TaskDTO) => Promise<void>
}) {
  const contentId = `quadrant-group-${id}`
  return (
    <section className="quadrant-group">
      <h3>
        <button onClick={onToggle} aria-expanded={!collapsed} aria-controls={contentId}>
          <ChevronDown size={13} className={collapsed ? 'collapsed' : ''} />
          <span>{title}</span>
          <small>{tasks.length}</small>
        </button>
      </h3>
      <div id={contentId} hidden={collapsed}>
        {tasks.map((task) => (
          <QuadrantTaskRow
            key={task.id}
            task={task}
            list={hideLists ? undefined : listById.get(task.listId)}
            overdue={dateGroup === 'overdue'}
            now={now}
            onSelect={() => onSelect(task.id)}
            onToggleCompletion={() => onToggleCompletion(task)}
          />
        ))}
      </div>
    </section>
  )
}

function QuadrantTaskRow({ task, list, overdue, now, onSelect, onToggleCompletion }: {
  task: TaskDTO
  list?: ListDTO
  overdue: boolean
  now: Date
  onSelect: () => void
  onToggleCompletion: () => Promise<void>
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id })
  const due = formatQuadrantDueDate(task, now)
  return (
    <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform) }} className={`quadrant-task${isDragging ? ' dragging' : ''}`}>
      <button className={`quadrant-task-check ${priorityClass(task.priority)}`} onClick={() => void onToggleCompletion()} aria-label={`完成“${task.title}”，${PRIORITY_META[task.priority].label}`} />
      <button className="quadrant-task-main" onClick={onSelect}>
        <span className="quadrant-task-title">{task.title}</span>
        {(list || due) && (
          <span className="quadrant-task-meta">
            {list && <span className="quadrant-task-list"><ListIcon icon={list.icon} size={12} decorative /><span className="quadrant-task-list-name">{list.name}</span></span>}
            {due && <span className={`quadrant-task-date${overdue ? ' overdue' : ''}`}>{due}</span>}
          </span>
        )}
      </button>
      <button className="quadrant-drag" {...attributes} {...listeners} aria-label={`拖动“${task.title}”`}><GripVertical size={14} /></button>
    </article>
  )
}

function QuadrantSkeleton({ quadrant }: { quadrant: typeof QUADRANTS[number] }) {
  return (
    <section className={`quadrant-column quadrant-${quadrant.id}`} aria-hidden="true">
      <header className="quadrant-column-header"><span className="quadrant-number">{quadrant.number}</span><h2>{quadrant.title}</h2></header>
      <div className="quadrant-skeleton-row" />
      <div className="quadrant-skeleton-row short" />
    </section>
  )
}

function groupTasks(tasks: TaskDTO[], now: Date): GroupedTasks {
  const grouped = Object.fromEntries(QUADRANTS.map((quadrant) => [quadrant.id, emptyDateGroups()])) as GroupedTasks
  tasks.forEach((task) => {
    grouped[getQuadrant(task, now)][getQuadrantDateGroup(task, now)].push(task)
  })
  QUADRANTS.forEach((quadrant) => DATE_GROUPS.forEach((group) => grouped[quadrant.id][group.id].sort(compareQuadrantTasks)))
  return grouped
}

function emptyDateGroups(): Record<QuadrantDateGroup, TaskDTO[]> {
  return { overdue: [], today: [], tomorrow: [], later: [], 'no-date': [] }
}

function useQuadrantNow(override?: Date): Date {
  const [current, setCurrent] = useState(() => new Date())
  useEffect(() => {
    if (override) return
    let timer = 0
    const schedule = () => {
      const now = new Date()
      const next = new Date(now)
      next.setHours(24, 0, 0, 50)
      timer = window.setTimeout(() => { setCurrent(new Date()); schedule() }, next.getTime() - now.getTime())
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [override])
  return override ?? current
}
