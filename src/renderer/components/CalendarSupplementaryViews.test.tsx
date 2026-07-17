import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CalendarEntryDTO } from '../../shared/types'
import CalendarAgendaView from './CalendarAgendaView'
import CalendarYearView from './CalendarYearView'

const task: CalendarEntryDTO = {
  kind: 'task', id: 'task:event', taskId: 'task', listId: 'inbox', occurrenceKey: null, title: '提交报告',
  start: '2026-01-15', end: null, allDay: true, priority: 'high', completed: false, listColor: '#3974F6', parentPath: []
}
const habit: CalendarEntryDTO = {
  kind: 'habit', id: 'habit:event', habitId: 'habit', title: '喝水', start: '2026-01-15T09:00:00', end: null,
  allDay: false, completed: false, color: '#16A085'
}

describe('calendar supplementary views', () => {
  it('keeps task rows actionable without exposing no-op buttons for habits', () => {
    const onSelectTask = vi.fn()
    render(<CalendarAgendaView items={[task, habit]} showLunar={false} timeFormat="24h" onSelectTask={onSelectTask} />)

    fireEvent.click(screen.getByRole('button', { name: /提交报告/ }))
    expect(onSelectTask).toHaveBeenCalledWith('task')
    expect(screen.queryByRole('button', { name: /喝水/ })).not.toBeInTheDocument()
    expect(screen.getByText('喝水')).toBeInTheDocument()
  })

  it('announces mixed entry density as schedules rather than tasks', () => {
    render(<CalendarYearView year={2026} items={[task, habit]} showLunar={false} weekStartsOn={1} onSelectMonth={vi.fn()} onSelectDate={vi.fn()} />)

    expect(screen.getByRole('button', { name: '2026-01-15 2项日程' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '2026-01-15 2项任务' })).not.toBeInTheDocument()
  })
})
