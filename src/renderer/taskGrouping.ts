import type { GroupMode, ListDTO, SectionDTO, TagDTO, TaskDTO } from '../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../shared/priority'
import { addCalendarDays, dateKeyInTimeZone } from '../shared/zonedDate'

export interface TaskGroup {
  id: string
  title: string
  tasks: TaskDTO[]
  value: string | null
}

export function groupTasks(tasks: TaskDTO[], mode: GroupMode, sections: SectionDTO[], lists: ListDTO[], tags: TagDTO[] = [], timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', now = new Date()): TaskGroup[] {
  if (mode === 'none') return ordered([{ id: 'all', title: '', tasks, value: null }])
  if (mode === 'custom') return ordered(withUngrouped(sections.map((section) => ({ id: `section:${section.id}`, title: section.name, value: section.id, tasks: tasks.filter((task) => task.sectionId === section.id) })), tasks.filter((task) => !task.sectionId)))
  if (mode === 'list') return ordered(withUngrouped(lists.map((list) => ({ id: `list:${list.id}`, title: list.name, value: list.id, tasks: tasks.filter((task) => task.listId === list.id) })), tasks.filter((task) => !lists.some((list) => list.id === task.listId))))
  if (mode === 'priority') return ordered(PRIORITY_ORDER.map((priority) => ({ id: `priority:${priority}`, title: PRIORITY_META[priority].label, value: priority, tasks: tasks.filter((task) => task.priority === priority) })))
  if (mode === 'created') {
    const keys = [...new Set(tasks.map((task) => dateKeyInTimeZone(new Date(task.createdAt), timeZone)))].sort((left, right) => right.localeCompare(left))
    return keys.map((key) => ({ id: `created:${key}`, title: createdDateGroupTitle(key, timeZone, now), value: key, tasks: tasks.filter((task) => dateKeyInTimeZone(new Date(task.createdAt), timeZone) === key) }))
  }
  if (mode === 'tag') {
    const tagIds = new Set(tasks.flatMap((task) => task.tags.slice(0, 1).map((tag) => tag.id)))
    const orderedIds = [
      ...tags.filter((tag) => tagIds.has(tag.id)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.position - b.position).map((tag) => tag.id),
      ...[...tagIds].filter((id) => !tags.some((tag) => tag.id === id))
    ]
    const groups = orderedIds.map((id) => {
      const tag = tasks.flatMap((task) => task.tags).find((item) => item.id === id)!
      return { id: `tag:${id}`, title: tag.name, value: id, tasks: tasks.filter((task) => task.tags[0]?.id === id) }
    })
    return ordered(withUngrouped(groups, tasks.filter((task) => !task.tags.length)))
  }
  const today = dateKeyInTimeZone(now, timeZone)
  const tomorrow = addCalendarDays(today, 1)
  const next7 = addCalendarDays(today, 7)
  const buckets = [
    { id: 'time:overdue', title: '已过期', value: 'overdue', accepts: (date: string | null) => Boolean(date && date < today) },
    { id: 'time:today', title: '今天', value: 'today', accepts: (date: string | null) => date === today },
    { id: 'time:tomorrow', title: '明天', value: 'tomorrow', accepts: (date: string | null) => date === tomorrow },
    { id: 'time:next7', title: '未来 7 天', value: 'next7', accepts: (date: string | null) => Boolean(date && date > tomorrow && date <= next7) },
    { id: 'time:future', title: '以后', value: 'future', accepts: (date: string | null) => Boolean(date && date > next7) },
    { id: 'time:none', title: '无日期', value: null, accepts: (date: string | null) => !date }
  ]
  return ordered(buckets.map((bucket) => ({ id: bucket.id, title: bucket.title, value: bucket.value, tasks: tasks.filter((task) => bucket.accepts(taskDate(task, timeZone))) })))
}

/**
 * TickTick smart views place a date span only once: a span that is still
 * active today belongs in 今天, even when its first day is in the past.
 * Finished spans remain in 已过期. Future spans use their start day.
 */
export function groupSmartTimeTasks(tasks: TaskDTO[], timeZone: string, now = new Date()): TaskGroup[] {
  const buckets: Array<Pick<TaskGroup, 'id' | 'title' | 'value'>> = [
    { id: 'time:overdue', title: '已过期', value: 'overdue' },
    { id: 'time:today', title: '今天', value: 'today' },
    { id: 'time:tomorrow', title: '明天', value: 'tomorrow' },
    { id: 'time:next7', title: '未来 7 天', value: 'next7' },
    { id: 'time:future', title: '以后', value: 'future' },
    { id: 'time:none', title: '无日期', value: null }
  ]
  return ordered(buckets.map((bucket) => ({
    ...bucket,
    tasks: tasks.filter((task) => smartTaskTimeGroup(task, timeZone, now) === bucket.value)
  })))
}

export function smartTaskTimeGroup(task: TaskDTO, timeZone: string, now = new Date()): string | null {
  const displayDate = smartTaskDisplayDate(task, timeZone, now)
  if (!displayDate) return null
  const today = dateKeyInTimeZone(now, timeZone)
  const tomorrow = addCalendarDays(today, 1)
  const next7 = addCalendarDays(today, 7)
  if (displayDate === 'overdue') return 'overdue'
  if (displayDate === today) return 'today'
  if (displayDate === tomorrow) return 'tomorrow'
  if (displayDate <= next7) return 'next7'
  return 'future'
}

export function smartTaskDisplayDate(task: TaskDTO, timeZone: string, now = new Date()): string | null {
  const range = taskDateRange(task, timeZone)
  if (!range) return null
  const today = dateKeyInTimeZone(now, timeZone)
  if (range.end < today) return 'overdue'
  return range.start <= today ? today : range.start
}

export function createdDateGroupTitle(localDate: string, timeZone: string, now = new Date()): string {
  const today = dateKeyInTimeZone(now, timeZone)
  if (localDate === today) return '今天'
  if (localDate === addCalendarDays(today, -1)) return '昨天'
  const date = new Date(`${localDate}T12:00:00Z`)
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(date)
}

export function flattenTaskTree(tasks: TaskDTO[]): Array<{ task: TaskDTO; depth: number; hasChildren: boolean }> {
  const visible = new Set(tasks.map((task) => task.id))
  const children = new Map<string | null, TaskDTO[]>()
  for (const task of tasks) {
    const parent = task.parentTaskId && visible.has(task.parentTaskId) ? task.parentTaskId : null
    children.set(parent, [...(children.get(parent) ?? []), task])
  }
  const result: Array<{ task: TaskDTO; depth: number; hasChildren: boolean }> = []
  const visit = (task: TaskDTO, depth: number) => {
    const descendants = children.get(task.id) ?? []
    result.push({ task, depth, hasChildren: descendants.length > 0 })
    descendants.forEach((child) => visit(child, depth + 1))
  }
  ;(children.get(null) ?? []).forEach((task) => visit(task, 0))
  return result
}

function withUngrouped(groups: TaskGroup[], ungrouped: TaskDTO[]): TaskGroup[] {
  return [...groups, { id: 'ungrouped', title: '未分组', value: null, tasks: ungrouped }]
}

function ordered(groups: TaskGroup[]): TaskGroup[] {
  return groups
}

function taskDate(task: TaskDTO, timeZone: string): string | null {
  return task.localDate ?? (task.dueAt ? dateKeyInTimeZone(new Date(task.dueAt), timeZone) : task.startAt ? dateKeyInTimeZone(new Date(task.startAt), timeZone) : null)
}

function taskDateRange(task: TaskDTO, timeZone: string): { start: string; end: string } | null {
  const start = task.localDate ?? (task.startAt ? dateKeyInTimeZone(new Date(task.startAt), timeZone) : task.dueAt ? dateKeyInTimeZone(new Date(task.dueAt), timeZone) : null)
  const end = task.dueAt ? dateKeyInTimeZone(new Date(task.dueAt), timeZone) : task.localDate ?? (task.startAt ? dateKeyInTimeZone(new Date(task.startAt), timeZone) : null)
  if (!start || !end) return null
  return start <= end ? { start, end } : { start: end, end: start }
}
