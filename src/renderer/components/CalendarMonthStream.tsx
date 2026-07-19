import { useEffect, useMemo, useRef, useState } from 'react'
import type { CalendarColorMode, CalendarEntryDTO, CalendarHabitColorMode, CalendarItemDTO } from '../../shared/types'
import { calendarSecondaryLabel, chinaHolidayStatus } from '../calendarLunar'
import { calendarEntryColor, calendarEventStyle } from '../calendarEvents'
import { localDateKey } from '../calendarDates'
import CalendarEntryTypeIcon from './CalendarEntryTypeIcon'

interface CalendarMonthStreamProps {
  anchorDate: Date
  positionRequestId?: number
  items: CalendarEntryDTO[]
  weekStartsOn: 0 | 1
  showLunar: boolean
  showHolidays: boolean
  showWeekends?: boolean
  colorMode?: CalendarColorMode
  tagColors?: ReadonlyMap<string, string>
  habitColorMode?: CalendarHabitColorMode
  habitFixedColor?: string
  showTypeIcons?: boolean
  onAnchorDateChange: (date: Date) => void
  onSelectTask: (taskId: string) => void
  onCreateDate: (date: Date, source: HTMLElement) => void
  onMoveTask?: (item: CalendarItemDTO, date: Date) => void
}

interface StreamMonth {
  date: Date
  key: string
}

const WEEKDAYS_SUNDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const STREAM_EDGE_BUFFER_MONTHS = 2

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

export default function CalendarMonthStream({ anchorDate, positionRequestId = 0, items, weekStartsOn, showLunar, showHolidays, showWeekends = true, colorMode = 'theme', tagColors = new Map(), habitColorMode = 'theme', habitFixedColor = '#E58910', showTypeIcons = true, onAnchorDateChange, onSelectTask, onCreateDate, onMoveTask }: CalendarMonthStreamProps) {
  const streamRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef(new Map<string, HTMLElement>())
  const scrollOriginKeyRef = useRef<string | null>(null)
  const handledPositionRequestIdRef = useRef(positionRequestId)
  const programmaticScrollTopRef = useRef<number | null>(null)
  const positionedWindowKeyRef = useRef<string | null>(null)
  const draggedItemIdRef = useRef<string | null>(null)
  const [dragOverDate, setDragOverDate] = useState<string | null>(null)
  const [displayAnchorDate, setDisplayAnchorDate] = useState(() => monthStart(anchorDate))
  const anchorKey = monthKey(anchorDate)
  const displayAnchorKey = monthKey(displayAnchorDate)
  const months = useMemo<StreamMonth[]>(() => Array.from({ length: 15 }, (_, index) => {
    const date = addMonths(displayAnchorDate, index - 6)
    return { date, key: monthKey(date) }
  }), [displayAnchorDate.getFullYear(), displayAnchorDate.getMonth()])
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
  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])

  useEffect(() => {
    // Toolbar navigation (including "今天") is an explicit instruction.  It
    // must always win over a scroll event that is still waiting for the
    // parent anchor update; otherwise returning to today can leave the stream
    // visually parked on the month the user just left.
    const explicitPositionRequest = handledPositionRequestIdRef.current !== positionRequestId
    handledPositionRequestIdRef.current = positionRequestId
    if (explicitPositionRequest) {
      scrollOriginKeyRef.current = null
      if (anchorKey !== displayAnchorKey) setDisplayAnchorDate(monthStart(anchorDate))
      return
    }
    // Parent anchor updates are asynchronous.  While a user scroll is being
    // reported, keep the local month window intact instead of treating the
    // previous parent value as an external navigation command.
    if (scrollOriginKeyRef.current) {
      if (scrollOriginKeyRef.current === anchorKey) scrollOriginKeyRef.current = null
      return
    }
    if (anchorKey === displayAnchorKey) return
    setDisplayAnchorDate(monthStart(anchorDate))
  }, [anchorDate, anchorKey, displayAnchorKey, positionRequestId])

  useEffect(() => {
    const stream = streamRef.current
    const target = sectionRefs.current.get(displayAnchorKey)
    if (!stream || !target) return
    const positionKey = `${displayAnchorKey}:${positionRequestId}`
    if (positionedWindowKeyRef.current === positionKey) return
    const frame = requestAnimationFrame(() => {
      const top = sectionRefs.current.get(displayAnchorKey)?.offsetTop
      if (top == null) return
      // Native scroll events are also emitted for this positioning jump.  Do
      // not interpret that event as a user changing the focused month; doing
      // so feeds a new anchor back into this component and continuously
      // recenters the stream.
      programmaticScrollTopRef.current = top
      if (typeof stream.scrollTo === 'function') stream.scrollTo({ top, behavior: 'auto' })
      else stream.scrollTop = top
      positionedWindowKeyRef.current = positionKey
    })
    return () => cancelAnimationFrame(frame)
  }, [displayAnchorKey, positionRequestId])

  const updateAnchorFromScroll = () => {
    const stream = streamRef.current
    if (!stream) return
    const programmaticTop = programmaticScrollTopRef.current
    if (programmaticTop != null) {
      if (Math.abs(stream.scrollTop - programmaticTop) <= 1) {
        programmaticScrollTopRef.current = null
        return
      }
      programmaticScrollTopRef.current = null
    }
    const probe = stream.scrollTop + 72
    const next = months.reduce<StreamMonth>((closest, month) => {
      const section = sectionRefs.current.get(month.key)
      return section && section.offsetTop <= probe ? month : closest
    }, months[0])
    if (!next || next.key === anchorKey || next.key === scrollOriginKeyRef.current) return
    scrollOriginKeyRef.current = next.key
    const nextIndex = months.findIndex((month) => month.key === next.key)
    if (nextIndex <= STREAM_EDGE_BUFFER_MONTHS || nextIndex >= months.length - STREAM_EDGE_BUFFER_MONTHS - 1) {
      // Rebuild only when the user reaches the finite stream's buffer.  The
      // active month remains on screen while its section moves back to the
      // middle of the new window, so scrolling can continue indefinitely.
      setDisplayAnchorDate(monthStart(next.date))
    }
    onAnchorDateChange(new Date(next.date.getFullYear(), next.date.getMonth(), 1))
  }

  const weekdayLabels = weekStartsOn === 0 ? WEEKDAYS_SUNDAY : [...WEEKDAYS_SUNDAY.slice(1), WEEKDAYS_SUNDAY[0]]
  const displayedWeekdayLabels = showWeekends ? weekdayLabels : weekdayLabels.filter((label) => label !== '周日' && label !== '周六')
  const todayKey = localDateKey(new Date())
  const beginTaskDrag = (event: React.DragEvent<HTMLButtonElement>, item: CalendarItemDTO) => {
    draggedItemIdRef.current = item.id
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-doit-calendar-item', item.id)
  }
  const allowTaskDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (!draggedItemIdRef.current && !event.dataTransfer.types.includes('application/x-doit-calendar-item')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  }
  const dropTask = (event: React.DragEvent<HTMLDivElement>, date: Date) => {
    const itemId = event.dataTransfer.getData('application/x-doit-calendar-item') || draggedItemIdRef.current
    draggedItemIdRef.current = null
    setDragOverDate(null)
    if (!itemId) return
    event.preventDefault()
    const item = itemsById.get(itemId)
    if (!item || !isTask(item) || item.completed || dateKeyForItem(item) === localDateKey(date)) return
    onMoveTask?.(item, date)
  }

  return (
    <div ref={streamRef} className={`calendar-month-stream${showWeekends ? '' : ' calendar-without-weekends'}`} role="region" aria-label="连续月历" tabIndex={0} onScroll={updateAnchorFromScroll}>
      {months.map((month) => {
        const days = daysForMonth(month.date, weekStartsOn)
        return <section key={month.key} ref={(node) => { if (node) sectionRefs.current.set(month.key, node); else sectionRefs.current.delete(month.key) }} className="calendar-stream-month" aria-labelledby={`calendar-stream-month-${month.key}`}>
          {month.key === anchorKey
            ? <h2 id={`calendar-stream-month-${month.key}`} className="sr-only">{month.date.getFullYear()}年{month.date.getMonth() + 1}月</h2>
            : <header><h2 id={`calendar-stream-month-${month.key}`}>{month.date.getFullYear()}年{month.date.getMonth() + 1}月</h2></header>}
          <div className="calendar-stream-weekdays" aria-hidden="true">{displayedWeekdayLabels.map((label) => <span key={label}>{label}</span>)}</div>
          <div className="calendar-stream-grid">
            {(showWeekends ? days : days.filter((date) => date.getDay() !== 0 && date.getDay() !== 6)).map((date) => {
              const dateKey = localDateKey(date)
              const inMonth = date.getMonth() === month.date.getMonth()
              const holiday = showHolidays ? chinaHolidayStatus(date) : null
              const secondary = calendarSecondaryLabel(date, { showLunar, showHolidays })
              // Adjacent months contribute leading/trailing date cells for a
              // stable seven-column grid, but their tasks belong to the real
              // month section only.  Rendering them here duplicates events
              // while scrolling between month sections.
              const entries = inMonth ? (entriesByDate.get(dateKey) ?? []) : []
              return <div key={dateKey} className={`calendar-stream-day${inMonth ? '' : ' outside'}${dateKey === todayKey ? ' today' : ''}${dragOverDate === dateKey ? ' drag-target' : ''}`} data-date={dateKey} onDragOver={(event) => { allowTaskDrop(event); if (event.defaultPrevented) setDragOverDate(dateKey) }} onDrop={(event) => dropTask(event, date)}>
                <button className="calendar-stream-day-label" type="button" aria-label={`在${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日新建任务`} onClick={(event) => onCreateDate(date, event.currentTarget)}>
                  <span>{date.getDate()}</span>{holiday && <i className={`calendar-holiday-status ${holiday}`}>{holiday === 'rest' ? '休' : '班'}</i>}{secondary && <small>{secondary}</small>}
                </button>
                <div className="calendar-stream-events">
                  {entries.map((item) => {
                    const completed = 'completed' in item && item.completed
                    const color = calendarEntryColor(item, colorMode, tagColors, habitColorMode, habitFixedColor)
                    const task = isTask(item)
                    return <button key={item.id} type="button" draggable={task && !completed} onDragStart={task && !completed ? (event) => beginTaskDrag(event, item) : undefined} onDragEnd={() => { draggedItemIdRef.current = null; setDragOverDate(null) }} className={`calendar-stream-event${completed ? ' completed' : ''}${task ? ` priority-${item.priority}` : ''}`} style={calendarEventStyle(color)} aria-label={`${completed ? '已完成 ' : ''}${item.title}`} onClick={() => { if (task) onSelectTask(item.taskId) }}>
                      {task && <i className="calendar-event-check" aria-hidden="true">{completed ? '✓' : ''}</i>}
                      {showTypeIcons && <CalendarEntryTypeIcon kind={item.kind} />}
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
