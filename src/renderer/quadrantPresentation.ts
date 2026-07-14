import { resolveQuadrantDue } from '../shared/quadrant'
import type { TaskDTO } from '../shared/types'

type QuadrantDateFields = Pick<TaskDTO, 'dueAt' | 'localDate' | 'allDay'>

export function formatQuadrantDueDate(task: QuadrantDateFields, now = new Date()): string {
  const due = resolveQuadrantDue(task)
  if (!due) return ''
  const [year, month, day] = due.dateKey.split('-').map(Number)
  const date = year === now.getFullYear() ? `${month}月${day}日` : `${year}年${month}月${day}日`
  if (due.allDay) return date
  const time = new Date(due.timestamp)
  return `${date} ${pad(time.getHours())}:${pad(time.getMinutes())}`
}

export function compareQuadrantTasks(left: TaskDTO, right: TaskDTO): number {
  const leftDue = resolveQuadrantDue(left)
  const rightDue = resolveQuadrantDue(right)
  if (leftDue && rightDue) {
    const dateOrder = leftDue.dateKey.localeCompare(rightDue.dateKey)
    if (dateOrder !== 0) return dateOrder
    if (leftDue.allDay !== rightDue.allDay) return leftDue.allDay ? -1 : 1
    const timeOrder = leftDue.timestamp - rightDue.timestamp
    if (timeOrder !== 0) return timeOrder
  } else if (leftDue || rightDue) {
    return leftDue ? -1 : 1
  }
  return left.position - right.position || left.id.localeCompare(right.id)
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
