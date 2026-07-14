import { AlertTriangle, CalendarDays, Flag, Repeat2 } from 'lucide-react'
import { PRIORITY_META } from '../../shared/priority'
import type { TaskDTO } from '../../shared/types'
import { buildTimelineModel } from '../../shared/timeline'
import { useAppStore } from '../store'
import QuickAddBar from './QuickAddBar'

interface Props {
  title: string
  tasks: TaskDTO[]
  loading: boolean
  onSelect: (id: string) => void
  onCreateTask: (title: string) => Promise<unknown>
}

export default function TimelineView({ title, tasks, loading, onSelect, onCreateTask }: Props) {
  const quickAddSignal = useAppStore((state) => state.quickAddSignal)
  const model = buildTimelineModel(tasks)
  const dayIndex = new Map(model.days.map((day, index) => [day, index]))
  const tableStyle = { '--timeline-columns': model.days.length, '--timeline-width': `${Math.max(model.days.length * 38, 760)}px` } as React.CSSProperties

  return (
    <section className="timeline-view" aria-labelledby="timeline-title">
      <header className="list-header"><div><h1 id="timeline-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1><span>{tasks.length} 项 · {model.rangeStart} 至 {model.rangeEnd}</span></div></header>
      <QuickAddBar contentType="task" focusSignal={quickAddSignal} onCreateTask={onCreateTask} onCreateNote={async () => undefined} />
      {loading ? <div className="timeline-loading" aria-label="正在加载" /> : (
        <div className="timeline-scroll">
          <div className="timeline-table" style={tableStyle}>
            <div className="timeline-axis-label">任务</div>
            <div className="timeline-axis">{model.days.map((day) => <span key={day} className={isWeekend(day) ? 'weekend' : ''}><strong>{day.slice(8)}</strong><small>{day.slice(5, 7)}月</small></span>)}</div>
            {model.scheduled.map((item) => {
              const start = dayIndex.get(item.startDay!) ?? 0
              const end = dayIndex.get(item.endDay!) ?? start
              return (
                <div className="timeline-task-row" key={item.task.id}>
                  <button className="timeline-task-name" onClick={() => onSelect(item.task.id)}><Flag className={`priority-indicator priority-${item.task.priority}`} size={13} aria-label={PRIORITY_META[item.task.priority].label} />{item.task.title}</button>
                  <div className="timeline-track">
                    <button className={`timeline-bar kind-${item.kind}${item.allDay ? ' all-day' : ''}`} style={{ gridColumn: `${start + 1} / ${end + 2}` }} onClick={() => onSelect(item.task.id)} title={item.kind === 'invalid' ? '开始时间晚于截止时间，请打开详情修正' : item.task.title}>
                      {item.kind === 'invalid' && <AlertTriangle size={13} />}{item.task.repeatRule && <Repeat2 size={12} />}<span>{item.task.title}</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
          {model.unscheduled.length > 0 && <section className="timeline-unscheduled"><h2><CalendarDays size={15} />未安排 <span>{model.unscheduled.length}</span></h2><div>{model.unscheduled.map((item) => <button key={item.task.id} onClick={() => onSelect(item.task.id)}><Flag className={`priority-indicator priority-${item.task.priority}`} size={12} aria-label={PRIORITY_META[item.task.priority].label} />{item.task.title}</button>)}</div></section>}
          {tasks.length === 0 && <div className="timeline-empty">还没有任务，先添加一项。</div>}
        </div>
      )}
    </section>
  )
}

function isWeekend(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6
}
