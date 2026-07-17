import { describe, expect, it } from 'vitest'
import type { HabitCheckInDTO, HabitDTO } from '../shared/types'
import { buildSmartHabitEntries, countSmartHabitEntries } from './smartHabits'

const habit: HabitDTO = {
  id: 'read', name: '阅读', encouragement: '', icon: '📖', color: '#5B8FF9', section: 'evening',
  frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-16', endDate: null }, checkInMode: 'complete', targetAmount: 1, unit: '次',
  reminderTimes: [], showInToday: true, showInNext7: true, logsEnabled: true, checkedStyle: 'check', position: 1, archivedAt: null,
  createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z'
}
const checkIn: HabitCheckInDTO = {
  id: 'check', habitId: habit.id, localDate: '2026-07-16', amount: 1, completed: true, mood: null, note: '', createdAt: '', updatedAt: ''
}

describe('smart habit entries', () => {
  it('honors separate today and next-7 visibility settings', () => {
    expect(buildSmartHabitEntries([{ ...habit, showInToday: false }], [], 'today', '2026-07-16')).toEqual([])
    expect(buildSmartHabitEntries([{ ...habit, showInNext7: false }], [], 'next7', '2026-07-16')).toEqual([])
    expect(buildSmartHabitEntries([habit], [checkIn], 'today', '2026-07-16')).toEqual([
      expect.objectContaining({ id: 'read:2026-07-16', localDate: '2026-07-16', checkIn })
    ])
  })

  it('emits exactly seven local days and skips unscheduled weekdays', () => {
    const weekdays: HabitDTO = { ...habit, id: 'weekdays', frequency: { ...habit.frequency, type: 'specific-days', daysOfWeek: [1, 2, 3, 4, 5] } }
    const entries = buildSmartHabitEntries([weekdays], [], 'next7', '2026-07-16')
    expect(entries.map((item) => item.localDate)).toEqual(['2026-07-16', '2026-07-17', '2026-07-20', '2026-07-21', '2026-07-22'])
  })

  it('shows interval habits only on dates aligned to their anchor', () => {
    const interval: HabitDTO = { ...habit, id: 'interval', frequency: { type: 'interval', target: 1, daysOfWeek: [], intervalDays: 3, startDate: '2026-07-16', endDate: null } }
    expect(buildSmartHabitEntries([interval], [], 'next7', '2026-07-16').map((item) => item.localDate)).toEqual([
      '2026-07-16', '2026-07-19', '2026-07-22'
    ])
  })

  it('counts the same scheduled entries shown in both smart lists', () => {
    const todayOnly = { ...habit, id: 'today-only', showInNext7: false }
    expect(countSmartHabitEntries([habit, todayOnly], '2026-07-16')).toEqual({ today: 2, next7: 7 })
  })
})
