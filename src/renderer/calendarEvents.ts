import type { CSSProperties } from 'react'
import type { CalendarColorMode, CalendarEntryDTO, CalendarHabitColorMode, TimeFormat } from '../shared/types'
import { localDateKey } from './calendarDates'
import { formatTime } from './timeFormat'

export interface CalendarEventGroup {
  dateKey: string
  date: Date
  items: CalendarEntryDTO[]
}

function eventDateKey(item: CalendarEntryDTO): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(item.start)) return item.start
  return localDateKey(new Date(item.start))
}

export function groupCalendarItems(items: CalendarEntryDTO[]): CalendarEventGroup[] {
  const groups = new Map<string, CalendarEntryDTO[]>()
  for (const item of items) {
    const key = eventDateKey(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([dateKey, groupItems]) => ({
      dateKey,
      date: new Date(`${dateKey}T12:00:00`),
      items: [...groupItems].sort((left, right) => {
        if (left.allDay !== right.allDay) return left.allDay ? -1 : 1
        const time = new Date(left.start).getTime() - new Date(right.start).getTime()
        return time || left.title.localeCompare(right.title, 'zh-CN')
      })
    }))
}

export function calendarEventDensity(items: CalendarEntryDTO[]): Map<string, number> {
  const density = new Map<string, number>()
  for (const item of items) {
    const key = eventDateKey(item)
    density.set(key, (density.get(key) ?? 0) + 1)
  }
  return density
}

export function calendarEventStyle(listColor: string): CSSProperties {
  const color = /^#[0-9A-Fa-f]{6}$/.test(listColor) || listColor === 'var(--primary)' ? listColor : '#3974F6'
  return {
    '--calendar-event-color': color,
    '--calendar-event-bg': `color-mix(in srgb, ${color} 20%, var(--surface))`
  } as CSSProperties
}

const PRIORITY_COLORS = {
  high: '#D9544D',
  medium: '#E89B32',
  low: '#4F86E8',
  none: '#8B92A5'
} as const

export function calendarEntryColor(item: CalendarEntryDTO, mode: CalendarColorMode = 'theme', tagColors: ReadonlyMap<string, string> = new Map(), habitColorMode: CalendarHabitColorMode = 'theme', habitFixedColor = '#E58910'): string {
  if (item.kind !== 'task') {
    if (item.kind === 'habit' && habitColorMode === 'fixed') return habitFixedColor
    if (item.kind === 'habit' && habitColorMode === 'theme') return '#E58910'
    return item.color
  }
  if (mode === 'theme') return 'var(--primary)'
  if (mode === 'tag') return item.tagIds?.map((id) => tagColors.get(id)).find((color): color is string => Boolean(color)) ?? item.listColor
  if (mode === 'priority') return PRIORITY_COLORS[item.priority]
  return item.listColor
}

export function calendarEventTime(item: CalendarEntryDTO, timeFormat: TimeFormat = 'system'): string {
  if (item.allDay) return '全天'
  return item.end ? `${formatTime(item.start, timeFormat)}–${formatTime(item.end, timeFormat)}` : formatTime(item.start, timeFormat)
}
