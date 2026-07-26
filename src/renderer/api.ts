import type { DateDisplayMode, Result, TaskDTO } from '../shared/types'
import { dateKeyInTimeZone } from '../shared/zonedDate'

export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.message)
  return result.data
}

export function toDateTimeLocal(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function fromDateTimeLocal(value: string): string | null {
  return value ? new Date(value).toISOString() : null
}

export function formatDate(value: string | null, localDate?: string | null): string {
  if (!value && !localDate) return ''
  const date = localDate ? new Date(`${localDate}T00:00:00`) : new Date(value!)
  const today = new Date()
  const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1)
  if (date.toDateString() === today.toDateString()) return '今天'
  if (date.toDateString() === tomorrow.toDateString()) return '明天'
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short' }).format(date)
}

export function formatTaskDate(task: Pick<TaskDTO, 'dueAt' | 'startAt' | 'localDate'>, mode: DateDisplayMode, timeZone: string, now = new Date()): string {
  if (mode === 'task-time') {
    if (task.localDate && task.dueAt) {
      const endDate = dateKeyInTimeZone(new Date(task.dueAt), timeZone)
      if (endDate !== task.localDate) return `${formatMonthDay(task.localDate, timeZone)} - ${formatMonthDay(task.dueAt, timeZone)}`
    }
    if (!task.localDate && task.startAt && task.dueAt) return `${formatMonthDayTime(task.startAt, timeZone)} - ${formatMonthDayTime(task.dueAt, timeZone)}`
    return formatDate(task.dueAt ?? task.startAt, task.localDate)
  }
  const target = task.localDate ?? (task.dueAt ? dateKeyInTimeZone(new Date(task.dueAt), timeZone) : task.startAt ? dateKeyInTimeZone(new Date(task.startAt), timeZone) : null)
  if (!target) return ''
  const today = dateKeyInTimeZone(now, timeZone)
  const difference = Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  if (difference === 0) return '今天'
  return difference > 0 ? `还有 ${difference} 天` : `已过期 ${Math.abs(difference)} 天`
}

function formatMonthDay(value: string, timeZone: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value)
  const parts = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', timeZone }).formatToParts(date)
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  return month && day ? `${month}月${day}日` : value
}

function formatMonthDayTime(value: string, timeZone: string): string {
  const date = new Date(value)
  const parts = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(date)
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  const hour = parts.find((part) => part.type === 'hour')?.value
  const minute = parts.find((part) => part.type === 'minute')?.value
  return month && day && hour && minute ? `${month}月${day}日, ${hour.padStart(2, '0')}:${minute.padStart(2, '0')}` : value
}
