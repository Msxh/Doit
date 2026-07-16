import type { HabitCheckInDTO, HabitDTO } from '../shared/types'
import { addCalendarDays } from '../shared/zonedDate'
import { isHabitScheduledOn } from '../shared/habitSchedule'

export interface SmartHabitEntry {
  id: string
  habit: HabitDTO
  localDate: string
  checkIn: HabitCheckInDTO | null
}

const SECTION_ORDER: Record<HabitDTO['section'], number> = { morning: 0, afternoon: 1, evening: 2, other: 3 }

export function buildSmartHabitEntries(habits: HabitDTO[], checkIns: HabitCheckInDTO[], view: 'today' | 'next7', today: string): SmartHabitEntry[] {
  const byHabitAndDate = new Map(checkIns.map((item) => [`${item.habitId}:${item.localDate}`, item]))
  const days = Array.from({ length: view === 'today' ? 1 : 7 }, (_, index) => addCalendarDays(today, index))
  const visible = habits.filter((habit) => !habit.archivedAt && (view === 'today' ? habit.showInToday : habit.showInNext7))

  return days.flatMap((localDate) => visible
    .filter((habit) => isHabitScheduledOn(habit.frequency, localDate))
    .sort((left, right) => SECTION_ORDER[left.section] - SECTION_ORDER[right.section] || left.position - right.position || left.id.localeCompare(right.id))
    .map((habit) => ({
      id: `${habit.id}:${localDate}`,
      habit,
      localDate,
      checkIn: byHabitAndDate.get(`${habit.id}:${localDate}`) ?? null
    })))
}

export function countSmartHabitEntries(habits: HabitDTO[], today: string): { today: number; next7: number } {
  return {
    today: buildSmartHabitEntries(habits, [], 'today', today).length,
    next7: buildSmartHabitEntries(habits, [], 'next7', today).length
  }
}
