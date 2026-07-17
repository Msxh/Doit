import { describe, expect, it } from 'vitest'
import { habitStreakSummary, isHabitScheduledOn, validateHabitDateRange } from './habitSchedule'

describe('habit scheduling', () => {
  it('honors inclusive start/end dates', () => {
    const frequency = { type: 'daily' as const, target: 1, daysOfWeek: [], startDate: '2026-03-08', endDate: '2026-03-10' }
    expect(isHabitScheduledOn(frequency, '2026-03-07')).toBe(false)
    expect(isHabitScheduledOn(frequency, '2026-03-08')).toBe(true)
    expect(isHabitScheduledOn(frequency, '2026-03-10')).toBe(true)
    expect(isHabitScheduledOn(frequency, '2026-03-11')).toBe(false)
  })

  it('uses local noon for specific weekdays across DST boundaries', () => {
    const frequency = { type: 'specific-days' as const, target: 1, daysOfWeek: [0], startDate: '2026-01-01', endDate: null }
    expect(isHabitScheduledOn(frequency, '2026-03-08')).toBe(true)
    expect(isHabitScheduledOn(frequency, '2026-03-09')).toBe(false)
  })

  it('anchors interval habits to their start date across DST boundaries', () => {
    const frequency = { type: 'interval' as const, target: 1, daysOfWeek: [], intervalDays: 2, startDate: '2026-03-07', endDate: null }
    expect(isHabitScheduledOn(frequency, '2026-03-07')).toBe(true)
    expect(isHabitScheduledOn(frequency, '2026-03-08')).toBe(false)
    expect(isHabitScheduledOn(frequency, '2026-03-09')).toBe(true)
  })

  it('rejects malformed and reversed ranges', () => {
    expect(validateHabitDateRange({ type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-20', endDate: '2026-07-19' })).toBe(false)
    expect(validateHabitDateRange({ type: 'daily', target: 1, daysOfWeek: [], startDate: 'bad' })).toBe(false)
    expect(validateHabitDateRange({ type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-02-30' })).toBe(false)
  })

  it('keeps yesterday\'s streak alive until the current day ends', () => {
    expect(habitStreakSummary(
      { type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-14' },
      ['2026-07-14', '2026-07-15', '2026-07-16'],
      '2026-07-17'
    )).toEqual({ currentStreak: 3, bestStreak: 3 })
  })

  it('continues daily streaks across calendar years', () => {
    expect(habitStreakSummary(
      { type: 'daily', target: 1, daysOfWeek: [], startDate: '2025-12-30' },
      ['2025-12-30', '2025-12-31', '2026-01-01'],
      '2026-01-01'
    )).toEqual({ currentStreak: 3, bestStreak: 3 })
  })

  it('does not let unscheduled weekdays break a specific-days streak', () => {
    expect(habitStreakSummary(
      { type: 'specific-days', target: 1, daysOfWeek: [1, 3], startDate: '2026-07-13' },
      ['2026-07-13', '2026-07-15'],
      '2026-07-17'
    )).toEqual({ currentStreak: 2, bestStreak: 2 })
  })

  it('grants the current weekly target a grace period but counts it once met', () => {
    const frequency = { type: 'weekly' as const, target: 2, daysOfWeek: [], startDate: '2026-07-06' }
    expect(habitStreakSummary(frequency, ['2026-07-06', '2026-07-08'], '2026-07-14')).toEqual({ currentStreak: 1, bestStreak: 1 })
    expect(habitStreakSummary(frequency, ['2026-07-06', '2026-07-08', '2026-07-13', '2026-07-14'], '2026-07-14')).toEqual({ currentStreak: 2, bestStreak: 2 })
  })
})
