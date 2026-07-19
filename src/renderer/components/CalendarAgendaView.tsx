import { Flag } from 'lucide-react'
import type { CalendarColorMode, CalendarEntryDTO, CalendarHabitColorMode, CalendarItemDTO, TimeFormat } from '../../shared/types'
import { calendarEntryColor, calendarEventStyle, calendarEventTime, groupCalendarItems } from '../calendarEvents'
import { calendarSecondaryLabel } from '../calendarLunar'
import CalendarEntryTypeIcon from './CalendarEntryTypeIcon'

interface CalendarAgendaViewProps {
  items: CalendarEntryDTO[]
  showLunar: boolean
  showHolidays?: boolean
  timeFormat?: TimeFormat
  colorMode?: CalendarColorMode
  tagColors?: ReadonlyMap<string, string>
  habitColorMode?: CalendarHabitColorMode
  habitFixedColor?: string
  showTypeIcons?: boolean
  onSelectTask: (taskId: string) => void
}

export default function CalendarAgendaView({ items, showLunar, showHolidays = true, timeFormat = 'system', colorMode = 'theme', tagColors = new Map(), habitColorMode = 'theme', habitFixedColor = '#E58910', showTypeIcons = true, onSelectTask }: CalendarAgendaViewProps) {
  const groups = groupCalendarItems(items)
  if (!groups.length) return <div className="calendar-agenda-empty"><strong>本月暂无日程</strong><span>点击右上角“+”创建任务</span></div>

  return (
    <div className="calendar-agenda" aria-label="日程列表">
      {groups.map((group) => {
        const secondary = calendarSecondaryLabel(group.date, { showLunar, showHolidays })
        return <section className="calendar-agenda-day" key={group.dateKey}>
          <header>
            <strong>{group.date.getDate()}</strong>
            <span>{new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(group.date)}</span>
            {secondary && <small>{secondary}</small>}
          </header>
          <div className="calendar-agenda-events">
            {group.items.map((item) => (
              <div className="calendar-agenda-row" key={item.id}>
                <time>{calendarEventTime(item, timeFormat)}</time>
                <span className="calendar-agenda-node" aria-hidden="true" />
                {isTaskEntry(item)
                  ? <button type="button" className={agendaEventClassName(item)} style={calendarEventStyle(calendarEntryColor(item, colorMode, tagColors, habitColorMode, habitFixedColor))} onClick={() => onSelectTask(item.taskId)}><AgendaEventContent item={item} timeFormat={timeFormat} showTypeIcons={showTypeIcons} /></button>
                  : <div className={agendaEventClassName(item)} style={calendarEventStyle(calendarEntryColor(item, colorMode, tagColors, habitColorMode, habitFixedColor))}><AgendaEventContent item={item} timeFormat={timeFormat} showTypeIcons={showTypeIcons} /></div>}
              </div>
            ))}
          </div>
        </section>
      })}
    </div>
  )
}

function AgendaEventContent({ item, timeFormat, showTypeIcons }: { item: CalendarEntryDTO; timeFormat: TimeFormat; showTypeIcons: boolean }) {
  return <>
    <span className="calendar-event-check" aria-hidden="true">{'completed' in item && item.completed ? '✓' : ''}</span>
    {showTypeIcons && <CalendarEntryTypeIcon kind={item.kind} />}
    {isTaskEntry(item) && <Flag className={`priority-indicator priority-${item.priority}`} size={12} aria-hidden="true" />}
    <span>
      <small>{calendarEventTime(item, timeFormat)}</small>
      <strong>{item.title}</strong>
      {isTaskEntry(item) && item.parentPath.length > 0 && <em className="parent-path">{item.parentPath.map((parent) => parent.title).join(' › ')}</em>}
    </span>
  </>
}

function agendaEventClassName(item: CalendarEntryDTO): string {
  return ['calendar-agenda-event', isTaskEntry(item) ? `calendar-priority-${item.priority}` : `calendar-${item.kind}`, 'completed' in item && item.completed ? 'calendar-completed' : ''].filter(Boolean).join(' ')
}

function isTaskEntry(item: CalendarEntryDTO): item is CalendarItemDTO { return item.kind === 'task' }
