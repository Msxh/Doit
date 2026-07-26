import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Repeat2 } from 'lucide-react'
import type { GroupMode, ListDTO, RelocateTaskInput, SectionDTO, SettingsDTO, TagDTO, TaskDTO, TaskPatchInput, TaskScope, TimelineScale } from '../../shared/types'
import { addCalendarDays, dateKeyInTimeZone } from '../../shared/zonedDate'
import { buildTimelineModel, buildTimelineWindow, initialTimelineStart, placeTimelineItems, type TimelineItem, type TimelinePlacement } from '../../shared/timeline'
import { groupTasks } from '../taskGrouping'
import ListIcon from './ListIcon'
import TaskViewActionsMenu, { contextMenuState, type TaskViewMenuState } from './TaskViewActionsMenu'

interface Props {
  title: string
  scope: TaskScope
  activeList?: ListDTO | null
  tasks: TaskDTO[]
  lists?: ListDTO[]
  sections?: SectionDTO[]
  tags?: TagDTO[]
  settings?: SettingsDTO
  groupMode?: GroupMode
  timelineScale: TimelineScale
  loading: boolean
  onTimelineScaleChange: (scale: TimelineScale) => Promise<void>
  onSelect: (id: string) => void
  weekStartsOn?: 0 | 1
  timeZone?: string
  onUpdate?: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onRelocate?: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<unknown>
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
}

const DAY_COLUMN_WIDTH = 92
const WEEK_COLUMN_WIDTH = 46
const DEFAULT_DAY_COLUMNS = 9
const DEFAULT_WEEK_COLUMNS = 18

export function timelineVisibleColumns(scale: TimelineScale, gridWidth: number): number {
  if (!gridWidth) return scale === 'day' ? DEFAULT_DAY_COLUMNS : DEFAULT_WEEK_COLUMNS
  const target = scale === 'day' ? DAY_COLUMN_WIDTH : WEEK_COLUMN_WIDTH
  const minimum = scale === 'day' ? 4 : 7
  return Math.max(minimum, Math.floor(gridWidth / target))
}

export default function TimelineView({ title, scope, activeList = null, tasks, lists = [], sections = [], tags = [], settings, groupMode = 'none', timelineScale, loading, onTimelineScaleChange, onSelect, weekStartsOn = 0, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, onUpdate, onRelocate, onToggleCompletion, onAbandonTask, onSkipTaskOccurrence, onRestoreTask, onRemoveTask, onOpenSubtask, onStartTaskFocus, onDuplicateTask, onCopyTaskLink, onOpenTaskStickyNote, onConvertTaskToNote, onCreateTag }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const scaleRootRef = useRef<HTMLDivElement>(null)
  const initializedScopeRef = useRef<string | null>(null)
  const previousVisibleDaysRef = useRef(timelineScale === 'day' ? DEFAULT_DAY_COLUMNS : DEFAULT_WEEK_COLUMNS)
  const [gridWidth, setGridWidth] = useState(0)
  const [rangeStart, setRangeStart] = useState(() => addCalendarDays(dateKeyInTimeZone(new Date(), timeZone), -1))
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())
  const [scaleOpen, setScaleOpen] = useState(false)
  const [menuState, setMenuState] = useState<TaskViewMenuState | null>(null)
  const scopeKey = useMemo(() => JSON.stringify(scope), [scope])
  const today = dateKeyInTimeZone(new Date(), timeZone)
  const visibleDays = useMemo(() => timelineVisibleColumns(timelineScale, gridWidth), [gridWidth, timelineScale])
  const model = useMemo(() => buildTimelineModel(tasks, new Date(), timeZone), [tasks, timeZone])
  const timelineWindow = useMemo(() => buildTimelineWindow(rangeStart, visibleDays), [rangeStart, visibleDays])
  const effectiveGroupMode = groupMode === 'time' ? 'none' : groupMode
  const taskGroups = useMemo(() => groupTasks(tasks, effectiveGroupMode, sections, lists, tags, timeZone), [effectiveGroupMode, lists, sections, tags, tasks, timeZone])
  const scheduledByTask = useMemo(() => new Map(model.scheduled.map((item) => [item.task.id, item])), [model.scheduled])

  useEffect(() => {
    const element = gridRef.current
    if (!element) return
    const measure = () => setGridWidth(element.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    initializedScopeRef.current = null
    setCollapsedGroups(new Set())
  }, [scopeKey])

  useEffect(() => {
    if (loading || initializedScopeRef.current === scopeKey) return
    setRangeStart(initialTimelineStart(model, visibleDays, new Date(), timeZone))
    initializedScopeRef.current = scopeKey
    previousVisibleDaysRef.current = visibleDays
  }, [loading, model, scopeKey, timeZone, visibleDays])

  useEffect(() => {
    const previous = previousVisibleDaysRef.current
    if (previous === visibleDays) return
    setRangeStart((current) => addCalendarDays(current, Math.floor((previous - visibleDays) / 2)))
    previousVisibleDaysRef.current = visibleDays
  }, [visibleDays])

  useEffect(() => {
    if (!scaleOpen) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !scaleRootRef.current?.contains(event.target)) setScaleOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setScaleOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [scaleOpen])

  const openPointerMenu = (task: TaskDTO, event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setMenuState(contextMenuState(task, event.currentTarget, { x: event.clientX, y: event.clientY }))
  }
  const openKeyboardMenu = (task: TaskDTO, event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    setMenuState(contextMenuState(task, event.currentTarget, null))
  }
  const moveWindow = (direction: -1 | 1) => setRangeStart((current) => addCalendarDays(current, direction * visibleDays))
  const showToday = () => setRangeStart(addCalendarDays(today, -1))
  const selectScale = (scale: TimelineScale) => {
    setScaleOpen(false)
    if (scale !== timelineScale) void onTimelineScaleChange(scale)
  }
  const toggleGroup = (groupId: string) => setCollapsedGroups((current) => {
    const next = new Set(current)
    if (next.has(groupId)) next.delete(groupId)
    else next.add(groupId)
    return next
  })

  return (
    <section className="timeline-view ticktick-timeline" data-timeline-scale={timelineScale} aria-labelledby="timeline-title">
      <header className="list-header timeline-list-header">
        <div className="list-header-copy">
          <span className="list-header-mark" aria-hidden="true"><WorkspaceGlyph /></span>
          {activeList?.id !== 'inbox' && activeList && <span className="timeline-list-header-identity" aria-hidden="true"><ListIcon icon={activeList.icon} color={activeList.color} size={20} decorative /></span>}
          <h1 id="timeline-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1>
        </div>
      </header>

      <div className="timeline-grid-shell" ref={gridRef}>
        <div className="timeline-month-strip" style={columnStyle(visibleDays)}>
          {timelineWindow.months.map((month) => <span key={month.key} style={{ gridColumn: `${month.startColumn + 1} / span ${month.span}` }}>{month.label}</span>)}
          <div className="timeline-range-controls">
            <button type="button" className="timeline-today-button" onClick={showToday}>今天</button>
            <div ref={scaleRootRef} className={`timeline-scale-control${scaleOpen ? ' open' : ''}`}>
              <button type="button" aria-label="时间线密度" aria-haspopup="menu" aria-expanded={scaleOpen} onClick={() => setScaleOpen((current) => !current)}><span>{timelineScale === 'day' ? '日' : '周'}</span><ChevronDown size={14} /></button>
              {scaleOpen && <div className="timeline-scale-menu" role="menu" aria-label="时间线密度选项">
                <button type="button" role="menuitemradio" aria-checked={timelineScale === 'day'} onClick={() => selectScale('day')}>日</button>
                <button type="button" role="menuitemradio" aria-checked={timelineScale === 'week'} onClick={() => selectScale('week')}>周</button>
              </div>}
            </div>
          </div>
        </div>

        <div className="timeline-date-strip" style={columnStyle(visibleDays)}>
          {timelineWindow.days.map((day) => <span key={day} className={`${day === today ? 'today' : ''}${isWeekend(day) ? ' weekend' : ''}`}>{Number(day.slice(8))}</span>)}
          <button type="button" className="timeline-page-button previous" aria-label="上一组日期" onClick={() => moveWindow(-1)}><ChevronLeft size={15} /></button>
          <button type="button" className="timeline-page-button next" aria-label="下一组日期" onClick={() => moveWindow(1)}><ChevronRight size={15} /></button>
        </div>

        {loading ? <div className="timeline-loading" aria-label="正在加载" /> : <div className="timeline-grid-body">
          <div className="timeline-column-background" style={columnStyle(visibleDays)} aria-hidden="true">
            {timelineWindow.days.map((day, index) => <span key={day} className={`${index % 2 ? 'alternate' : ''}${day === today ? ' today' : ''}${isWeekend(day) ? ' weekend' : ''}`} />)}
          </div>
          <div className="timeline-groups">
            {taskGroups.map((group) => {
              const items = group.tasks.map((task) => scheduledByTask.get(task.id)).filter((item): item is TimelineItem => Boolean(item))
              const placements = placeTimelineItems(items, timelineWindow)
              const collapsed = effectiveGroupMode !== 'none' && collapsedGroups.has(group.id)
              const laneCount = placements.reduce((count, placement) => Math.max(count, placement.lane + 1), 0)
              const height = collapsed ? 42 : Math.max(80, laneCount * 40 + 8)
              return <section key={group.id} className={`timeline-group${effectiveGroupMode === 'none' ? ' ungrouped' : ''}${collapsed ? ' collapsed' : ''}`} style={effectiveGroupMode === 'none' ? undefined : { height }}>
                {effectiveGroupMode !== 'none' && <button type="button" className="timeline-group-toggle" aria-expanded={!collapsed} onClick={() => toggleGroup(group.id)}>{collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}<span>{group.title}</span></button>}
                {!collapsed && <div className="timeline-task-layer" style={{ ...columnStyle(visibleDays), gridTemplateRows: `repeat(${Math.max(1, laneCount)}, 34px)` }}>
                  {placements.map((placement) => <TimelineTask key={placement.item.task.id} placement={placement} onSelect={onSelect} onContextMenu={openPointerMenu} onKeyDown={openKeyboardMenu} />)}
                </div>}
              </section>
            })}
          </div>
        </div>}
      </div>

      <TaskViewActionsMenu state={menuState} tasks={tasks} lists={lists} tags={tags} weekStartsOn={weekStartsOn} timeZone={timeZone} focusMinutes={settings?.focus?.focusMinutes ?? 25} onClose={() => setMenuState(null)} onSelect={onSelect} onUpdate={onUpdate ? (task, patch) => onUpdate(task.id, patch, task.revision) : undefined} onRelocate={onRelocate} onToggleCompletion={onToggleCompletion} onAbandonTask={onAbandonTask} onSkipTaskOccurrence={onSkipTaskOccurrence} onRestoreTask={onRestoreTask} onRemoveTask={onRemoveTask} onOpenSubtask={onOpenSubtask} onStartTaskFocus={onStartTaskFocus} onDuplicateTask={onDuplicateTask} onCopyTaskLink={onCopyTaskLink} onOpenTaskStickyNote={onOpenTaskStickyNote} onConvertTaskToNote={onConvertTaskToNote} onCreateTag={onCreateTag} />
    </section>
  )
}

function TimelineTask({ placement, onSelect, onContextMenu, onKeyDown }: { placement: TimelinePlacement; onSelect: (id: string) => void; onContextMenu: (task: TaskDTO, event: React.MouseEvent<HTMLButtonElement>) => void; onKeyDown: (task: TaskDTO, event: React.KeyboardEvent<HTMLButtonElement>) => void }) {
  const task = placement.item.task
  const title = placement.item.kind === 'invalid' ? '开始时间晚于截止时间，请打开详情修正' : [...task.parentPath.map((parent) => parent.title), task.title].join(' › ')
  return <button
    type="button"
    className={`timeline-task-pill${task.status === 'completed' ? ' completed' : ''}${placement.clippedStart ? ' clipped-start' : ''}${placement.clippedEnd ? ' clipped-end' : ''}`}
    style={{ gridColumn: `${placement.startColumn + 1} / ${placement.endColumn + 1}`, gridRow: placement.lane + 1 }}
    title={title}
    onClick={() => onSelect(task.id)}
    onContextMenu={(event) => onContextMenu(task, event)}
    onKeyDown={(event) => onKeyDown(task, event)}
  >
    {placement.item.kind === 'invalid' && <AlertTriangle size={12} aria-hidden="true" />}
    {task.repeatRule && <Repeat2 size={11} aria-hidden="true" />}
    <span>{task.title}</span>
  </button>
}

function WorkspaceGlyph() {
  return <svg data-ticktick-workspace-glyph="timeline" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.5 5.5h17M3.5 12h12M3.5 18.5h17" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" /></svg>
}

function columnStyle(columns: number): React.CSSProperties {
  return { '--timeline-visible-columns': columns } as React.CSSProperties
}

function isWeekend(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6
}
