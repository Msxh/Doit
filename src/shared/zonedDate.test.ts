import { describe, expect, it } from 'vitest'
import { allDayDueAtFromExclusiveEnd, allDayExclusiveEndDate } from './zonedDate'

describe('all-day calendar boundaries', () => {
  it('round-trips a multi-day inclusive due date through an exclusive calendar end', () => {
    const dueAt = allDayDueAtFromExclusiveEnd('2026-07-16', '2026-07-15T16:00:00.000Z', '2026-07-18T16:00:00.000Z', 'Asia/Shanghai')
    expect(dueAt).toBe('2026-07-18T15:59:59.999Z')
    expect(allDayExclusiveEndDate('2026-07-16', dueAt, 'Asia/Shanghai')).toBe('2026-07-19')
  })

  it('preserves the local date span across a daylight-saving transition', () => {
    const dueAt = allDayDueAtFromExclusiveEnd('2026-03-07', '2026-03-07T05:00:00.000Z', '2026-03-10T04:00:00.000Z', 'America/New_York')
    expect(dueAt).toBe('2026-03-10T03:59:59.999Z')
    expect(allDayExclusiveEndDate('2026-03-07', dueAt, 'America/New_York')).toBe('2026-03-10')
  })

  it('falls back to a single day when the exclusive end is missing or invalid', () => {
    expect(allDayExclusiveEndDate('2026-07-16', null, 'Asia/Shanghai')).toBe('2026-07-17')
    expect(allDayDueAtFromExclusiveEnd('2026-07-16', '2026-07-15T16:00:00.000Z', null, 'Asia/Shanghai')).toBe('2026-07-16T15:59:59.999Z')
  })

  it('preserves the span when the renderer and task use different time zones', () => {
    const dueAt = allDayDueAtFromExclusiveEnd('2026-03-07', '2026-03-06T16:00:00.000Z', '2026-03-09T16:00:00.000Z', 'America/New_York')
    expect(dueAt).toBe('2026-03-10T03:59:59.999Z')
    expect(allDayExclusiveEndDate('2026-03-07', dueAt, 'America/New_York')).toBe('2026-03-10')
  })
})
