import type { FocusSessionDTO } from './types'

export function focusElapsedMilliseconds(session: FocusSessionDTO, now = Date.now()): number {
  const startedAt = Date.parse(session.startedAt)
  if (!Number.isFinite(startedAt)) return 0
  const pausedAt = session.status === 'paused' && session.pausedAt ? Date.parse(session.pausedAt) : NaN
  const effectiveNow = Number.isFinite(pausedAt) ? pausedAt : now
  return Math.max(0, effectiveNow - startedAt - session.pausedSeconds * 1000)
}

export function focusElapsedSeconds(session: FocusSessionDTO, now = Date.now()): number {
  return Math.floor(focusElapsedMilliseconds(session, now) / 1000)
}

export function focusRemainingMilliseconds(session: FocusSessionDTO, now = Date.now()): number | null {
  return session.targetSeconds === null ? null : Math.max(0, session.targetSeconds * 1000 - focusElapsedMilliseconds(session, now))
}

export function focusTargetEndAt(session: FocusSessionDTO): string | null {
  if (session.targetSeconds === null) return null
  const startedAt = Date.parse(session.startedAt)
  if (!Number.isFinite(startedAt)) return null
  return new Date(startedAt + (session.pausedSeconds + session.targetSeconds) * 1000).toISOString()
}
