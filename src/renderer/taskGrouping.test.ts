import { describe, expect, it } from 'vitest'
import type { TaskDTO } from '../shared/types'
import { EMPTY_DOCUMENT } from '../shared/types'
import { groupSmartTimeTasks, groupTasks } from './taskGrouping'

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

  it('keeps an active date span in today rather than treating its start as overdue', () => {
    const now = new Date('2026-07-26T04:00:00.000Z')
    const spanning = {
      ...task,
      id: 'spanning',
      localDate: '2026-07-15',
      dueAt: '2026-08-18T15:59:59.999Z'
    }
    const overdue = { ...task, id: 'overdue', localDate: '2026-07-24', dueAt: '2026-07-24T15:59:59.999Z' }

    const groups = groupSmartTimeTasks([spanning, overdue], 'Asia/Shanghai', now)

    expect(groups.find((group) => group.value === 'today')?.tasks).toEqual([spanning])
    expect(groups.find((group) => group.value === 'overdue')?.tasks).toEqual([overdue])
  })

  it('keeps the seventh upcoming calendar day in the recent-seven bucket', () => {
    const now = new Date('2026-07-26T04:00:00.000Z')
    const finalDay = { ...task, id: 'final-day', localDate: '2026-08-02', dueAt: '2026-08-02T15:59:59.999Z' }
    const outsideRange = { ...task, id: 'outside-range', localDate: '2026-08-03', dueAt: '2026-08-03T15:59:59.999Z' }

    const groups = groupSmartTimeTasks([finalDay, outsideRange], 'Asia/Shanghai', now)

    expect(groups.find((group) => group.value === 'next7')?.tasks).toEqual([finalDay])
    expect(groups.find((group) => group.value === 'future')?.tasks).toEqual([outsideRange])
  })
})
