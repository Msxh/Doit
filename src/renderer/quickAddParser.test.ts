import { describe, expect, it } from 'vitest'
import type { ListDTO, SettingsDTO, TagDTO } from '../shared/types'
import { parseQuickAdd } from './quickAddParser'

const schedule = { startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, reminders: [] }
const list = { id: 'work', name: '工作', contentType: 'task' } as ListDTO
const tag = { id: 'urgent', name: '紧急' } as TagDTO

describe('parseQuickAdd', () => {
  it('recognizes list, tag, priority, date and time without leaking tokens into the title', () => {
    const result = parseQuickAdd('提交周报 ~工作 #紧急 !高 明天 09:30', schedule, { lists: [list], tags: [tag], now: new Date('2026-07-16T08:00:00+08:00') })
    expect(result).toMatchObject({ title: '提交周报', listId: 'work', tags: ['urgent'], priority: 'high', allDay: false, localDate: null })
    expect(result.dueAt).toBe('2026-07-17T01:30:00.000Z')
  })

  it('keeps unknown tokens and honors the parsing switch', () => {
    const settings = { smartDateParsing: false } as SettingsDTO
    expect(parseQuickAdd('保留 #新标签 明天', schedule, { lists: [], tags: [], settings }).title).toBe('保留 #新标签 明天')
    expect(parseQuickAdd('保留 #新标签', schedule, { lists: [], tags: [] }).title).toBe('保留 #新标签')
  })
})
