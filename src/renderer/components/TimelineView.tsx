import { useState } from 'react'
import { AlertTriangle, CalendarDays, Flag, Repeat2 } from 'lucide-react'
import type { CreateTaskInput, GroupMode, ListDTO, RelocateTaskInput, SectionDTO, SettingsDTO, TagDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { buildTimelineModel } from '../../shared/timeline'
import { useAppStore } from '../store'
import QuickAddBar from './QuickAddBar'
import { groupTasks } from '../taskGrouping'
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
  onCreateSection?: (name: string) => Promise<void>
  onUpdateSection?: (section: SectionDTO, name: string) => Promise<void>
  onRemoveSection?: (section: SectionDTO) => Promise<void>
  onReorderSections?: (ids: string[]) => Promise<void>
}

export default function TimelineView({ title, tasks, lists = [], sections = [], tags = [], settings, groupMode = 'none', loading, onSelect, defaultTaskDate, onCreateTask, onCreateFromTemplate, weekStartsOn = 0, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, onUpdate, onRelocate, onToggleCompletion, onAbandonTask, onSkipTaskOccurrence, onRestoreTask, onRemoveTask, onOpenSubtask, onStartTaskFocus, onDuplicateTask, onCopyTaskLink, onOpenTaskStickyNote, onConvertTaskToNote, onCreateTag, onCreateSection, onUpdateSection, onRemoveSection, onReorderSections }: Props) {
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const [menuState, setMenuState] = useState<TaskViewMenuState | null>(null)
  const model = buildTimelineModel(tasks)
  const dayIndex = new Map(model.days.map((day, index) => [day, index]))
  const tableStyle = { '--timeline-columns': model.days.length, '--timeline-width': `${Math.max(model.days.length * 38, 760)}px` } as React.CSSProperties
  const groups = groupTasks(tasks, groupMode === 'time' ? 'none' : groupMode, sections, lists, tags, timeZone)
  const openPointerMenu = (task: TaskDTO, event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setMenuState(contextMenuState(task, event.currentTarget, { x: event.clientX, y: event.clientY }))
  }
  const openKeyboardMenu = (task: TaskDTO, event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    setMenuState(contextMenuState(task, event.currentTarget, null))
  }

  return (
    <section className="timeline-view" aria-labelledby="timeline-title">
      <header className="list-header"><div><h1 id="timeline-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1><span>{tasks.length} 项 · {model.rangeStart} 至 {model.rangeEnd}</span></div>{groupMode === 'custom' && onCreateSection && onUpdateSection && onRemoveSection && onReorderSections && <SectionManager sections={sections} onCreate={onCreateSection} onUpdate={onUpdateSection} onRemove={onRemoveSection} onReorder={onReorderSections} />}</header>
      <QuickAddBar contentType="task" focusSignal={quickAddSignal} defaultTaskDate={defaultTaskDate} lists={lists} tags={tags} settings={settings} onCreateTask={onCreateTask} onCreateFromTemplate={onCreateFromTemplate} onCreateNote={async () => undefined} />
      {loading ? <div className="timeline-loading" aria-label="正在加载" /> : (
        <div className="timeline-scroll">
          <div className="timeline-table" style={tableStyle}>
            <div className="timeline-axis-label">任务</div>
            <div className="timeline-axis">{model.days.map((day) => <span key={day} className={isWeekend(day) ? 'weekend' : ''}><strong>{day.slice(8)}</strong><small>{day.slice(5, 7)}月</small></span>)}</div>
            {groups.flatMap((group) => {
              const taskIds = new Set(group.tasks.map((task) => task.id))
              const rows: React.ReactNode[] = []
              if (groupMode !== 'none' && groupMode !== 'time') rows.push(<div className="timeline-group-label" key={`group:${group.id}`}>{group.title}<span>{group.tasks.length}</span></div>)
              rows.push(...model.scheduled.filter((item) => taskIds.has(item.task.id)).map((item) => {
              const start = dayIndex.get(item.startDay!) ?? 0
              const end = dayIndex.get(item.endDay!) ?? start
              return (
                <div className="timeline-task-row" key={item.task.id}>
                  <button className="timeline-task-name" onClick={() => onSelect(item.task.id)} onContextMenu={(event) => openPointerMenu(item.task, event)} onKeyDown={(event) => openKeyboardMenu(item.task, event)}><Flag className={`priority-indicator priority-${item.task.priority}`} size={13} aria-hidden="true" /><span>{item.task.title}{item.task.parentPath.length > 0 && <small className="parent-path">{item.task.parentPath.map((parent) => parent.title).join(' › ')}</small>}</span></button>
                  <div className="timeline-track">
                    <button className={`timeline-bar kind-${item.kind}${item.allDay ? ' all-day' : ''}`} style={{ gridColumn: `${start + 1} / ${end + 2}` }} onClick={() => onSelect(item.task.id)} onContextMenu={(event) => openPointerMenu(item.task, event)} onKeyDown={(event) => openKeyboardMenu(item.task, event)} title={item.kind === 'invalid' ? '开始时间晚于截止时间，请打开详情修正' : [...item.task.parentPath.map((parent) => parent.title), item.task.title].join(' › ')}>
                      {item.kind === 'invalid' && <AlertTriangle size={13} />}{item.task.repeatRule && <Repeat2 size={12} />}<span>{item.task.title}</span>
                    </button>
                  </div>
                </div>
              )
              }))
              return rows
            })}
          </div>
          {model.unscheduled.length > 0 && <section className="timeline-unscheduled"><h2><CalendarDays size={15} />未安排 <span>{model.unscheduled.length}</span></h2>{groups.map((group) => { const ids = new Set(group.tasks.map((task) => task.id)); const items = model.unscheduled.filter((item) => ids.has(item.task.id)); return items.length ? <div key={group.id}>{groupMode !== 'none' && groupMode !== 'time' && <strong>{group.title}</strong>}{items.map((item) => <button key={item.task.id} onClick={() => onSelect(item.task.id)} onContextMenu={(event) => openPointerMenu(item.task, event)} onKeyDown={(event) => openKeyboardMenu(item.task, event)}><Flag className={`priority-indicator priority-${item.task.priority}`} size={12} aria-hidden="true" /><span>{item.task.title}{item.task.parentPath.length > 0 && <small className="parent-path">{item.task.parentPath.map((parent) => parent.title).join(' › ')}</small>}</span></button>)}</div> : null })}</section>}
          {tasks.length === 0 && <div className="timeline-empty">还没有任务，先添加一项。</div>}
        </div>
      )}
      <TaskViewActionsMenu state={menuState} tasks={tasks} lists={lists} tags={tags} weekStartsOn={weekStartsOn} timeZone={timeZone} focusMinutes={settings?.focus?.focusMinutes ?? 25} onClose={() => setMenuState(null)} onSelect={onSelect} onUpdate={onUpdate ? (task, patch) => onUpdate(task.id, patch, task.revision) : undefined} onRelocate={onRelocate} onToggleCompletion={onToggleCompletion} onAbandonTask={onAbandonTask} onSkipTaskOccurrence={onSkipTaskOccurrence} onRestoreTask={onRestoreTask} onRemoveTask={onRemoveTask} onOpenSubtask={onOpenSubtask} onStartTaskFocus={onStartTaskFocus} onDuplicateTask={onDuplicateTask} onCopyTaskLink={onCopyTaskLink} onOpenTaskStickyNote={onOpenTaskStickyNote} onConvertTaskToNote={onConvertTaskToNote} onCreateTag={onCreateTag} />
    </section>
  )
}

function isWeekend(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6
}
