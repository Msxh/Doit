import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import TimelineView from './TimelineView'

function task(id: string, title: string, overrides: Partial<TaskDTO> = {}): TaskDTO {
  return {
    id, listId: 'work', title, description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none',
    pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai',
    repeatRule: null, position: 1, revision: 1, createdAt: '2026-07-14T00:00:00.000Z',
    updatedAt: '2026-07-14T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], subtasks: [], reminders: [], ...overrides
  }
}

describe('TimelineView', () => {
  it('renders invalid, repeated, and unscheduled entries and opens details', () => {
    const onSelect = vi.fn()
    render(<TimelineView title="发布计划" loading={false} onSelect={onSelect} onCreateTask={vi.fn()} tasks={[
      task('invalid', '异常范围', { startAt: '2026-07-20T10:00:00.000Z', dueAt: '2026-07-18T10:00:00.000Z' }),
      task('repeat', '每日复盘', { localDate: '2026-07-19', repeatRule: { rrule: 'FREQ=DAILY', mode: 'scheduled' } }),
      task('none', '稍后安排')
    ]} />)
    expect(screen.getByTitle('开始时间晚于截止时间，请打开详情修正')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /未安排/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '稍后安排' }))
    expect(onSelect).toHaveBeenCalledWith('none')
  })
})
