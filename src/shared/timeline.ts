import type { TaskDTO } from './types'
import { addCalendarDays, dateKeyInTimeZone } from './zonedDate'

export interface TimelineItem {
  task: TaskDTO
  startDay: string | null
  endDay: string | null
  kind: 'span' | 'point' | 'unscheduled' | 'invalid'
  allDay: boolean
}

export interface TimelineModel {
  rangeStart: string
  rangeEnd: string
  days: string[]
  scheduled: TimelineItem[]
  unscheduled: TimelineItem[]
}

export interface TimelineMonthSegment {
  key: string
  label: string
  startColumn: number
  span: number
}

export interface TimelineWindow {
  rangeStart: string
  rangeEnd: string
  days: string[]
  months: TimelineMonthSegment[]
}

export interface TimelinePlacement {
  item: TimelineItem
  startColumn: number
  endColumn: number
  lane: number
  clippedStart: boolean
  clippedEnd: boolean
}

export function buildTimelineModel(tasks: TaskDTO[], now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): TimelineModel {
  const items = tasks.map((task): TimelineItem => {
    if (task.localDate) return { task, startDay: task.localDate, endDay: task.localDate, kind: 'point', allDay: true }
    const startDay = task.startAt ? dateKeyInTimeZone(new Date(task.startAt), timeZone) : null
    const endDay = task.dueAt ? dateKeyInTimeZone(new Date(task.dueAt), timeZone) : null
    if (!startDay && !endDay) return { task, startDay: null, endDay: null, kind: 'unscheduled', allDay: task.allDay }
    if (task.startAt && task.dueAt && new Date(task.startAt).getTime() > new Date(task.dueAt).getTime()) {
      return { task, startDay: endDay, endDay, kind: 'invalid', allDay: task.allDay }
    }
    if (startDay && endDay) return { task, startDay, endDay, kind: 'span', allDay: task.allDay }
    const day = startDay ?? endDay
    return { task, startDay: day, endDay: day, kind: 'point', allDay: task.allDay }
  })

  const scheduled = items.filter((item) => item.kind !== 'unscheduled')
  const unscheduled = items.filter((item) => item.kind === 'unscheduled')
  const currentDay = dateKeyInTimeZone(now, timeZone)
  const [year, month] = currentDay.split('-').map(Number)
  const monthStart = `${year}-${pad(month)}-01`
  const monthEnd = `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`
  const taskDays = scheduled.flatMap((item) => [item.startDay, item.endDay]).filter((day): day is string => Boolean(day)).sort()
  const rangeStart = taskDays.length ? minDay(monthStart, addCalendarDays(taskDays[0], -3)) : monthStart
  const rangeEnd = taskDays.length ? maxDay(monthEnd, addCalendarDays(taskDays[taskDays.length - 1], 3)) : monthEnd

  return { rangeStart, rangeEnd, days: enumerateDays(rangeStart, rangeEnd), scheduled, unscheduled }
}

export function initialTimelineStart(model: TimelineModel, visibleDays: number, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  const count = Math.max(1, Math.floor(visibleDays))
  if (model.scheduled.length === 0) return addCalendarDays(dateKeyInTimeZone(now, timeZone), -1)
  const starts = model.scheduled.map((item) => item.startDay).filter((day): day is string => Boolean(day)).sort()
  const ends = model.scheduled.map((item) => item.endDay).filter((day): day is string => Boolean(day)).sort()
  if (!starts.length || !ends.length) return addCalendarDays(dateKeyInTimeZone(now, timeZone), -1)
  const earliest = starts[0]
  const latest = ends[ends.length - 1]
  if (calendarDayDistance(earliest, latest) + 1 > count) return earliest
  return maxDay(addCalendarDays(earliest, -2), addCalendarDays(latest, -(count - 1)))
}

export function buildTimelineWindow(startDay: string, visibleDays: number): TimelineWindow {
  const count = Math.max(1, Math.floor(visibleDays))
  const days = Array.from({ length: count }, (_, index) => addCalendarDays(startDay, index))
  const months: TimelineMonthSegment[] = []
  days.forEach((day, index) => {
    const key = day.slice(0, 7)
    const previous = months[months.length - 1]
    if (previous?.key === key) previous.span += 1
    else months.push({ key, label: `${Number(day.slice(5, 7))}月`, startColumn: index, span: 1 })
  })
  return { rangeStart: days[0], rangeEnd: days[days.length - 1], days, months }
}

export function placeTimelineItems(items: TimelineItem[], window: TimelineWindow): TimelinePlacement[] {
  const indexed = items.map((item, sourceIndex) => ({ item, sourceIndex }))
    .filter(({ item }) => Boolean(item.startDay && item.endDay && item.endDay >= window.rangeStart && item.startDay <= window.rangeEnd))
    .sort((left, right) => left.item.startDay!.localeCompare(right.item.startDay!) || left.item.endDay!.localeCompare(right.item.endDay!) || left.sourceIndex - right.sourceIndex)
  const laneEnds: string[] = []
  return indexed.map(({ item }) => {
    const startDay = maxDay(item.startDay!, window.rangeStart)
    const endDay = minDay(item.endDay!, window.rangeEnd)
    let lane = laneEnds.findIndex((laneEnd) => laneEnd < startDay)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = endDay
    return {
      item,
      startColumn: calendarDayDistance(window.rangeStart, startDay),
      endColumn: calendarDayDistance(window.rangeStart, endDay) + 1,
      lane,
      clippedStart: item.startDay! < window.rangeStart,
      clippedEnd: item.endDay! > window.rangeEnd
    }
  })
}

export function calendarDayDistance(startDay: string, endDay: string): number {
  const [startYear, startMonth, startDate] = startDay.split('-').map(Number)
  const [endYear, endMonth, endDate] = endDay.split('-').map(Number)
  return Math.round((Date.UTC(endYear, endMonth - 1, endDate) - Date.UTC(startYear, startMonth - 1, startDate)) / 86_400_000)
}

function enumerateDays(start: string, end: string): string[] {
  const result: string[] = []
  for (let day = start; day <= end; day = addCalendarDays(day, 1)) result.push(day)
  return result
}

function minDay(left: string, right: string): string { return left < right ? left : right }
function maxDay(left: string, right: string): string { return left > right ? left : right }
function pad(value: number): string { return String(value).padStart(2, '0') }
