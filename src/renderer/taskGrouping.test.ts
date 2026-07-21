import { describe, expect, it } from 'vitest'
import type { TaskDTO } from '../shared/types'
import { EMPTY_DOCUMENT } from '../shared/types'
import { groupTasks } from './taskGrouping'

const task: TaskDTO = {
  id: 'task', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '跨时区任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
  startAt: null, dueAt: '2026-07-17T15:59:59.999Z', allDay: true, localDate: '2026-07-17', timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
}

describe('task time grouping', () => {
  it('uses the configured application timezone at a local-day boundary', () => {
    const now = new Date('2026-07-16T16:30:00.000Z')
    const shanghai = groupTasks([task], 'time', [], [], [], 'Asia/Shanghai', now)
    const losAngeles = groupTasks([task], 'time', [], [], [], 'America/Los_Angeles', now)

    expect(shanghai.find((group) => group.title === '今天')?.tasks).toEqual([task])
    expect(losAngeles.find((group) => group.title === '明天')?.tasks).toEqual([task])
  })

  it('groups creation dates from newest to oldest in the configured timezone', () => {
    const newer = { ...task, id: 'newer', createdAt: '2026-07-17T01:00:00.000Z' }
    const older = { ...task, id: 'older', createdAt: '2026-07-15T23:00:00.000Z' }
    const groups = groupTasks([older, newer], 'created', [], [], [], 'Asia/Shanghai', new Date('2026-07-17T08:00:00.000Z'))

    expect(groups.map((group) => group.value)).toEqual(['2026-07-17', '2026-07-16'])
    expect(groups[0].title).toBe('今天')
  })
})
