import { describe, expect, it } from 'vitest'
import { getQuadrant, getQuadrantDateGroup, isUrgent, quadrantPatch, resolveQuadrantDue } from './quadrant'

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
    const patch = quadrantPatch('not-important-urgent', now)
    expect(patch.localDate).toBe('2026-07-14')
    expect(patch.allDay).toBe(true)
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
})
