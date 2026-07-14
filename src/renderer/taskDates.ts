import type { TaskPatchInput } from '../shared/types'

export type DateShortcutKind = 'today' | 'tomorrow' | 'next-week'
export type TaskDatePatch = Pick<TaskPatchInput, 'allDay' | 'localDate' | 'startAt' | 'dueAt'>

export function runtimeTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function localDateToEndIso(day: string, timeZone = runtimeTimeZone()): string {
  const nextDay = addCalendarDays(day, 1)
  return new Date(zonedMidnightToUtc(nextDay, timeZone).getTime() - 1).toISOString()
}

export function buildAllDayPatch(day: string, timeZone = runtimeTimeZone()): TaskDatePatch {
  return { allDay: true, localDate: day, startAt: null, dueAt: localDateToEndIso(day, timeZone) }
}

export function clearTaskDatePatch(): TaskDatePatch {
  return { allDay: false, localDate: null, startAt: null, dueAt: null }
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

function dateKeyInTimeZone(date: Date, timeZone: string): string {
  const values = dateParts(date, timeZone)
  return `${values.year}-${pad(values.month)}-${pad(values.day)}`
}

function addCalendarDays(day: string, amount: number): string {
  const date = parseDay(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function parseDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date, 12))
}

function zonedMidnightToUtc(day: string, timeZone: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  const desired = Date.UTC(year, month - 1, date, 0, 0, 0, 0)
  let timestamp = desired
  for (let pass = 0; pass < 4; pass += 1) {
    const actual = dateParts(new Date(timestamp), timeZone)
    const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second)
    const adjustment = desired - represented
    timestamp += adjustment
    if (adjustment === 0) break
  }
  return new Date(timestamp)
}

function dateParts(date: Date, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour'), minute: value('minute'), second: value('second') }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
