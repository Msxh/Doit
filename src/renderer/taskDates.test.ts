import { describe, expect, it } from 'vitest'
import { buildAllDayPatch, buildDateShortcutPatch, clearTaskDatePatch, nextWeekStart } from './taskDates'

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
})
