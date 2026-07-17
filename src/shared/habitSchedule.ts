import type { HabitFrequencyDTO } from './types'

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isHabitScheduledOn(frequency: HabitFrequencyDTO, localDate: string): boolean {
  if (!isRealLocalDate(localDate)) return false
  if (frequency.startDate && localDate < frequency.startDate) return false
  if (frequency.endDate && localDate > frequency.endDate) return false
  if (frequency.type === 'daily' || frequency.type === 'weekly') return true
  if (frequency.type === 'interval') {
    const intervalDays = frequency.intervalDays
    if (!frequency.startDate || intervalDays === undefined || !Number.isInteger(intervalDays) || intervalDays < 1) return false
    return localDayDistance(frequency.startDate, localDate) % intervalDays === 0
  }
  const day = new Date(`${localDate}T12:00:00`).getDay()
  return frequency.daysOfWeek.includes(day)
}

export function validateHabitDateRange(frequency: HabitFrequencyDTO): boolean {
  if (frequency.startDate && !isRealLocalDate(frequency.startDate)) return false
  if (frequency.endDate && !isRealLocalDate(frequency.endDate)) return false
  return !frequency.startDate || !frequency.endDate || frequency.endDate >= frequency.startDate
}

export function habitStreakSummary(
  frequency: HabitFrequencyDTO,
  completedDates: Iterable<string>,
  today: string
): { currentStreak: number; bestStreak: number } {
  if (!isRealLocalDate(today)) return { currentStreak: 0, bestStreak: 0 }
  const completed = new Set([...completedDates].filter((date) => isRealLocalDate(date) && date <= today))
  const firstCompletion = [...completed].sort()[0]
  const start = frequency.startDate ?? firstCompletion ?? today
  const end = frequency.endDate && frequency.endDate < today ? frequency.endDate : today
  if (!isRealLocalDate(start) || !isRealLocalDate(end) || start > end) return { currentStreak: 0, bestStreak: 0 }

  const dates = inclusiveLocalDateRange(start, end)
  if (frequency.type === 'weekly') {
    const weeks = [...new Set(dates.map(localWeekKey))]
    const counts = new Map<string, number>()
    for (const date of completed) {
      if (date < start || date > end) continue
      const week = localWeekKey(date)
      counts.set(week, (counts.get(week) ?? 0) + 1)
    }
    const met = (week: string) => (counts.get(week) ?? 0) >= frequency.target
    const bestStreak = longestRun(weeks.map(met))
    const eligible = [...weeks]
    const currentWeek = localWeekKey(today)
    if (eligible.at(-1) === currentWeek && !met(currentWeek)) eligible.pop()
    return { currentStreak: countTrailing(eligible.map(met)), bestStreak }
  }

  const scheduled = dates.filter((date) => isHabitScheduledOn(frequency, date))
  const bestStreak = longestRun(scheduled.map((date) => completed.has(date)))
  if (scheduled.at(-1) === today && !completed.has(today)) scheduled.pop()
  return { currentStreak: countTrailing(scheduled.map((date) => completed.has(date))), bestStreak }
}

function inclusiveLocalDateRange(start: string, end: string): string[] {
  const result: string[] = []
  const cursor = new Date(`${start}T12:00:00`)
  for (let guard = 0; guard < 366_000; guard += 1) {
    const key = localDateKey(cursor)
    if (key > end) break
    result.push(key)
    cursor.setDate(cursor.getDate() + 1)
  }
  return result
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDayDistance(start: string, end: string): number {
  const [startYear, startMonth, startDay] = start.split('-').map(Number)
  const [endYear, endMonth, endDay] = end.split('-').map(Number)
  return Math.round((Date.UTC(endYear, endMonth - 1, endDay) - Date.UTC(startYear, startMonth - 1, startDay)) / 86_400_000)
}

function isRealLocalDate(value: string): boolean {
  if (!LOCAL_DATE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  return year >= 1900 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function localWeekKey(localDate: string): string {
  const date = new Date(`${localDate}T12:00:00`)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return localDateKey(date)
}

function longestRun(values: boolean[]): number {
  let best = 0
  let running = 0
  for (const value of values) {
    running = value ? running + 1 : 0
    best = Math.max(best, running)
  }
  return best
}

function countTrailing(values: boolean[]): number {
  let count = 0
  for (let index = values.length - 1; index >= 0 && values[index]; index -= 1) count += 1
  return count
}
