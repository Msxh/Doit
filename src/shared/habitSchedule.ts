import type { HabitFrequencyDTO } from './types'

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isHabitScheduledOn(frequency: HabitFrequencyDTO, localDate: string): boolean {
  if (!LOCAL_DATE.test(localDate)) return false
  if (frequency.startDate && localDate < frequency.startDate) return false
  if (frequency.endDate && localDate > frequency.endDate) return false
  if (frequency.type === 'daily' || frequency.type === 'weekly') return true
  const day = new Date(`${localDate}T12:00:00`).getDay()
  return frequency.daysOfWeek.includes(day)
}

export function validateHabitDateRange(frequency: HabitFrequencyDTO): boolean {
  if (frequency.startDate && !LOCAL_DATE.test(frequency.startDate)) return false
  if (frequency.endDate && !LOCAL_DATE.test(frequency.endDate)) return false
  return !frequency.startDate || !frequency.endDate || frequency.endDate >= frequency.startDate
}
