import { describe, expect, it } from 'vitest'
import { EMPTY_DOCUMENT, type QuadrantId, type TaskDTO } from './types'
import { assignTaskToQuadrant, createDefaultQuadrantRules, getQuadrant, getQuadrantDateGroup, getQuadrantWithRules, isUrgent, quadrantName, quadrantPatch, resolveQuadrantDue, resolveQuadrantOrder } from './quadrant'

describe('quadrant rules', () => {
  const now = new Date('2026-07-14T12:00:00+08:00')

  it('treats high priority due today as important and urgent', () => {
    expect(getQuadrant({ priority: 'high', dueAt: '2026-07-14T14:00:00+08:00', localDate: null, allDay: false }, now)).toBe('important-urgent')
  })

  it('treats a future high priority task as important but not urgent', () => {
    expect(getQuadrant({ priority: 'high', dueAt: '2026-07-18T14:00:00+08:00', localDate: null, allDay: false }, now)).toBe('important-not-urgent')
  })

  it('does not confuse not-urgent suffix with urgent', () => {
    const patch = quadrantPatch('not-important-not-urgent', now)
    expect(patch.priority).toBe('none')
    expect(isUrgent({ dueAt: patch.dueAt, localDate: patch.localDate, allDay: patch.allDay }, now)).toBe(false)
  })

  it('moves urgent targets to today', () => {
    const patch = quadrantPatch('not-important-urgent', now, 'Asia/Shanghai')
    expect(patch.localDate).toBe('2026-07-14')
    expect(patch.allDay).toBe(true)
    expect(patch.timezone).toBe('Asia/Shanghai')
    expect(patch.dueAt).toBe('2026-07-14T15:59:59.999Z')
  })

  it('keeps quadrant date, due instant and timezone aligned across DST', () => {
    const patch = quadrantPatch('important-urgent', new Date('2026-03-08T12:00:00.000Z'), 'America/New_York')
    expect(patch).toMatchObject({ localDate: '2026-03-08', timezone: 'America/New_York', dueAt: '2026-03-09T03:59:59.999Z' })
  })

  it('groups overdue, today, tomorrow, later and undated tasks', () => {
    expect(getQuadrantDateGroup({ dueAt: '2026-07-13T08:00:00+08:00', localDate: null, allDay: false }, now)).toBe('overdue')
    expect(getQuadrantDateGroup({ dueAt: null, localDate: '2026-07-14', allDay: true }, now)).toBe('today')
    expect(getQuadrantDateGroup({ dueAt: null, localDate: '2026-07-15', allDay: true }, now)).toBe('tomorrow')
    expect(getQuadrantDateGroup({ dueAt: '2026-08-20T08:00:00+08:00', localDate: null, allDay: false }, now)).toBe('later')
    expect(getQuadrantDateGroup({ dueAt: null, localDate: null, allDay: false }, now)).toBe('no-date')
  })

  it('uses the same valid date fields for quadrant and date grouping', () => {
    const staleLocalDate = { priority: 'none' as const, dueAt: '2026-07-20T08:00:00+08:00', localDate: '2026-07-10', allDay: false }
    expect(getQuadrant(staleLocalDate, now)).toBe('not-important-not-urgent')
    expect(getQuadrantDateGroup(staleLocalDate, now)).toBe('later')
    expect(resolveQuadrantDue({ dueAt: null, localDate: 'not-a-date', allDay: true })).toBeNull()
  })

  it('handles the tomorrow boundary across the end of a year', () => {
    const yearEnd = new Date('2026-12-31T12:00:00+08:00')
    expect(getQuadrantDateGroup({ dueAt: null, localDate: '2027-01-01', allDay: true }, yearEnd)).toBe('tomorrow')
  })

  it('matches enabled custom rules using AND conditions', () => {
    const rules = createDefaultQuadrantRules()
    rules.enabled = true
    rules.quadrants['important-urgent'] = { ...rules.quadrants['important-urgent'], listIds: ['work'], priorities: ['medium'], date: 'today' }
    expect(getQuadrantWithRules(task({ listId: 'work', priority: 'medium', localDate: '2026-07-14', allDay: true }), rules, now)).toBe('important-urgent')
    expect(getQuadrantWithRules(task({ listId: 'home', priority: 'medium', localDate: '2026-07-14', allDay: true }), rules, now)).toBe('not-important-urgent')
  })

  it('uses an explicit assignment before filter rules and removes prior assignments', () => {
    const rules = assignTaskToQuadrant(createDefaultQuadrantRules(), 'task', 'important-not-urgent')
    const reassigned = assignTaskToQuadrant(rules, 'task', 'not-important-not-urgent')
    expect(getQuadrantWithRules(task(), reassigned, now)).toBe('not-important-not-urgent')
    expect(reassigned.quadrants['important-not-urgent'].taskIds).not.toContain('task')
  })

  it('uses custom names and order for overlapping rule precedence', () => {
    const rules = createDefaultQuadrantRules()
    rules.enabled = true
    rules.names = { ...rules.names, 'not-important-urgent': '马上处理' }
    rules.order = ['not-important-urgent', 'important-urgent', 'important-not-urgent', 'not-important-not-urgent']
    rules.quadrants['not-important-urgent'] = { ...rules.quadrants['not-important-urgent'], listIds: ['work'] }
    rules.quadrants['important-urgent'] = { ...rules.quadrants['important-urgent'], listIds: ['work'] }
    expect(getQuadrantWithRules(task(), rules, now)).toBe('not-important-urgent')
    expect(quadrantName(rules, 'not-important-urgent')).toBe('马上处理')
    expect(resolveQuadrantOrder({ order: ['important-urgent', 'important-urgent'] as QuadrantId[] })).toEqual(['important-urgent', 'important-not-urgent', 'not-important-urgent', 'not-important-not-urgent'])
  })

  function task(overrides: Partial<TaskDTO> = {}): TaskDTO {
    return {
      id: 'task', listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title: '任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
      startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 0, revision: 1,
      createdAt: '2026-07-14T00:00:00.000Z', updatedAt: '2026-07-14T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [], ...overrides
    }
  }
})
