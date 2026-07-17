// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FocusSessionDTO } from '../src/shared/types'

const electronMocks = vi.hoisted(() => {
  const listeners = new Map<string, Set<() => void>>()
  const notifications: Array<{ options: Record<string, unknown>; handlers: Map<string, (...args: unknown[]) => void>; show: ReturnType<typeof vi.fn> }> = []
  return {
    listeners,
    notifications,
    emit(event: string) { for (const listener of listeners.get(event) ?? []) listener() }
  }
})

vi.mock('electron', () => ({
  powerMonitor: {
    on: (event: string, listener: () => void) => {
      const bucket = electronMocks.listeners.get(event) ?? new Set<() => void>()
      bucket.add(listener)
      electronMocks.listeners.set(event, bucket)
    },
    removeListener: (event: string, listener: () => void) => electronMocks.listeners.get(event)?.delete(listener)
  },
  Notification: class {
    private readonly record: (typeof electronMocks.notifications)[number]
    constructor(options: Record<string, unknown>) {
      this.record = { options, handlers: new Map(), show: vi.fn() }
      electronMocks.notifications.push(this.record)
    }
    on(event: string, listener: (...args: unknown[]) => void) { this.record.handlers.set(event, listener); return this }
    show() { this.record.show() }
  }
}))

import { FocusScheduler } from './focusScheduler'

afterEach(() => {
  vi.useRealTimers()
  electronMocks.listeners.clear()
  electronMocks.notifications.splice(0)
})

describe('FocusScheduler', () => {
  it('finishes an elapsed session on system resume and raises a clickable notification', () => {
    vi.useFakeTimers()
    const startedAt = new Date('2026-07-17T08:00:00.000Z')
    vi.setSystemTime(new Date(startedAt.getTime() + 30_000))
    const session: FocusSessionDTO = {
      id: 'focus-session', mode: 'pomodoro', phase: 'focus', status: 'running', linkedKind: 'task', linkedId: 'task-one', linkedTitle: '验收任务',
      startedAt: startedAt.toISOString(), pausedAt: null, pausedSeconds: 0, targetSeconds: 60, note: ''
    }
    let current: FocusSessionDTO | null = session
    const finishFocus = vi.fn((_note?: string, completion?: { endedAt: string; durationSeconds: number }) => {
      current = null
      return { id: 'focus-record', ...completion }
    })
    const database = {
      requiresRecovery: () => false,
      currentFocus: () => current,
      finishFocus,
      getSettings: () => ({ notificationsEnabled: true, notificationSoundEnabled: true, focus: { notificationSound: true, autoStartBreak: false, autoStartFocus: false, longBreakEvery: 4 } }),
      listFocusRecords: () => []
    }
    const window = { show: vi.fn(), focus: vi.fn() }
    const onChanged = vi.fn()
    const scheduler = new FocusScheduler(database as never, () => window as never, onChanged)

    scheduler.start()
    expect(electronMocks.listeners.get('resume')?.size).toBe(1)
    expect(electronMocks.listeners.get('unlock-screen')?.size).toBe(1)
    vi.setSystemTime(new Date(startedAt.getTime() + 90_000))
    electronMocks.emit('resume')

    expect(finishFocus).toHaveBeenCalledWith(undefined, { endedAt: '2026-07-17T08:01:00.000Z', durationSeconds: 60 })
    expect(onChanged).toHaveBeenCalledWith({ entity: 'focus', id: 'focus-record', action: 'updated' })
    expect(electronMocks.notifications).toHaveLength(1)
    expect(electronMocks.notifications[0].options).toMatchObject({ title: 'Doit · 本轮专注完成', silent: false })
    expect(electronMocks.notifications[0].show).toHaveBeenCalledOnce()
    electronMocks.notifications[0].handlers.get('click')?.()
    expect(window.show).toHaveBeenCalledOnce()
    expect(window.focus).toHaveBeenCalledOnce()

    scheduler.stop()
    expect(electronMocks.listeners.get('resume')?.size).toBe(0)
    expect(electronMocks.listeners.get('unlock-screen')?.size).toBe(0)
  })
})
