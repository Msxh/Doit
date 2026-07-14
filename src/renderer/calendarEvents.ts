import type { CSSProperties } from 'react'
import type { CalendarItemDTO } from '../shared/types'
import { localDateKey } from './calendarDates'

export interface CalendarEventGroup {
  dateKey: string
  date: Date
  items: CalendarItemDTO[]
}

function eventDateKey(item: CalendarItemDTO): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(item.start)) return item.start
  return localDateKey(new Date(item.start))
}

export function groupCalendarItems(items: CalendarItemDTO[]): CalendarEventGroup[] {
  const groups = new Map<string, CalendarItemDTO[]>()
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

export function calendarEventDensity(items: CalendarItemDTO[]): Map<string, number> {
  const density = new Map<string, number>()
  for (const item of items) {
    const key = eventDateKey(item)
    density.set(key, (density.get(key) ?? 0) + 1)
  }
  return density
}

export function calendarEventStyle(listColor: string): CSSProperties {
  const color = /^#[0-9A-Fa-f]{6}$/.test(listColor) ? listColor : '#3974F6'
  return {
    '--calendar-event-color': color,
    '--calendar-event-bg': `color-mix(in srgb, ${color} 20%, var(--surface))`
  } as CSSProperties
}

export function calendarEventTime(item: CalendarItemDTO): string {
  if (item.allDay) return '全天'
  const format = (value: string) => new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
  return item.end ? `${format(item.start)}–${format(item.end)}` : format(item.start)
}
