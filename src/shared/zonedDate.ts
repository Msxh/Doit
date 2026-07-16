export function dateKeyInTimeZone(date: Date, timeZone: string): string {
  const values = zonedDateParts(date, timeZone)
  return `${values.year}-${pad(values.month)}-${pad(values.day)}`
}

export function addCalendarDays(day: string, amount: number): string {
  const date = parseDay(day)
  date.setUTCDate(date.getUTCDate() + amount)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function localDateToEndIso(day: string, timeZone: string): string {
  const nextDay = addCalendarDays(day, 1)
  return new Date(zonedMidnightToUtc(nextDay, timeZone).getTime() - 1).toISOString()
}

/** Converts FullCalendar's local-zone all-day range into a task-zone inclusive due instant. */
export function allDayDueAtFromExclusiveEnd(day: string, startIso: string, endExclusiveIso: string | null, timeZone: string): string {
  if (!endExclusiveIso) return localDateToEndIso(day, timeZone)
  const start = new Date(startIso)
  const end = new Date(endExclusiveIso)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) return localDateToEndIso(day, timeZone)
  // FullCalendar's Date values use the renderer/system zone, which can differ
  // from the task zone. A rounded duration preserves calendar-day spans across
  // both that zone difference and 23/25-hour daylight-saving days.
  const spanDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000))
  return localDateToEndIso(addCalendarDays(day, spanDays - 1), timeZone)
}

/** Converts Doit's inclusive all-day due instant into a calendar-exclusive local date. */
export function allDayExclusiveEndDate(day: string, dueAt: string | null, timeZone: string): string {
  if (!dueAt) return addCalendarDays(day, 1)
  const due = new Date(dueAt)
  if (!Number.isFinite(due.getTime())) return addCalendarDays(day, 1)
  const exclusive = dateKeyInTimeZone(new Date(due.getTime() + 1), timeZone)
  return exclusive > day ? exclusive : addCalendarDays(day, 1)
}

export function zonedMidnightToUtc(day: string, timeZone: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  const desired = Date.UTC(year, month - 1, date)
  let timestamp = desired
  for (let pass = 0; pass < 4; pass += 1) {
    const actual = zonedDateParts(new Date(timestamp), timeZone)
    const represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second)
    const adjustment = desired - represented
    timestamp += adjustment
    if (adjustment === 0) break
  }
  return new Date(timestamp)
}

function parseDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date, 12))
}

function zonedDateParts(date: Date, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return { year: value('year'), month: value('month'), day: value('day'), hour: value('hour'), minute: value('minute'), second: value('second') }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
