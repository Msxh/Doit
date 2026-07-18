import { addDays, addHours, addMonths, addYears, endOfMonth, startOfDay, startOfMonth, startOfWeek, startOfYear } from 'date-fns'

export type CalendarViewId = 'year' | 'month' | 'week' | 'day' | 'agenda' | 'threeDay' | 'twoWeek'

export interface CalendarViewOption {
  id: CalendarViewId
  label: string
  shortLabel: string
}

export interface CalendarDateRange {
  start: Date
  end: Date
}

export interface CalendarCreateDraft {
  allDay: boolean
  localDate: string | null
  startAt: string | null
  dueAt: string | null
}

export const CALENDAR_VIEWS: CalendarViewOption[] = [
  { id: 'year', label: '年视图', shortLabel: '年' },
  { id: 'month', label: '月视图', shortLabel: '月' },
  { id: 'week', label: '周视图', shortLabel: '周' },
  { id: 'day', label: '日视图', shortLabel: '日' },
  { id: 'agenda', label: '日程视图', shortLabel: '日程' },
  { id: 'threeDay', label: '多日视图', shortLabel: '3日' },
  { id: 'twoWeek', label: '多周视图', shortLabel: '2周' }
]

export const FULL_CALENDAR_VIEW: Partial<Record<CalendarViewId, string>> = {
  month: 'dayGridMonth',
  week: 'timeGridWeek',
  day: 'timeGridDay',
  threeDay: 'threeDay',
  twoWeek: 'twoWeek'
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function calendarRange(view: CalendarViewId, anchor: Date, weekStartsOn: 0 | 1 = 0): CalendarDateRange {
  const day = startOfDay(anchor)
  if (view === 'year') {
    const start = startOfYear(day)
    return { start, end: addYears(start, 1) }
  }
  if (view === 'month') {
    const start = startOfWeek(startOfMonth(day), { weekStartsOn })
    const end = addDays(startOfWeek(endOfMonth(day), { weekStartsOn }), 7)
    return { start, end }
  }
  if (view === 'week') {
    const start = startOfWeek(day, { weekStartsOn })
    return { start, end: addDays(start, 7) }
  }
  if (view === 'agenda') {
    const start = startOfMonth(day)
    return { start, end: addMonths(start, 1) }
  }
  if (view === 'threeDay') return { start: day, end: addDays(day, 3) }
  if (view === 'twoWeek') {
    const start = startOfWeek(day, { weekStartsOn })
    return { start, end: addDays(start, 14) }
  }
  return { start: day, end: addDays(day, 1) }
}

/**
 * The month stream renders six months before and eight months after its anchor.
 * The IPC contract deliberately caps any one calendar read at 400 days, so the
 * visual stream needs two contiguous reads instead of a single oversized one.
 */
export function continuousMonthRanges(anchor: Date, maxRangeDays = 400): CalendarDateRange[] {
  const start = startOfMonth(addMonths(anchor, -6))
  const end = startOfMonth(addMonths(anchor, 9))
  const maxDuration = maxRangeDays * 86_400_000
  const ranges: CalendarDateRange[] = []

  for (let cursor = start; cursor < end;) {
    const next = new Date(Math.min(cursor.getTime() + maxDuration, end.getTime()))
    ranges.push({ start: cursor, end: next })
    cursor = next
  }

  return ranges
}

export function calendarTitle(view: CalendarViewId, anchor: Date): string {
  if (view === 'year') return `${anchor.getFullYear()}年`
  if (view === 'month') return `${anchor.getFullYear()}年${anchor.getMonth() + 1}月`
  return `${anchor.getMonth() + 1}月`
}

export function moveCalendarAnchor(view: CalendarViewId, anchor: Date, direction: -1 | 1): Date {
  if (view === 'year') return addYears(anchor, direction)
  if (view === 'month' || view === 'agenda') return addMonths(anchor, direction)
  if (view === 'week') return addDays(anchor, 7 * direction)
  if (view === 'threeDay') return addDays(anchor, 3 * direction)
  if (view === 'twoWeek') return addDays(anchor, 14 * direction)
  return addDays(anchor, direction)
}

export function createDraftFromSelection(start: Date, end: Date | null, allDay: boolean): CalendarCreateDraft {
  if (!allDay) {
    return {
      allDay: false,
      localDate: null,
      startAt: start.toISOString(),
      dueAt: (end ?? addHours(start, 1)).toISOString()
    }
  }

  if (!end) {
    return { allDay: true, localDate: localDateKey(start), startAt: null, dueAt: null }
  }

  return {
    allDay: true,
    localDate: localDateKey(start),
    startAt: start.toISOString(),
    dueAt: end.toISOString()
  }
}
