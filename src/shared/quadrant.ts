import type { Priority, TaskDTO } from './types'

export type QuadrantId = 'important-urgent' | 'important-not-urgent' | 'not-important-urgent' | 'not-important-not-urgent'
export type QuadrantDateGroup = 'overdue' | 'today' | 'tomorrow' | 'later' | 'no-date'

export interface ResolvedQuadrantDue {
  dateKey: string
  timestamp: number
  allDay: boolean
}

type QuadrantDateFields = Pick<TaskDTO, 'dueAt' | 'localDate' | 'allDay'>

export function resolveQuadrantDue(task: QuadrantDateFields): ResolvedQuadrantDue | null {
  if (task.allDay && task.localDate && isValidLocalDate(task.localDate)) {
    const date = new Date(`${task.localDate}T00:00:00`)
    return { dateKey: task.localDate, timestamp: date.getTime(), allDay: true }
  }
  if (!task.dueAt) return null
  const date = new Date(task.dueAt)
  if (Number.isNaN(date.getTime())) return null
  return { dateKey: localDateKey(date), timestamp: date.getTime(), allDay: task.allDay }
}

export function isUrgent(task: QuadrantDateFields, now = new Date()): boolean {
  const due = resolveQuadrantDue(task)
  return due ? due.dateKey <= localDateKey(now) : false
}

export function getQuadrant(task: Pick<TaskDTO, 'priority' | 'dueAt' | 'localDate' | 'allDay'>, now = new Date()): QuadrantId {
  const important = task.priority === 'high'
  const urgent = isUrgent(task, now)
  if (important && urgent) return 'important-urgent'
  if (important) return 'important-not-urgent'
  if (urgent) return 'not-important-urgent'
  return 'not-important-not-urgent'
}

export function getQuadrantDateGroup(task: QuadrantDateFields, now = new Date()): QuadrantDateGroup {
  const due = resolveQuadrantDue(task)
  if (!due) return 'no-date'
  const today = localDateKey(now)
  const tomorrow = localDateKey(addDays(now, 1))
  if (due.dateKey < today) return 'overdue'
  if (due.dateKey === today) return 'today'
  if (due.dateKey === tomorrow) return 'tomorrow'
  return 'later'
}

export function quadrantPatch(target: QuadrantId, now = new Date()): { priority: Priority; dueAt: string | null; localDate: string | null; allDay: boolean } {
  const important = target.startsWith('important-')
  const urgent = target === 'important-urgent' || target === 'not-important-urgent'
  const date = urgent ? now : addDays(now, 1)
  const key = localDateKey(date)
  return {
    priority: important ? 'high' : 'none',
    dueAt: endOfLocalDay(date).toISOString(),
    localDate: key,
    allDay: true
  }
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function endOfLocalDay(date: Date): Date {
  const result = new Date(date)
  result.setHours(23, 59, 59, 999)
  return result
}

function isValidLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return !Number.isNaN(date.getTime()) && localDateKey(date) === value
}
