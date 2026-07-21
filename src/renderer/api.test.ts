import { describe, expect, it } from 'vitest'
import { formatTaskDate } from './api'

describe('formatTaskDate', () => {
  it('uses calendar-day differences in the application timezone', () => {
    const task = { dueAt: '2026-07-23T03:00:00.000Z', startAt: null, localDate: null }
    const now = new Date('2026-07-21T16:30:00.000Z')
    expect(formatTaskDate(task, 'countdown', 'Asia/Shanghai', now)).toBe('还有 1 天')
    expect(formatTaskDate({ ...task, dueAt: null }, 'countdown', 'Asia/Shanghai', now)).toBe('')
  })

  it('marks past local dates as overdue', () => {
    expect(formatTaskDate({ dueAt: null, startAt: null, localDate: '2026-07-19' }, 'countdown', 'Asia/Shanghai', new Date('2026-07-21T04:00:00.000Z'))).toBe('已过期 2 天')
  })
})
