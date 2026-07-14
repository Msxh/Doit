import { describe, expect, it } from 'vitest'
import type { CalendarItemDTO } from '../shared/types'
import { calendarEventDensity, calendarEventStyle, groupCalendarItems } from './calendarEvents'

const item = (patch: Partial<CalendarItemDTO>): CalendarItemDTO => ({
  id: 'one', taskId: 'task-one', occurrenceKey: null, title: '任务', start: '2026-09-06', end: null,
  allDay: true, priority: 'none', completed: false, listColor: '#12AB34', ...patch
})

describe('calendar events', () => {
  it('groups by local date and sorts all-day before timed items', () => {
    const groups = groupCalendarItems([
      item({ id: 'timed', start: '2026-09-06T09:00:00+08:00', allDay: false }),
      item({ id: 'next', start: '2026-09-07' }),
      item({ id: 'all-day' })
    ])
    expect(groups.map((group) => group.dateKey)).toEqual(['2026-09-06', '2026-09-07'])
    expect(groups[0].items.map((entry) => entry.id)).toEqual(['all-day', 'timed'])
  })

  it('counts density and validates list colors', () => {
    expect(calendarEventDensity([item({}), item({ id: 'two' })]).get('2026-09-06')).toBe(2)
    expect(calendarEventStyle('#12AB34')).toMatchObject({ '--calendar-event-color': '#12AB34' })
    expect(calendarEventStyle('invalid')).toMatchObject({ '--calendar-event-color': '#3974F6' })
  })
})
