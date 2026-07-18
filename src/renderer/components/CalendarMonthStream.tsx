import { useEffect, useMemo, useRef } from 'react'
import type { CalendarEntryDTO, CalendarItemDTO } from '../../shared/types'
import { calendarSecondaryLabel, chinaHolidayStatus } from '../calendarLunar'
import { calendarEventStyle } from '../calendarEvents'
import { localDateKey } from '../calendarDates'

interface CalendarMonthStreamProps {
  anchorDate: Date
  items: CalendarEntryDTO[]
  weekStartsOn: 0 | 1
  showLunar: boolean
  showHolidays: boolean
  onAnchorDateChange: (date: Date) => void
  onSelectTask: (taskId: string) => void
  onCreateDate: (date: Date, source: HTMLElement) => void
}

interface StreamMonth {
  date: Date
  key: string
}

const WEEKDAYS_SUNDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function monthKey(date: Date) { return `${date.getFullYear()}-${date.getMonth()}` }

function isTask(item: CalendarEntryDTO): item is CalendarItemDTO { return item.kind === 'task' }

function monthStart(date: Date) { return new Date(date.getFullYear(), date.getMonth(), 1) }

function addMonths(date: Date, amount: number) { return new Date(date.getFullYear(), date.getMonth() + amount, 1) }

function daysForMonth(date: Date, weekStartsOn: 0 | 1) {
  const first = monthStart(date)
  const offset = (first.getDay() - weekStartsOn + 7) % 7
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  const rows = Math.ceil((offset + daysInMonth) / 7)
  return Array.from({ length: rows * 7 }, (_, index) => new Date(date.getFullYear(), date.getMonth(), index - offset + 1))
}

function dateKeyForItem(item: CalendarEntryDTO) {
  return localDateKey(new Date(item.start))
}

export default function CalendarMonthStream({ anchorDate, items, weekStartsOn, showLunar, showHolidays, onAnchorDateChange, onSelectTask, onCreateDate }: CalendarMonthStreamProps) {
  const streamRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef(new Map<string, HTMLElement>())
  const lastScrollMonthRef = useRef<string | null>(null)
  const priorAnchorRef = useRef<string | null>(null)
  const anchorKey = monthKey(anchorDate)
  const months = useMemo<StreamMonth[]>(() => Array.from({ length: 15 }, (_, index) => {
    const date = addMonths(anchorDate, index - 6)
    return { date, key: monthKey(date) }
  }), [anchorDate.getFullYear(), anchorDate.getMonth()])
  const entriesByDate = useMemo(() => {
    const next = new Map<string, CalendarEntryDTO[]>()
    for (const item of items) {
      const key = dateKeyForItem(item)
      const entries = next.get(key) ?? []
      entries.push(item)
      next.set(key, entries)
    }
    return next
  }, [items])

  useEffect(() => {
    const stream = streamRef.current
    const target = sectionRefs.current.get(anchorKey)
    if (!stream || !target) return
    if (lastScrollMonthRef.current === anchorKey) {
      lastScrollMonthRef.current = null
      return
    }
    const frame = requestAnimationFrame(() => {
      const top = target.offsetTop
      if (typeof stream.scrollTo === 'function') stream.scrollTo({ top, behavior: priorAnchorRef.current ? 'smooth' : 'auto' })
      else stream.scrollTop = top
    })
    priorAnchorRef.current = anchorKey
    return () => cancelAnimationFrame(frame)
  }, [anchorKey])

  const updateAnchorFromScroll = () => {
    const stream = streamRef.current
    if (!stream) return
    const probe = stream.scrollTop + 72
    const next = months.reduce<StreamMonth>((closest, month) => {
      const section = sectionRefs.current.get(month.key)
      return section && section.offsetTop <= probe ? month : closest
    }, months[0])
    if (!next || next.key === anchorKey || next.key === lastScrollMonthRef.current) return
    lastScrollMonthRef.current = next.key
    onAnchorDateChange(new Date(next.date.getFullYear(), next.date.getMonth(), 1))
  }

  const weekdayLabels = weekStartsOn === 0 ? WEEKDAYS_SUNDAY : [...WEEKDAYS_SUNDAY.slice(1), WEEKDAYS_SUNDAY[0]]
  const todayKey = localDateKey(new Date())

  return (
    <div ref={streamRef} className="calendar-month-stream" role="region" aria-label="连续月历" tabIndex={0} onScroll={updateAnchorFromScroll}>
      {months.map((month) => {
        const days = daysForMonth(month.date, weekStartsOn)
        return <section key={month.key} ref={(node) => { if (node) sectionRefs.current.set(month.key, node); else sectionRefs.current.delete(month.key) }} className="calendar-stream-month" aria-labelledby={`calendar-stream-month-${month.key}`}>
          <header><h2 id={`calendar-stream-month-${month.key}`}>{month.date.getFullYear()}年{month.date.getMonth() + 1}月</h2></header>
          <div className="calendar-stream-weekdays" aria-hidden="true">{weekdayLabels.map((label) => <span key={label}>{label}</span>)}</div>
          <div className="calendar-stream-grid">
            {days.map((date) => {
              const dateKey = localDateKey(date)
              const inMonth = date.getMonth() === month.date.getMonth()
              const holiday = showHolidays ? chinaHolidayStatus(date) : null
              const secondary = calendarSecondaryLabel(date, { showLunar, showHolidays })
              const entries = entriesByDate.get(dateKey) ?? []
              return <div key={dateKey} className={`calendar-stream-day${inMonth ? '' : ' outside'}${dateKey === todayKey ? ' today' : ''}`} data-date={dateKey}>
                <button className="calendar-stream-day-label" type="button" aria-label={`在${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日新建任务`} onClick={(event) => onCreateDate(date, event.currentTarget)}>
                  <span>{date.getDate()}</span>{holiday && <i className={`calendar-holiday-status ${holiday}`}>{holiday === 'rest' ? '休' : '班'}</i>}{secondary && <small>{secondary}</small>}
                </button>
                <div className="calendar-stream-events">
                  {entries.map((item) => {
                    const completed = 'completed' in item && item.completed
                    const color = isTask(item) ? item.listColor : item.color
                    const task = isTask(item)
                    return <button key={item.id} type="button" className={`calendar-stream-event${completed ? ' completed' : ''}${task ? ` priority-${item.priority}` : ''}`} style={calendarEventStyle(color)} aria-label={`${completed ? '已完成 ' : ''}${item.title}`} onClick={() => { if (task) onSelectTask(item.taskId) }}>
                      {task && <i className="calendar-event-check" aria-hidden="true">{completed ? '✓' : ''}</i>}
                      <span>{item.title}</span>
                    </button>
                  })}
                </div>
              </div>
            })}
          </div>
        </section>
      })}
    </div>
  )
}
