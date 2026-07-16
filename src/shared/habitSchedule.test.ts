import { describe, expect, it } from 'vitest'
import { isHabitScheduledOn, validateHabitDateRange } from './habitSchedule'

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

  it('rejects malformed and reversed ranges', () => {
    expect(validateHabitDateRange({ type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-20', endDate: '2026-07-19' })).toBe(false)
    expect(validateHabitDateRange({ type: 'daily', target: 1, daysOfWeek: [], startDate: 'bad' })).toBe(false)
  })
})
