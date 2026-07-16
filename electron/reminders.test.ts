// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { nextReminderRefreshAt, reminderNotificationCopy } from './reminders'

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
})
