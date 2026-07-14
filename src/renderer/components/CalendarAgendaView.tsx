import { Flag } from 'lucide-react'
import { PRIORITY_META } from '../../shared/priority'
import type { CalendarItemDTO } from '../../shared/types'
import { calendarEventStyle, calendarEventTime, groupCalendarItems } from '../calendarEvents'
import { calendarSecondaryLabel } from '../calendarLunar'

interface CalendarAgendaViewProps {
  items: CalendarItemDTO[]
  showLunar: boolean
  onSelectTask: (taskId: string) => void
}

export default function CalendarAgendaView({ items, showLunar, onSelectTask }: CalendarAgendaViewProps) {
  const groups = groupCalendarItems(items)
  if (!groups.length) return <div className="calendar-agenda-empty"><strong>本月暂无日程</strong><span>点击右上角“+”创建任务</span></div>

  return (
    <div className="calendar-agenda" aria-label="日程列表">
      {groups.map((group) => (
        <section className="calendar-agenda-day" key={group.dateKey}>
          <header>
            <strong>{group.date.getDate()}</strong>
            <span>{new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(group.date)}</span>
            {showLunar && <small>{calendarSecondaryLabel(group.date)}</small>}
          </header>
          <div className="calendar-agenda-events">
            {group.items.map((item) => (
              <div className="calendar-agenda-row" key={item.id}>
                <time>{calendarEventTime(item)}</time>
                <span className="calendar-agenda-node" aria-hidden="true" />
                <button
                  type="button"
                  className={['calendar-agenda-event', `calendar-priority-${item.priority}`, item.completed ? 'calendar-completed' : ''].filter(Boolean).join(' ')}
                  style={calendarEventStyle(item.listColor)}
                  onClick={() => onSelectTask(item.taskId)}
                >
                  <span className="calendar-event-check" aria-hidden="true">{item.completed ? '✓' : ''}</span>
                  <Flag className={`priority-indicator priority-${item.priority}`} size={12} aria-label={PRIORITY_META[item.priority].label} />
                  <span><small>{calendarEventTime(item)}</small><strong>{item.title}</strong></span>
                </button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
