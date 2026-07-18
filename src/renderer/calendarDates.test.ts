import { describe, expect, it } from 'vitest'
import { calendarRange, calendarTitle, continuousMonthRanges, createDraftFromSelection, localDateKey, moveCalendarAnchor } from './calendarDates'

describe('calendar dates', () => {
  it('uses deterministic local ranges for all seven views', () => {
    const anchor = new Date(2026, 8, 16, 12)
    expect(localDateKey(calendarRange('year', anchor).start)).toBe('2026-01-01')
    expect(localDateKey(calendarRange('year', anchor).end)).toBe('2027-01-01')
    expect(localDateKey(calendarRange('month', anchor).start)).toBe('2026-08-30')
    expect(localDateKey(calendarRange('month', anchor).end)).toBe('2026-10-04')
    expect(localDateKey(calendarRange('week', anchor).start)).toBe('2026-09-13')
    expect(localDateKey(calendarRange('week', anchor).end)).toBe('2026-09-20')
    expect(localDateKey(calendarRange('day', anchor).end)).toBe('2026-09-17')
    expect(localDateKey(calendarRange('agenda', anchor).end)).toBe('2026-10-01')
    expect(localDateKey(calendarRange('threeDay', anchor).end)).toBe('2026-09-19')
    expect(localDateKey(calendarRange('twoWeek', anchor).end)).toBe('2026-09-27')
    expect(localDateKey(calendarRange('week', anchor, 1).start)).toBe('2026-09-14')
  })

  it('uses TickTick month titles with an explicit year and moves by each view span', () => {
    const anchor = new Date(2026, 11, 31, 12)
    expect(calendarTitle('year', anchor)).toBe('2026年')
    expect(calendarTitle('month', anchor)).toBe('2026年12月')
    expect(calendarTitle('week', anchor)).toBe('12月')
    expect(localDateKey(moveCalendarAnchor('year', anchor, 1))).toBe('2027-12-31')
    expect(localDateKey(moveCalendarAnchor('month', anchor, 1))).toBe('2027-01-31')
    expect(localDateKey(moveCalendarAnchor('threeDay', anchor, 1))).toBe('2027-01-03')
    expect(localDateKey(moveCalendarAnchor('twoWeek', anchor, -1))).toBe('2026-12-17')
  })

  it('splits the continuous month stream into IPC-safe query windows', () => {
    const ranges = continuousMonthRanges(new Date(2026, 6, 18, 12))

    expect(ranges).toHaveLength(2)
    expect(localDateKey(ranges[0].start)).toBe('2026-01-01')
    expect(localDateKey(ranges.at(-1)!.end)).toBe('2027-04-01')
    expect(ranges[0].end.getTime()).toBe(ranges[1].start.getTime())
    expect(ranges.every(({ start, end }) => end.getTime() - start.getTime() <= 400 * 86_400_000)).toBe(true)
  })

  it('normalizes click, timed selection, and exclusive all-day end values', () => {
    const clicked = createDraftFromSelection(new Date(2026, 8, 6, 0), null, true)
    expect(clicked).toEqual({ allDay: true, localDate: '2026-09-06', startAt: null, dueAt: null })

    const timedStart = new Date('2026-09-06T09:00:00.000Z')
    expect(createDraftFromSelection(timedStart, null, false).dueAt).toBe('2026-09-06T10:00:00.000Z')

    const dstStart = new Date('2026-03-08T00:00:00-05:00')
    const dstExclusiveEnd = new Date('2026-03-09T00:00:00-04:00')
    expect(createDraftFromSelection(dstStart, dstExclusiveEnd, true).dueAt).toBe('2026-03-09T04:00:00.000Z')
  })
})
