// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

const electronMocks = vi.hoisted(() => {
  const listeners = new Map<string, Set<() => void>>()
  const notifications: Array<{ options: Record<string, unknown>; handlers: Map<string, (...args: unknown[]) => void>; show: ReturnType<typeof vi.fn> }> = []
  return { listeners, notifications, emit(event: string) { for (const listener of listeners.get(event) ?? []) listener() } }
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

import { ReminderScheduler, nextReminderRefreshAt, reminderNotificationCopy } from './reminders'

afterEach(() => {
  vi.useRealTimers()
  electronMocks.listeners.clear()
  electronMocks.notifications.splice(0)
})

describe('reminder notification copy', () => {
  const task = { title: '提交季度报告', kind: 'task' as const }

  it('supports full, title-only, and private notification modes', () => {
    expect(reminderNotificationCopy(task, 'full')).toEqual({ title: '提交季度报告', body: '任务时间到了' })
    expect(reminderNotificationCopy(task, 'title-only')).toEqual({ title: '提交季度报告', body: '' })
    expect(reminderNotificationCopy(task, 'private')).toEqual({ title: 'Doit 提醒', body: '有一项任务到期' })
    expect(reminderNotificationCopy({ title: '核对数据', kind: 'check-item' }, 'full').body).toBe('检查事项时间到了')
  })

  it('wakes at the next local day when no near-term reminder exists', () => {
    const now = new Date(2026, 6, 16, 12, 30, 0).getTime()
    const nextDay = new Date(now)
    nextDay.setHours(24, 0, 0, 100)
    expect(nextReminderRefreshAt(now, [])).toBe(nextDay.getTime())
    expect(nextReminderRefreshAt(now, [now + 60_000, now + 30_000])).toBe(now + 30_000)
    expect(nextReminderRefreshAt(now, [Number.NaN, now - 1])).toBe(nextDay.getTime())
  })

  it('aggregates reminders missed during sleep when Windows resumes', () => {
    vi.useFakeTimers()
    const startedAt = new Date('2026-07-17T08:00:00.000Z')
    vi.setSystemTime(startedAt)
    const candidates = ['one', 'two'].map((id, index) => ({
      kind: 'task' as const, reminderId: `reminder-${id}`, taskId: `task-${id}`, checkItemId: null, title: `任务 ${index + 1}`,
      dueAt: null, offsetMinutes: null, triggerAt: new Date(startedAt.getTime() + 60_000 + index * 100).toISOString(), snoozedUntil: null, firedAt: null
    }))
    const markReminderFired = vi.fn()
    const database = {
      getSettings: () => ({ notificationsEnabled: true, notificationSoundEnabled: true, notificationDetails: 'full', persistentReminders: true }),
      reminderCandidates: () => candidates,
      habitReminderCandidates: () => [],
      markReminderFired
    }
    const window = { show: vi.fn(), focus: vi.fn(), webContents: { send: vi.fn() } }
    const scheduler = new ReminderScheduler(database as never, () => window as never, vi.fn())

    scheduler.start()
    vi.setSystemTime(new Date(startedAt.getTime() + 120_000))
    electronMocks.emit('resume')

    expect(electronMocks.notifications).toHaveLength(1)
    expect(electronMocks.notifications[0].options).toMatchObject({ title: 'Doit · 遗漏提醒', body: '休眠期间有 2 项任务到期，点击查看。', silent: false, timeoutType: 'never' })
    expect(electronMocks.notifications[0].show).toHaveBeenCalledOnce()
    expect(markReminderFired).toHaveBeenCalledTimes(2)
    electronMocks.notifications[0].handlers.get('click')?.()
    expect(window.show).toHaveBeenCalledOnce()
    expect(window.focus).toHaveBeenCalledOnce()

    scheduler.stop()
    expect(electronMocks.listeners.get('resume')?.size).toBe(0)
    expect(electronMocks.listeners.get('unlock-screen')?.size).toBe(0)
  })
})
