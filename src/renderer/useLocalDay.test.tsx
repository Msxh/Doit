import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { localDayKey, localMonthWindow, millisecondsUntilNextLocalDay, useLocalDayKey } from './useLocalDay'

afterEach(() => vi.useRealTimers())

describe('local-day clock', () => {
  it('advances mounted views just after the next local midnight', () => {
    vi.useFakeTimers()
    const beforeMidnight = new Date(2026, 6, 17, 23, 59, 59, 900)
    vi.setSystemTime(beforeMidnight)
    const { result } = renderHook(() => useLocalDayKey())
    expect(result.current).toBe('2026-07-17')

    act(() => vi.advanceTimersByTime(millisecondsUntilNextLocalDay(beforeMidnight)))
    expect(result.current).toBe('2026-07-18')
  })

  it('builds a complete natural-month window from local calendar boundaries', () => {
    const window = localMonthWindow('2026-07-31')
    expect(localDayKey(new Date(window.start))).toBe('2026-07-01')
    expect(localDayKey(new Date(new Date(window.end).getTime() - 1))).toBe('2026-07-31')
  })
})
