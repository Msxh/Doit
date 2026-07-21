import { describe, expect, it } from 'vitest'
import type { TaskDTO } from './types'
import { EMPTY_DOCUMENT } from './types'
import { buildTimelineModel, buildTimelineWindow, initialTimelineStart, placeTimelineItems } from './timeline'

function task(overrides: Partial<TaskDTO> = {}): TaskDTO {
  return {
    id: 'task-1', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '任务', description: EMPTY_DOCUMENT, descriptionText: '',
    status: 'active', priority: 'none', pinned: false, startAt: null, dueAt: null, allDay: false,
    localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
    createdAt: '2026-07-14T00:00:00.000Z', updatedAt: '2026-07-14T00:00:00.000Z',
    completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [], ...overrides
  }
}

describe('buildTimelineModel', () => {
  const now = new Date('2026-07-14T04:00:00.000Z')

  it('uses localDate as a single all-day point before timestamps', () => {
    const model = buildTimelineModel([task({ localDate: '2026-07-20', startAt: '2026-07-01T00:00:00.000Z', dueAt: '2026-08-01T00:00:00.000Z' })], now, 'Asia/Shanghai')
    expect(model.scheduled[0]).toMatchObject({ startDay: '2026-07-20', endDay: '2026-07-20', kind: 'point', allDay: true })
  })

  it('maps timestamps in the explicitly supplied time zone', () => {
    const source = task({ startAt: '2026-07-14T16:30:00.000Z', dueAt: '2026-07-15T01:00:00.000Z' })
    expect(buildTimelineModel([source], now, 'Asia/Shanghai').scheduled[0]).toMatchObject({ startDay: '2026-07-15', endDay: '2026-07-15', kind: 'span' })
    expect(buildTimelineModel([source], now, 'America/Los_Angeles').scheduled[0]).toMatchObject({ startDay: '2026-07-14', endDay: '2026-07-14', kind: 'span' })
  })

  it('places an invalid range on its due day without rewriting the task', () => {
    const source = task({ startAt: '2026-07-20T10:00:00.000Z', dueAt: '2026-07-18T10:00:00.000Z' })
    const item = buildTimelineModel([source], now, 'UTC').scheduled[0]
    expect(item).toMatchObject({ kind: 'invalid', startDay: '2026-07-18', endDay: '2026-07-18' })
    expect(item.task.startAt).toBe(source.startAt)
  })

  it('separates unscheduled tasks and expands dated bounds by three days', () => {
    const model = buildTimelineModel([task(), task({ id: 'dated', dueAt: '2026-08-05T08:00:00.000Z' })], now, 'UTC')
    expect(model.unscheduled).toHaveLength(1)
    expect(model.rangeStart).toBe('2026-07-01')
    expect(model.rangeEnd).toBe('2026-08-08')
  })

  it('chooses a task-focused initial window and falls back to yesterday', () => {
    const work = buildTimelineModel([
      task({ id: 'first', localDate: '2026-07-25' }),
      task({ id: 'last', localDate: '2026-07-30' })
    ], now, 'UTC')
    expect(initialTimelineStart(work, 8, now, 'UTC')).toBe('2026-07-23')

    const full = buildTimelineModel([
      task({ id: 'first', localDate: '2026-07-17' }),
      task({ id: 'last', localDate: '2026-07-24' })
    ], now, 'UTC')
    expect(initialTimelineStart(full, 8, now, 'UTC')).toBe('2026-07-17')
    expect(initialTimelineStart(buildTimelineModel([task()], now, 'UTC'), 8, now, 'UTC')).toBe('2026-07-13')
  })

  it('builds month segments across a visible date window', () => {
    expect(buildTimelineWindow('2026-07-29', 6).months).toEqual([
      { key: '2026-07', label: '7月', startColumn: 0, span: 3 },
      { key: '2026-08', label: '8月', startColumn: 3, span: 3 }
    ])
  })

  it('stacks overlapping tasks into lanes and clips spans at window edges', () => {
    const model = buildTimelineModel([
      task({ id: 'span', startAt: '2026-07-18T08:00:00.000Z', dueAt: '2026-07-22T08:00:00.000Z' }),
      task({ id: 'same', localDate: '2026-07-20' }),
      task({ id: 'next', localDate: '2026-07-21' })
    ], now, 'UTC')
    const placements = placeTimelineItems(model.scheduled, buildTimelineWindow('2026-07-20', 2))
    expect(placements.find((item) => item.item.task.id === 'span')).toMatchObject({ startColumn: 0, endColumn: 2, lane: 0, clippedStart: true, clippedEnd: true })
    expect(placements.find((item) => item.item.task.id === 'same')?.lane).toBe(1)
    expect(placements.find((item) => item.item.task.id === 'next')?.lane).toBe(1)
  })
})
