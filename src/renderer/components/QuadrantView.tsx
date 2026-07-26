import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDownAZ, Check, ChevronDown, FileText, Flag, GripVertical, Inbox, ListChecks, MoreHorizontal, Paperclip, Pencil, Plus, RotateCw } from 'lucide-react'
import { PRIORITY_META, PRIORITY_ORDER, priorityClass } from '../../shared/priority'
import type { CreateTaskInput, ListDTO, Priority, QuadrantRulesDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import {
  getQuadrantWithRules,
  quadrantName,
  quadrantPatch,
  QUADRANT_ORDER,
  resolveQuadrantOrder,
  type QuadrantId
} from '../../shared/quadrant'
import { compareQuadrantTasks, formatQuadrantDueDate } from '../quadrantPresentation'
import ListIcon from './ListIcon'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'
import TaskSchedulePicker, { type TaskScheduleValue } from './TaskSchedulePicker'
import { runtimeTimeZone } from '../taskDates'

interface Props {
  tasks: TaskDTO[]
  lists: ListDTO[]
  rules: QuadrantRulesDTO
  taskLoading: boolean
  listLoading: boolean
  taskError: boolean
  listError: boolean
  retrying: boolean
  onRetry: () => Promise<void>
  onSelect: (id: string) => void
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onAssignTask: (taskId: string, quadrant: QuadrantId) => Promise<void>
  onCreateTask: (quadrant: QuadrantId, input: CreateTaskInput) => Promise<TaskDTO>
  onShowRules: (trigger: HTMLElement) => void
  now?: Date
}

interface QuadrantMeta { id: QuadrantId; title: string; number: string }
// TickTick treats the first two quadrants as urgency alerts, then switches to
// ordinal marks for the two non-important buckets.
const QUADRANT_NUMBERS = ['!', '!', 'Ⅲ', 'Ⅳ']

interface QuadrantListGroup { id: string; title: string; tasks: TaskDTO[] }
type GroupedTasks = Record<QuadrantId, QuadrantListGroup[]>

export default function QuadrantView({
  tasks,
  lists,
  rules,
  taskLoading,
  listLoading,
  taskError,
  listError,
  retrying,
  onRetry,
  onSelect,
  onUpdate,
  onToggleCompletion,
  onAssignTask,
  onCreateTask,
  onShowRules,
  now
}: Props) {
  const currentNow = useQuadrantNow(now)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor))
  const listById = useMemo(() => new Map(lists.map((list) => [list.id, list])), [lists])
  const visibleListById = useMemo(() => listLoading || listError ? new Map<string, ListDTO>() : listById, [listById, listError, listLoading])
  const [showCompleted, setShowCompleted] = useState(false)
  const visibleTasks = useMemo(() => tasks.filter((task) => task.status === 'active' || (showCompleted && task.status === 'completed')), [showCompleted, tasks])
  const grouped = useMemo(() => groupTasks(visibleTasks, rules, visibleListById, currentNow), [visibleTasks, rules, visibleListById, currentNow])
  const quadrants = useMemo(() => resolveQuadrantOrder(rules).map((id, index) => ({ id, title: quadrantName(rules, id), number: QUADRANT_NUMBERS[index] })), [rules])
  const groupKeys = useMemo(() => quadrants.flatMap((quadrant) => grouped[quadrant.id].map((group) => `${quadrant.id}:${group.id}`)), [grouped, quadrants])
  const groupKeySignature = groupKeys.join('|')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [menuOpen, setMenuOpen] = useState(false)
  const [creating, setCreating] = useState<QuadrantId | null>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const createReturnFocus = useRef<HTMLElement | null>(null)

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
    if (getQuadrantWithRules(task, rules, currentNow) === target) return
    if (rules.enabled) await onAssignTask(task.id, target)
    else await onUpdate(task.id, quadrantPatch(target, currentNow), task.revision)
  }

  const onDragEnd = (event: DragEndEvent) => {
    const task = tasks.find((item) => item.id === event.active.id)
    const target = event.over?.id as QuadrantId | undefined
    if (task && target && QUADRANT_ORDER.includes(target)) void move(task, target).catch(() => undefined)
  }

  const toggleGroup = (key: string) => setCollapsed((current) => {
    const next = new Set(current)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const openCreate = (quadrant: QuadrantId, trigger: HTMLElement) => {
    createReturnFocus.current = trigger
    setCreating(quadrant)
  }

  const closeCreate = (restoreFocus = true) => {
    setCreating(null)
    if (!restoreFocus) return
    requestAnimationFrame(() => {
      if (createReturnFocus.current?.isConnected) createReturnFocus.current.focus()
      else document.querySelector<HTMLElement>('#quadrant-title')?.focus()
    })
  }

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]') ?? [])]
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
            <button role="menuitemcheckbox" aria-checked={showCompleted} onClick={() => { setShowCompleted((value) => !value); setMenuOpen(false); requestAnimationFrame(() => moreButtonRef.current?.focus()) }}>{showCompleted ? '隐藏已完成' : '显示已完成'}</button>
            <button role="menuitem" onClick={() => {
              setMenuOpen(false)
              if (moreButtonRef.current) onShowRules(moreButtonRef.current)
            }}>编辑四象限规则</button>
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
          {quadrants.map((quadrant) => <QuadrantSkeleton key={quadrant.id} quadrant={quadrant} />)}
        </div>
      ) : (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="quadrant-grid">
            {quadrants.map((quadrant) => (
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
                onStartCreate={(trigger) => openCreate(quadrant.id, trigger)}
                onShowRules={onShowRules}
              />
            ))}
          </div>
        </DndContext>
      )}
      {creating && <QuadrantCreateDialog
        quadrant={quadrants.find((item) => item.id === creating)!}
        lists={lists}
        onDismiss={() => closeCreate()}
        onCreated={() => closeCreate(false)}
        onCreate={async (input) => onCreateTask(creating, input)}
      />}
    </section>
  )
}

function QuadrantColumn({ quadrant, groups, collapsed, hideLists, listById, now, onToggleGroup, onSelect, onToggleCompletion, onStartCreate, onShowRules }: {
  quadrant: QuadrantMeta
  groups: QuadrantListGroup[]
  collapsed: Set<string>
  hideLists: boolean
  listById: Map<string, ListDTO>
  now: Date
  onToggleGroup: (key: string) => void
  onSelect: (id: string) => void
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onStartCreate: (trigger: HTMLElement) => void
  onShowRules: (trigger: HTMLElement) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: quadrant.id })
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement | null>(null)
  const [sortBy, setSortBy] = useState<'date' | 'title'>('date')
  const treeId = `quadrant-column-${useId()}`
  return (
    <section ref={setNodeRef} className={`quadrant-column quadrant-${quadrant.id}${isOver ? ' over' : ''}`} aria-labelledby={`q-${quadrant.id}`}>
      <header className="quadrant-column-header">
        <span className="quadrant-number" aria-hidden="true">{quadrant.number}</span>
        <h2 id={`q-${quadrant.id}`}>{quadrant.title}</h2>
        <span className="quadrant-column-actions">
          <button className="quadrant-add" onClick={(event) => onStartCreate(event.currentTarget)} aria-label={`在${quadrant.title}中新建任务`}><Plus size={14} /></button>
          <button className="quadrant-column-more" onClick={(event) => setMenuAnchor(menuAnchor ? null : event.currentTarget)} aria-label={`${quadrant.title}更多操作`} aria-haspopup="menu" aria-expanded={Boolean(menuAnchor)}><MoreHorizontal size={15} /></button>
        </span>
        {menuAnchor && <FloatingMenu anchor={menuAnchor} treeId={treeId} className="quadrant-column-menu" label={`${quadrant.title}操作`} onClose={() => setMenuAnchor(null)}>
          <button type="button" role="menuitem" onClick={() => { const trigger = menuAnchor; setMenuAnchor(null); onShowRules(trigger) }}><Pencil size={14} />编辑</button>
          <button type="button" role="menuitem" onClick={() => { setSortBy((current) => current === 'date' ? 'title' : 'date'); setMenuAnchor(null) }}><ArrowDownAZ size={14} />{sortBy === 'date' ? '按标题排序' : '按日期排序'}</button>
        </FloatingMenu>}
      </header>
      <div className="quadrant-items">
        {groups.map((group) => {
          const groupTasks = sortBy === 'title' ? [...group.tasks].sort((left, right) => left.title.localeCompare(right.title, 'zh-CN')) : group.tasks
          const key = `${quadrant.id}:${group.id}`
          return (
            <QuadrantGroup
              key={key}
              id={key}
              title={group.title}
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

function QuadrantCreateDialog({ quadrant, lists, onDismiss, onCreated, onCreate }: { quadrant: QuadrantMeta; lists: ListDTO[]; onDismiss: () => void; onCreated: () => void; onCreate: (input: CreateTaskInput) => Promise<TaskDTO> }) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const menuId = useId()
  const taskLists = lists.filter((list) => list.contentType !== 'note')
  const [title, setTitle] = useState('')
  const [listId, setListId] = useState(taskLists[0]?.id ?? '')
  const [schedule, setSchedule] = useState<TaskScheduleValue>(() => emptyTaskSchedule())
  const [scheduleChanged, setScheduleChanged] = useState(false)
  const [priority, setPriority] = useState<Priority>(() => quadrant.id.startsWith('important-') ? 'high' : 'none')
  const [priorityChanged, setPriorityChanged] = useState(false)
  const [priorityAnchor, setPriorityAnchor] = useState<HTMLButtonElement | null>(null)
  const [moreAnchor, setMoreAnchor] = useState<HTMLButtonElement | null>(null)
  const [description, setDescription] = useState('')
  const [showDescription, setShowDescription] = useState(false)
  const [attachAfterCreate, setAttachAfterCreate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { requestAnimationFrame(() => inputRef.current?.focus()) }, [])
  const submit = async () => {
    const value = title.trim()
    if (!value || saving) return
    setSaving(true)
    setError(false)
    try {
      const created = await onCreate({
        title: value,
        ...(listId ? { listId } : {}),
        ...(priorityChanged ? { priority } : {}),
        ...(scheduleChanged ? schedule : {}),
        ...(description.trim() ? { descriptionText: description.trim() } : {})
      })
      setSaving(false)
      onCreated()
      if (attachAfterCreate) void window.doit.assets.importTaskAttachment(created.id).catch(() => undefined)
    } catch {
      setError(true)
      setSaving(false)
    }
  }
  return <div className="quadrant-create-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onDismiss() }}>
    <form className={`quadrant-create-dialog quadrant-${quadrant.id}`} role="dialog" aria-modal="true" aria-label={`在${quadrant.title}中添加任务`} aria-busy={saving} onSubmit={(event) => { event.preventDefault(); void submit() }} onKeyDown={(event) => {
      if (event.key === 'Escape' && !saving) { event.preventDefault(); onDismiss() }
      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit() }
    }}>
      <header className="quadrant-create-toolbar">
        <TaskSchedulePicker value={schedule} variant="quick" emptyLabel="日期与提醒" showQuickChevron={false} parentTreeId={`quadrant-create-${menuId}`} onApply={(patch) => { setSchedule((current) => ({ ...current, ...patch })); setScheduleChanged(true) }} />
        <button type="button" className={`quadrant-create-priority priority-${priority}`} aria-label="设置优先级" aria-haspopup="menu" aria-expanded={Boolean(priorityAnchor)} disabled={saving} onClick={(event) => setPriorityAnchor(priorityAnchor ? null : event.currentTarget)}><Flag size={18} fill={priority === 'none' ? 'none' : 'currentColor'} /></button>
        {priorityAnchor && <FloatingMenu anchor={priorityAnchor} treeId={`quadrant-create-priority-${menuId}`} parentTreeId={`quadrant-create-${menuId}`} className="quadrant-create-priority-menu" label="设置优先级" onClose={() => setPriorityAnchor(null)}>
          {PRIORITY_ORDER.map((item) => <button key={item} type="button" role="menuitemradio" aria-checked={priority === item} className={`priority-${item}`} onClick={() => { setPriority(item); setPriorityChanged(true); setPriorityAnchor(null) }}><Flag size={15} fill={item === 'none' ? 'none' : 'currentColor'} /><span>{PRIORITY_META[item].label}</span>{priority === item && <Check size={14} />}</button>)}
        </FloatingMenu>}
      </header>
      <div className={`quadrant-create-editor${showDescription ? ' with-description' : ''}`}>
        <textarea ref={inputRef} className="quadrant-create-title" value={title} onChange={(event) => { setTitle(event.target.value); setError(false) }} placeholder="准备做什么？" aria-label="任务名称" disabled={saving} rows={1} />
        {showDescription && <textarea className="quadrant-create-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="添加备注" aria-label="任务备注" disabled={saving} rows={2} />}
        <ListChecks className="quadrant-create-checklist" size={26} strokeWidth={1.6} aria-hidden="true" />
      </div>
      <footer className="quadrant-create-footer">
        <span className="quadrant-create-list"><Inbox size={23} strokeWidth={1.75} aria-hidden="true" /><SettingsSelect className="quadrant-create-list-select" ariaLabel="任务清单" value={listId} disabled={saving} onChange={setListId} options={taskLists.map((list) => ({ value: list.id, label: list.name }))} /></span>
        <button type="button" className="quadrant-create-more" aria-label="更多新任务选项" aria-haspopup="menu" aria-expanded={Boolean(moreAnchor)} disabled={saving} onClick={(event) => setMoreAnchor(moreAnchor ? null : event.currentTarget)}><MoreHorizontal size={21} /></button>
        {moreAnchor && <FloatingMenu anchor={moreAnchor} treeId={`quadrant-create-more-${menuId}`} parentTreeId={`quadrant-create-${menuId}`} className="quadrant-create-more-menu" label="更多新任务选项" onClose={() => setMoreAnchor(null)}>
          <button type="button" role="menuitemcheckbox" aria-checked={showDescription} onClick={() => { setShowDescription((current) => !current); setMoreAnchor(null); requestAnimationFrame(() => inputRef.current?.focus()) }}><FileText size={15} /><span>{showDescription ? '隐藏备注' : '添加备注'}</span>{showDescription && <Check size={14} />}</button>
          <button type="button" role="menuitemcheckbox" aria-checked={attachAfterCreate} onClick={() => { setAttachAfterCreate((current) => !current); setMoreAnchor(null) }}><Paperclip size={15} /><span>创建后添加附件</span>{attachAfterCreate && <Check size={14} />}</button>
        </FloatingMenu>}
      </footer>
      <span className="sr-only">输入任务名称后按 Enter 创建，按 Escape 取消。</span>
      {error && <p className="quadrant-create-error" role="alert">添加失败，请重试</p>}
    </form>
  </div>
}

function emptyTaskSchedule(): TaskScheduleValue {
  return { startAt: null, dueAt: null, allDay: false, localDate: null, timezone: runtimeTimeZone(), repeatRule: null, reminders: [] }
}

function QuadrantGroup({ id, title, tasks, collapsed, hideLists, listById, now, onToggle, onSelect, onToggleCompletion }: {
  id: string
  title: string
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
            overdue={isTaskOverdue(task, now)}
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
    <article ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform) }} className={`quadrant-task${isDragging ? ' dragging' : ''}${task.status === 'completed' ? ' completed' : ''}`}>
      <button className={`quadrant-task-check ${priorityClass(task.priority)}${task.status === 'completed' ? ' completed' : ''}`} onClick={() => void onToggleCompletion()} aria-label={`${task.status === 'completed' ? '恢复' : '完成'}“${task.title}”，${PRIORITY_META[task.priority].label}`}>{task.status === 'completed' && <Check size={11} />}</button>
      <button className="quadrant-task-main" onClick={onSelect}>
        <span className="quadrant-task-title">{task.title}</span>
        {task.parentPath.length > 0 && <span className="parent-path">{task.parentPath.map((parent) => parent.title).join(' › ')}</span>}
        {(list || due) && (
          <span className="quadrant-task-meta">
            {list && <span className="quadrant-task-list"><ListIcon icon={list.icon} color={list.color} size={12} decorative /><span className="quadrant-task-list-name">{list.name}</span></span>}
            {due && <span className={`quadrant-task-date${overdue ? ' overdue' : ''}`}>{due}</span>}
          </span>
        )}
      </button>
      <button className="quadrant-drag" {...attributes} {...listeners} aria-label={`拖动“${task.title}”`}><GripVertical size={14} /></button>
    </article>
  )
}

function QuadrantSkeleton({ quadrant }: { quadrant: QuadrantMeta }) {
  return (
    <section className={`quadrant-column quadrant-${quadrant.id}`} aria-hidden="true">
      <header className="quadrant-column-header"><span className="quadrant-number">{quadrant.number}</span><h2>{quadrant.title}</h2></header>
      <div className="quadrant-skeleton-row" />
      <div className="quadrant-skeleton-row short" />
    </section>
  )
}

function groupTasks(tasks: TaskDTO[], rules: QuadrantRulesDTO, listById: Map<string, ListDTO>, now: Date): GroupedTasks {
  const buckets = Object.fromEntries(QUADRANT_ORDER.map((id) => [id, new Map<string, TaskDTO[]>()])) as Record<QuadrantId, Map<string, TaskDTO[]>>
  tasks.forEach((task) => {
    const quadrant = getQuadrantWithRules(task, rules, now)
    const current = buckets[quadrant].get(task.listId) ?? []
    current.push(task)
    buckets[quadrant].set(task.listId, current)
  })
  return Object.fromEntries(QUADRANT_ORDER.map((id) => [id, [...buckets[id]].map(([listId, groupTasks]) => ({
    id: listId,
    title: listById.get(listId)?.name ?? '任务',
    tasks: groupTasks.sort(compareQuadrantTasks)
  })).sort((left, right) => (listById.get(left.id)?.position ?? Number.MAX_SAFE_INTEGER) - (listById.get(right.id)?.position ?? Number.MAX_SAFE_INTEGER))])) as GroupedTasks
}

function isTaskOverdue(task: TaskDTO, now: Date): boolean {
  if (task.localDate) return task.localDate < localDateKey(now)
  return Boolean(task.dueAt && new Date(task.dueAt).getTime() < now.getTime())
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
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
