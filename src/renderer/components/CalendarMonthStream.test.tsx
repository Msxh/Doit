import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CalendarItemDTO } from '../../shared/types'
import CalendarMonthStream from './CalendarMonthStream'

const activeItem: CalendarItemDTO = {
  kind: 'task', id: 'task-active', taskId: 'task-active', listId: 'work', occurrenceKey: null,
  title: '待完成任务', start: '2026-06-18T00:00:00.000Z', end: null, allDay: true,
  priority: 'none', completed: false, listColor: '#5377ef', parentPath: []
}

const completedItem: CalendarItemDTO = {
  ...activeItem, id: 'task-completed', taskId: 'task-completed', title: '认识2', completed: true
}

describe('CalendarMonthStream', () => {
  it('renders adjacent months as one continuous scrollable calendar and keeps completed tasks visible', () => {
    render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[activeItem, completedItem]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={vi.fn()} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    expect(screen.getByRole('region', { name: '连续月历' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '2026年5月' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '2026年6月' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '已完成 认识2' })).toHaveClass('completed')
  })

  it('updates the focused month from ordinary container scrolling', () => {
    const onAnchorDateChange = vi.fn()
    render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    const stream = screen.getByRole('region', { name: '连续月历' })
    const months = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.closest('section')!)
    months.forEach((month, index) => Object.defineProperty(month, 'offsetTop', { configurable: true, value: index * 720 }))
    const june = screen.getByRole('heading', { name: '2026年6月' }).closest('section')!
    Object.defineProperty(june, 'offsetTop', { configurable: true, value: 7 * 720 })
    Object.defineProperty(stream, 'scrollTop', { configurable: true, value: 5050, writable: true })
    onAnchorDateChange.mockClear()
    fireEvent.scroll(stream)

    expect(onAnchorDateChange).toHaveBeenCalledWith(expect.objectContaining({ getFullYear: expect.any(Function) }))
    const date = onAnchorDateChange.mock.calls.at(-1)?.[0] as Date
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(5)
  })
})
