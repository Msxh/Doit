import { describe, expect, it } from 'vitest'
import type { RepeatRuleDTO } from './types'
import { nextUnprocessedRepeatOccurrence, remainingRepeatCount, repeatOccurrencesBetween, withRepeatCount } from './recurrence'

const scheduled: RepeatRuleDTO = { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' }

describe('recurrence calculations', () => {
  it('subtracts processed instances and rewrites COUNT without changing other rules', () => {
    expect(remainingRepeatCount(scheduled, 2)).toBe(1)
    expect(remainingRepeatCount(scheduled, 5)).toBe(0)
    expect(remainingRepeatCount({ rrule: 'FREQ=WEEKLY', mode: 'scheduled' }, 5)).toBeNull()
    expect(withRepeatCount('FREQ=DAILY;COUNT=3;BYHOUR=9', 2)).toBe('FREQ=DAILY;COUNT=2;BYHOUR=9')
  })

  it('uses the original scheduled-series anchor so COUNT does not restart after advancing', () => {
    const values = repeatOccurrencesBetween({
      rule: scheduled,
      currentAnchor: new Date('2026-07-18T01:00:00.000Z'),
      seriesAnchor: new Date('2026-07-16T01:00:00.000Z'),
      processedCount: 2,
      rangeStart: new Date('2026-07-15T00:00:00.000Z'),
      rangeEnd: new Date('2026-07-21T00:00:00.000Z')
    })
    expect(values.map((item) => item.toISOString())).toEqual([
      '2026-07-16T01:00:00.000Z',
      '2026-07-17T01:00:00.000Z',
      '2026-07-18T01:00:00.000Z'
    ])
  })

  it('steps over a processed future instance and stops when COUNT is exhausted', () => {
    const processed = new Set(['2026-07-16T01:00:00.000Z', '2026-07-17T01:00:00.000Z'])
    expect(nextUnprocessedRepeatOccurrence({
      rule: scheduled,
      cursor: new Date('2026-07-16T01:00:00.000Z'),
      seriesAnchor: new Date('2026-07-16T01:00:00.000Z'),
      processedCount: 2,
      processedKeys: processed
    })?.toISOString()).toBe('2026-07-18T01:00:00.000Z')
    expect(nextUnprocessedRepeatOccurrence({
      rule: scheduled,
      cursor: new Date('2026-07-18T01:00:00.000Z'),
      seriesAnchor: new Date('2026-07-16T01:00:00.000Z'),
      processedCount: 3,
      processedKeys: new Set([...processed, '2026-07-18T01:00:00.000Z'])
    })).toBeNull()
  })

  it('reanchors completion-based recurrence at the completion cursor', () => {
    const rule: RepeatRuleDTO = { rrule: 'FREQ=DAILY;COUNT=3', mode: 'completion' }
    expect(nextUnprocessedRepeatOccurrence({
      rule,
      cursor: new Date('2026-07-20T09:30:00.000Z'),
      seriesAnchor: new Date('2026-07-16T01:00:00.000Z'),
      processedCount: 1,
      processedKeys: new Set(['2026-07-16T01:00:00.000Z'])
    })?.toISOString()).toBe('2026-07-21T09:30:00.000Z')
  })
})
