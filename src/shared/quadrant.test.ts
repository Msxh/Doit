import { describe, expect, it } from 'vitest'
import { getQuadrant, isUrgent, quadrantPatch } from './quadrant'

describe('quadrant rules', () => {
  const now = new Date('2026-07-14T12:00:00+08:00')

  it('treats high priority due today as important and urgent', () => {
    expect(getQuadrant({ priority: 'high', dueAt: '2026-07-14T14:00:00+08:00', localDate: null }, now)).toBe('important-urgent')
  })

  it('treats a future high priority task as important but not urgent', () => {
    expect(getQuadrant({ priority: 'high', dueAt: '2026-07-18T14:00:00+08:00', localDate: null }, now)).toBe('important-not-urgent')
  })

  it('does not confuse not-urgent suffix with urgent', () => {
    const patch = quadrantPatch('not-important-not-urgent', now)
    expect(patch.priority).toBe('none')
    expect(isUrgent({ dueAt: patch.dueAt, localDate: patch.localDate }, now)).toBe(false)
  })

  it('moves urgent targets to today', () => {
    const patch = quadrantPatch('not-important-urgent', now)
    expect(patch.localDate).toBe('2026-07-14')
    expect(patch.allDay).toBe(true)
  })
})

