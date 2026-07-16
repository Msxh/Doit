// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { reminderNotificationCopy } from './reminders'

describe('reminder notification copy', () => {
  const task = { title: '提交季度报告', kind: 'task' as const }

  it('supports full, title-only, and private notification modes', () => {
    expect(reminderNotificationCopy(task, 'full')).toEqual({ title: '提交季度报告', body: '任务时间到了' })
    expect(reminderNotificationCopy(task, 'title-only')).toEqual({ title: '提交季度报告', body: '' })
    expect(reminderNotificationCopy(task, 'private')).toEqual({ title: 'Doit 提醒', body: '有一项任务到期' })
    expect(reminderNotificationCopy({ title: '核对数据', kind: 'check-item' }, 'full').body).toBe('检查事项时间到了')
  })
})
