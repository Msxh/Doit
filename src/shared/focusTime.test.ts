import { describe, expect, it } from 'vitest'
import type { FocusSessionDTO } from './types'
import { focusElapsedMilliseconds, focusElapsedSeconds, focusRemainingMilliseconds, focusTargetEndAt } from './focusTime'

function session(overrides: Partial<FocusSessionDTO> = {}): FocusSessionDTO {
  return {
    id: 'focus', mode: 'pomodoro', phase: 'focus', status: 'running', linkedKind: null, linkedId: null, linkedTitle: null,
    startedAt: '2026-07-16T00:00:00.000Z', pausedAt: null, pausedSeconds: 120, targetSeconds: 1500, note: '', ...overrides
  }
}

describe('focus timestamp recovery', () => {
  it('subtracts persisted pauses and derives the exact target end', () => {
    const value = session()
    expect(focusElapsedSeconds(value, Date.parse('2026-07-16T00:12:00.000Z'))).toBe(600)
    expect(focusRemainingMilliseconds(value, Date.parse('2026-07-16T00:12:00.000Z'))).toBe(900_000)
    expect(focusTargetEndAt(value)).toBe('2026-07-16T00:27:00.000Z')
  })

  it('does not advance while paused or after a renderer reload', () => {
    const value = session({ status: 'paused', pausedAt: '2026-07-16T00:10:00.000Z', pausedSeconds: 60 })
    expect(focusElapsedMilliseconds(value, Date.parse('2026-07-16T05:00:00.000Z'))).toBe(540_000)
  })

  it('keeps stopwatch sessions unbounded', () => {
    expect(focusRemainingMilliseconds(session({ mode: 'stopwatch', targetSeconds: null }), Date.parse('2026-07-16T00:30:00.000Z'))).toBeNull()
    expect(focusTargetEndAt(session({ mode: 'stopwatch', targetSeconds: null }))).toBeNull()
  })
})
