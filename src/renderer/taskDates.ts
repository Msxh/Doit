import type { TaskDTO, TaskPatchInput } from '../shared/types'
import { addCalendarDays, dateKeyInTimeZone, localDateToEndIso as zonedLocalDateToEndIso, zonedMidnightToUtc } from '../shared/zonedDate'

export type DateShortcutKind = 'today' | 'tomorrow' | 'next-week'
export type TaskDatePatch = Pick<TaskPatchInput, 'allDay' | 'localDate' | 'startAt' | 'dueAt'>

export function runtimeTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function todayDateKey(now = new Date(), timeZone = runtimeTimeZone()): string {
  return dateKeyInTimeZone(now, timeZone)
}

export function localDateToEndIso(day: string, timeZone = runtimeTimeZone()): string {
  return zonedLocalDateToEndIso(day, timeZone)
}

export function buildAllDayPatch(day: string, timeZone = runtimeTimeZone()): TaskDatePatch {
  return { allDay: true, localDate: day, startAt: null, dueAt: localDateToEndIso(day, timeZone) }
}

export function clearTaskDatePatch(): TaskDatePatch {
  return { allDay: false, localDate: null, startAt: null, dueAt: null }
}

export function currentTaskOccurrenceKey(task: Pick<TaskDTO, 'repeatRule' | 'allDay' | 'localDate' | 'timezone' | 'startAt' | 'dueAt'>): string | null {
  if (!task.repeatRule) return null
  try {
    if (task.allDay && task.localDate) return zonedMidnightToUtc(task.localDate, task.timezone).toISOString()
    const timestamp = task.startAt ?? task.dueAt
    if (!timestamp) return null
    const date = new Date(timestamp)
    return Number.isFinite(date.getTime()) ? date.toISOString() : null
  } catch {
    return null
  }
}

export function nextWeekStart(now: Date, weekStartsOn: 0 | 1, timeZone = runtimeTimeZone()): string {
  const today = dateKeyInTimeZone(now, timeZone)
  const weekday = parseDay(today).getUTCDay()
  const daysUntilNextWeek = ((weekStartsOn - weekday + 7) % 7) || 7
  return addCalendarDays(today, daysUntilNextWeek)
}

export function buildDateShortcutPatch(kind: DateShortcutKind, now: Date, weekStartsOn: 0 | 1, timeZone = runtimeTimeZone()): TaskDatePatch {
  const today = dateKeyInTimeZone(now, timeZone)
  const day = kind === 'today' ? today : kind === 'tomorrow' ? addCalendarDays(today, 1) : nextWeekStart(now, weekStartsOn, timeZone)
  return buildAllDayPatch(day, timeZone)
}

function parseDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date, 12))
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
