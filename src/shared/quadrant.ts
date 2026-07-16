import type { Priority, QuadrantId, QuadrantRuleDTO, QuadrantRulesDTO, TaskDTO } from './types'
import { addCalendarDays, dateKeyInTimeZone, localDateToEndIso } from './zonedDate'

export type { QuadrantId } from './types'
export type QuadrantDateGroup = 'overdue' | 'today' | 'tomorrow' | 'later' | 'no-date'

export const QUADRANT_ORDER: QuadrantId[] = ['important-urgent', 'important-not-urgent', 'not-important-urgent', 'not-important-not-urgent']
export const DEFAULT_QUADRANT_NAMES: Record<QuadrantId, string> = {
  'important-urgent': '重要且紧急',
  'important-not-urgent': '重要不紧急',
  'not-important-urgent': '不重要但紧急',
  'not-important-not-urgent': '不重要不紧急'
}

const EMPTY_RULE: QuadrantRuleDTO = { operator: 'and', listIds: [], tagIds: [], priorities: [], date: 'any', taskIds: [] }

export const DEFAULT_QUADRANT_RULES: QuadrantRulesDTO = {
  enabled: false,
  order: [...QUADRANT_ORDER],
  names: { ...DEFAULT_QUADRANT_NAMES },
  quadrants: {
    'important-urgent': { ...EMPTY_RULE, listIds: [], tagIds: [], priorities: [], taskIds: [] },
    'important-not-urgent': { ...EMPTY_RULE, listIds: [], tagIds: [], priorities: [], taskIds: [] },
    'not-important-urgent': { ...EMPTY_RULE, listIds: [], tagIds: [], priorities: [], taskIds: [] },
    'not-important-not-urgent': { ...EMPTY_RULE, listIds: [], tagIds: [], priorities: [], taskIds: [] }
  }
}

export function createDefaultQuadrantRules(): QuadrantRulesDTO {
  const clone = (id: QuadrantId): QuadrantRuleDTO => ({
    ...DEFAULT_QUADRANT_RULES.quadrants[id],
    listIds: [],
    tagIds: [],
    priorities: [],
    taskIds: []
  })
  return {
    enabled: DEFAULT_QUADRANT_RULES.enabled,
    order: [...QUADRANT_ORDER],
    names: { ...DEFAULT_QUADRANT_NAMES },
    quadrants: {
      'important-urgent': clone('important-urgent'),
      'important-not-urgent': clone('important-not-urgent'),
      'not-important-urgent': clone('not-important-urgent'),
      'not-important-not-urgent': clone('not-important-not-urgent')
    }
  }
}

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

export function getQuadrantWithRules(task: TaskDTO, rules: QuadrantRulesDTO, now = new Date()): QuadrantId {
  if (!rules.enabled) return getQuadrant(task, now)
  const order = resolveQuadrantOrder(rules)
  const explicit = order.find((id) => rules.quadrants[id].taskIds.includes(task.id))
  if (explicit) return explicit
  return order.find((id) => matchesQuadrantRule(task, rules.quadrants[id], now)) ?? getQuadrant(task, now)
}

export function assignTaskToQuadrant(rules: QuadrantRulesDTO, taskId: string, target: QuadrantId): QuadrantRulesDTO {
  const order = resolveQuadrantOrder(rules)
  return {
    ...rules,
    enabled: true,
    order,
    names: { ...DEFAULT_QUADRANT_NAMES, ...(rules.names ?? {}) },
    quadrants: Object.fromEntries(order.map((id) => [id, {
      ...rules.quadrants[id],
      listIds: [...rules.quadrants[id].listIds],
      tagIds: [...rules.quadrants[id].tagIds],
      priorities: [...rules.quadrants[id].priorities],
      taskIds: id === target
        ? [...new Set([...rules.quadrants[id].taskIds.filter((value) => value !== taskId), taskId])]
        : rules.quadrants[id].taskIds.filter((value) => value !== taskId)
    }])) as Record<QuadrantId, QuadrantRuleDTO>
  }
}

export function resolveQuadrantOrder(rules: Pick<QuadrantRulesDTO, 'order'>): QuadrantId[] {
  const order = rules.order ?? []
  if (order.length !== QUADRANT_ORDER.length || new Set(order).size !== QUADRANT_ORDER.length || order.some((id) => !QUADRANT_ORDER.includes(id))) return [...QUADRANT_ORDER]
  return [...order]
}

export function quadrantName(rules: Pick<QuadrantRulesDTO, 'names'>, id: QuadrantId): string {
  const value = rules.names?.[id]?.trim()
  return value ? value.slice(0, 24) : DEFAULT_QUADRANT_NAMES[id]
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

export function quadrantPatch(target: QuadrantId, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'): { priority: Priority; dueAt: string; localDate: string; allDay: true; timezone: string } {
  const important = target.startsWith('important-')
  const urgent = target === 'important-urgent' || target === 'not-important-urgent'
  const today = dateKeyInTimeZone(now, timeZone)
  const localDate = urgent ? today : addCalendarDays(today, 1)
  return {
    priority: important ? 'high' : 'none',
    dueAt: localDateToEndIso(localDate, timeZone),
    localDate,
    allDay: true,
    timezone: timeZone
  }
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function matchesQuadrantRule(task: TaskDTO, rule: QuadrantRuleDTO, now: Date): boolean {
  const conditions: boolean[] = []
  if (rule.listIds.length) conditions.push(rule.listIds.includes(task.listId))
  if (rule.tagIds.length) conditions.push(task.tags.some((tag) => rule.tagIds.includes(tag.id)))
  if (rule.priorities.length) conditions.push(rule.priorities.includes(task.priority))
  if (rule.date !== 'any') conditions.push(matchesRuleDate(task, rule.date, now))
  if (!conditions.length) return false
  return rule.operator === 'or' ? conditions.some(Boolean) : conditions.every(Boolean)
}

function matchesRuleDate(task: QuadrantDateFields, date: QuadrantRuleDTO['date'], now: Date): boolean {
  const due = resolveQuadrantDue(task)
  const today = localDateKey(now)
  if (date === 'no-date') return due === null
  if (date === 'urgent') return due !== null && due.dateKey <= today
  if (date === 'not-urgent') return due === null || due.dateKey > today
  if (!due) return false
  if (date === 'overdue') return due.dateKey < today
  if (date === 'today') return due.dateKey === today
  if (date === 'tomorrow') return due.dateKey === localDateKey(addDays(now, 1))
  if (date === 'future') return due.dateKey > today
  return true
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function isValidLocalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return !Number.isNaN(date.getTime()) && localDateKey(date) === value
}
