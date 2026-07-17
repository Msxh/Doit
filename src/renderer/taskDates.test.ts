import { describe, expect, it } from 'vitest'
import { buildAllDayPatch, buildDateShortcutPatch, clearTaskDatePatch, currentTaskOccurrenceKey, nextWeekStart } from './taskDates'

describe('task date patches', () => {
  const zone = 'Asia/Shanghai'
  const now = new Date('2026-07-14T02:00:00.000Z')

  it('builds today, tomorrow and next-week calendar dates', () => {
    expect(buildDateShortcutPatch('today', now, 1, zone).localDate).toBe('2026-07-14')
    expect(buildDateShortcutPatch('tomorrow', now, 1, zone).localDate).toBe('2026-07-15')
    expect(buildDateShortcutPatch('next-week', now, 1, zone).localDate).toBe('2026-07-20')
    expect(nextWeekStart(new Date('2026-07-19T02:00:00.000Z'), 0, zone)).toBe('2026-07-26')
  })

  it('uses the target local-day end across DST', () => {
    expect(buildAllDayPatch('2026-03-08', 'America/New_York')).toEqual({
      allDay: true,
      localDate: '2026-03-08',
      startAt: null,
      dueAt: '2026-03-09T03:59:59.999Z'
    })
  })

  it('clears every date field explicitly', () => {
    expect(clearTaskDatePatch()).toEqual({ allDay: false, localDate: null, startAt: null, dueAt: null })
  })

  it('derives the current repeat instance key from the task schedule and time zone', () => {
    const repeatRule = { rrule: 'FREQ=DAILY;INTERVAL=1', mode: 'scheduled' as const }
    expect(currentTaskOccurrenceKey({ repeatRule, allDay: true, localDate: '2026-03-08', timezone: 'America/New_York', startAt: null, dueAt: '2026-03-09T03:59:59.999Z' })).toBe('2026-03-08T05:00:00.000Z')
    expect(currentTaskOccurrenceKey({ repeatRule, allDay: false, localDate: null, timezone: 'Asia/Shanghai', startAt: '2026-07-18T01:30:00.000Z', dueAt: '2026-07-18T02:00:00.000Z' })).toBe('2026-07-18T01:30:00.000Z')
    expect(currentTaskOccurrenceKey({ repeatRule: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', startAt: null, dueAt: null })).toBeNull()
  })
})
