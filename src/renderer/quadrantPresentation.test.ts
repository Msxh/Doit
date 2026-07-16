import { describe, expect, it } from 'vitest'
import type { TaskDTO } from '../shared/types'
import { EMPTY_DOCUMENT } from '../shared/types'
import { compareQuadrantTasks, formatQuadrantDueDate } from './quadrantPresentation'

function task(overrides: Partial<TaskDTO> = {}): TaskDTO {
  return {
    id: 'task', listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title: '任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none',
    pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null,
    position: 0, revision: 1, createdAt: '2026-07-14T00:00:00.000Z', updatedAt: '2026-07-14T00:00:00.000Z',
    completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [], ...overrides
  }
}

describe('quadrant presentation', () => {
  const now = new Date(2026, 6, 14, 12)

  it('formats current-year and cross-year all-day dates explicitly', () => {
    expect(formatQuadrantDueDate(task({ allDay: true, localDate: '2026-08-20' }), now)).toBe('8月20日')
    expect(formatQuadrantDueDate(task({ allDay: true, localDate: '2027-01-02' }), now)).toBe('2027年1月2日')
  })

  it('includes local time for timed tasks', () => {
    const dueAt = new Date(2026, 7, 20, 14, 30).toISOString()
    expect(formatQuadrantDueDate(task({ dueAt, allDay: false }), now)).toBe('8月20日 14:30')
  })

  it('sorts all-day tasks before timed tasks on the same date', () => {
    const timed = task({ id: 'timed', dueAt: new Date(2026, 7, 20, 9).toISOString(), allDay: false })
    const allDay = task({ id: 'all-day', dueAt: new Date(2026, 7, 20, 23).toISOString(), localDate: '2026-08-20', allDay: true })
    expect([timed, allDay].sort(compareQuadrantTasks).map((item) => item.id)).toEqual(['all-day', 'timed'])
  })

  it('falls back to stable position ordering for undated tasks', () => {
    expect([task({ id: 'b', position: 2 }), task({ id: 'a', position: 1 })].sort(compareQuadrantTasks).map((item) => item.id)).toEqual(['a', 'b'])
  })
})
