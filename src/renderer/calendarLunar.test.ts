import { afterEach, describe, expect, it, vi } from 'vitest'
import { calendarSecondaryLabel } from './calendarLunar'

afterEach(() => vi.restoreAllMocks())

describe('calendar lunar labels', () => {
  it('prefers known lunar festivals and solar terms', () => {
    expect(calendarSecondaryLabel(new Date(2026, 8, 25, 12))).toBe('中秋节')
    expect(calendarSecondaryLabel(new Date(2026, 8, 7, 12))).toBe('白露')
  })

  it('falls back safely when the Chinese calendar formatter is unavailable', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new Error('unsupported calendar') })
    expect(calendarSecondaryLabel(new Date(2026, 6, 14, 12))).toBe('')
  })
})
