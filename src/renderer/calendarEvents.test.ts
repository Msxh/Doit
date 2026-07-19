import { describe, expect, it } from 'vitest'
import type { CalendarItemDTO } from '../shared/types'
import { calendarEntryColor, calendarEventDensity, calendarEventStyle, calendarEventTime, groupCalendarItems } from './calendarEvents'

const item = (patch: Partial<CalendarItemDTO>): CalendarItemDTO => ({
  kind: 'task', id: 'one', taskId: 'task-one', listId: 'work', occurrenceKey: null, title: '任务', start: '2026-09-06', end: null,
  allDay: true, priority: 'none', completed: false, listColor: '#12AB34', parentPath: [], ...patch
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

  it('derives task event colours from the active theme when requested', () => {
    expect(calendarEntryColor(item({}), 'theme' as never)).toBe('var(--primary)')
    expect(calendarEventStyle('var(--primary)')).toMatchObject({ '--calendar-event-color': 'var(--primary)' })
  })

  it('formats timed entries with the selected clock convention', () => {
    const start = new Date(2026, 8, 6, 13, 5).toISOString()
    const timed = item({ start, end: null, allDay: false })
    expect(calendarEventTime(timed, '24h')).toMatch(/13:05/)
    expect(calendarEventTime(timed, '12h')).toMatch(/01:05/)
    expect(calendarEventTime(item({}), '12h')).toBe('全天')
  })

  it('uses tags or priorities as the selected calendar colour source', () => {
    const tagged = item({ priority: 'high', listColor: '#12AB34', tagIds: ['release'] })
    expect(calendarEntryColor(tagged, 'tag', new Map([['release', '#C96D9A']]))).toBe('#C96D9A')
    expect(calendarEntryColor(tagged, 'priority', new Map())).toBe('#D9544D')
    expect(calendarEntryColor(tagged, 'list', new Map())).toBe('#12AB34')
  })
})
