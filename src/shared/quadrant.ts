import type { Priority, TaskDTO } from './types'

export type QuadrantId = 'important-urgent' | 'important-not-urgent' | 'not-important-urgent' | 'not-important-not-urgent'

export function isUrgent(task: Pick<TaskDTO, 'dueAt' | 'localDate'>, now = new Date()): boolean {
  if (!task.dueAt && !task.localDate) return false
  const today = localDateKey(now)
  const dueKey = task.localDate ?? localDateKey(new Date(task.dueAt!))
  return dueKey <= today
}

export function getQuadrant(task: Pick<TaskDTO, 'priority' | 'dueAt' | 'localDate'>, now = new Date()): QuadrantId {
  const important = task.priority === 'high'
  const urgent = isUrgent(task, now)
  if (important && urgent) return 'important-urgent'
  if (important) return 'important-not-urgent'
  if (urgent) return 'not-important-urgent'
  return 'not-important-not-urgent'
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
