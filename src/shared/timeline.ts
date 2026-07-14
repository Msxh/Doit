import type { TaskDTO } from './types'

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

export function buildTimelineModel(tasks: TaskDTO[], now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): TimelineModel {
  const items = tasks.map((task): TimelineItem => {
    if (task.localDate) return { task, startDay: task.localDate, endDay: task.localDate, kind: 'point', allDay: true }
    const startDay = task.startAt ? zonedDay(new Date(task.startAt), timeZone) : null
    const endDay = task.dueAt ? zonedDay(new Date(task.dueAt), timeZone) : null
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
  const currentDay = zonedDay(now, timeZone)
  const [year, month] = currentDay.split('-').map(Number)
  const monthStart = `${year}-${pad(month)}-01`
  const monthEnd = `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`
  const taskDays = scheduled.flatMap((item) => [item.startDay, item.endDay]).filter((day): day is string => Boolean(day)).sort()
  const rangeStart = taskDays.length ? minDay(monthStart, addDays(taskDays[0], -3)) : monthStart
  const rangeEnd = taskDays.length ? maxDay(monthEnd, addDays(taskDays[taskDays.length - 1], 3)) : monthEnd

  return { rangeStart, rangeEnd, days: enumerateDays(rangeStart, rangeEnd), scheduled, unscheduled }
}

function zonedDay(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

function addDays(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const value = new Date(Date.UTC(year, month - 1, date + amount))
  return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`
}

function enumerateDays(start: string, end: string): string[] {
  const result: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) result.push(day)
  return result
}

function minDay(left: string, right: string): string { return left < right ? left : right }
function maxDay(left: string, right: string): string { return left > right ? left : right }
function pad(value: number): string { return String(value).padStart(2, '0') }
