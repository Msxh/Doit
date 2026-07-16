import type { GroupMode, ListDTO, SectionDTO, TagDTO, TaskDTO } from '../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../shared/priority'

export interface TaskGroup {
  id: string
  title: string
  tasks: TaskDTO[]
  value: string | null
}

export function groupTasks(tasks: TaskDTO[], mode: GroupMode, sections: SectionDTO[], lists: ListDTO[], tags: TagDTO[] = []): TaskGroup[] {
  if (mode === 'none') return ordered([{ id: 'all', title: '', tasks, value: null }])
  if (mode === 'custom') return ordered(withUngrouped(sections.map((section) => ({ id: `section:${section.id}`, title: section.name, value: section.id, tasks: tasks.filter((task) => task.sectionId === section.id) })), tasks.filter((task) => !task.sectionId)))
  if (mode === 'list') return ordered(withUngrouped(lists.map((list) => ({ id: `list:${list.id}`, title: list.name, value: list.id, tasks: tasks.filter((task) => task.listId === list.id) })), tasks.filter((task) => !lists.some((list) => list.id === task.listId))))
  if (mode === 'priority') return ordered(PRIORITY_ORDER.map((priority) => ({ id: `priority:${priority}`, title: PRIORITY_META[priority].label, value: priority, tasks: tasks.filter((task) => task.priority === priority) })))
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
  const today = new Date().toLocaleDateString('sv-SE')
  const tomorrow = addDays(today, 1)
  const next7 = addDays(today, 7)
  const buckets = [
    { id: 'time:overdue', title: '已逾期', value: 'overdue', accepts: (date: string | null) => Boolean(date && date < today) },
    { id: 'time:today', title: '今天', value: 'today', accepts: (date: string | null) => date === today },
    { id: 'time:tomorrow', title: '明天', value: 'tomorrow', accepts: (date: string | null) => date === tomorrow },
    { id: 'time:next7', title: '未来 7 天', value: 'next7', accepts: (date: string | null) => Boolean(date && date > tomorrow && date <= next7) },
    { id: 'time:future', title: '以后', value: 'future', accepts: (date: string | null) => Boolean(date && date > next7) },
    { id: 'time:none', title: '无日期', value: null, accepts: (date: string | null) => !date }
  ]
  return ordered(buckets.map((bucket) => ({ id: bucket.id, title: bucket.title, value: bucket.value, tasks: tasks.filter((task) => bucket.accepts(taskDate(task))) })))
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

function taskDate(task: TaskDTO): string | null {
  return task.localDate ?? task.dueAt?.slice(0, 10) ?? task.startAt?.slice(0, 10) ?? null
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00`)
  value.setDate(value.getDate() + days)
  return value.toLocaleDateString('sv-SE')
}
