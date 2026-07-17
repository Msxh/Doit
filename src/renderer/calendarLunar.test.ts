import { afterEach, describe, expect, it, vi } from 'vitest'
import { calendarSecondaryLabel, chinaHolidayStatus } from './calendarLunar'

afterEach(() => vi.restoreAllMocks())

describe('calendar lunar labels', () => {
  it('prefers known lunar festivals and solar terms', () => {
    expect(calendarSecondaryLabel(new Date(2026, 8, 25, 12))).toBe('中秋节')
    expect(calendarSecondaryLabel(new Date(2026, 8, 7, 12))).toBe('白露')
  })

  it('separates holiday labels and official 2026 rest/work markers from lunar display', () => {
    expect(calendarSecondaryLabel(new Date(2026, 8, 25, 12), { showLunar: false, showHolidays: true })).toBe('中秋节')
    expect(calendarSecondaryLabel(new Date(2026, 8, 25, 12), { showLunar: false, showHolidays: false })).toBe('')
    expect(chinaHolidayStatus(new Date(2026, 5, 20, 12))).toBe('rest')
    expect(chinaHolidayStatus(new Date(2026, 4, 9, 12))).toBe('work')
    expect(chinaHolidayStatus(new Date(2026, 6, 1, 12))).toBeNull()
  })

  it('falls back safely when the Chinese calendar formatter is unavailable', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new Error('unsupported calendar') })
    expect(calendarSecondaryLabel(new Date(2026, 6, 14, 12))).toBe('')
  })
})
