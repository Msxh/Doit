import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    expect(screen.getAllByRole('button', { name: '已完成 认识2' })).toHaveLength(1)
  })

  it('keeps the toolbar month as the only visible title for the initially anchored grid', () => {
    render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={vi.fn()} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    const anchoredHeading = screen.getByRole('heading', { name: '2026年5月' })
    expect(anchoredHeading).toHaveClass('sr-only')
    expect(screen.getByRole('heading', { name: '2026年6月' })).not.toHaveClass('sr-only')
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

  it('keeps the rendered stream stable when its own scroll updates the query anchor', () => {
    const onAnchorDateChange = vi.fn()
    const { rerender } = render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    const stream = screen.getByRole('region', { name: '连续月历' })
    const months = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.closest('section')!)
    months.forEach((month, index) => Object.defineProperty(month, 'offsetTop', { configurable: true, value: index * 720 }))
    Object.defineProperty(stream, 'scrollTop', { configurable: true, value: 5050, writable: true })
    fireEvent.scroll(stream)

    const date = onAnchorDateChange.mock.calls.at(-1)?.[0] as Date
    rerender(<CalendarMonthStream anchorDate={date} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    expect(screen.getByRole('heading', { name: '2025年11月' })).toBeInTheDocument()
  })

  it('recenters its finite DOM window only after the user scrolls into an edge buffer', () => {
    const onAnchorDateChange = vi.fn()
    render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    const stream = screen.getByRole('region', { name: '连续月历' })
    const months = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.closest('section')!)
    months.forEach((month, index) => Object.defineProperty(month, 'offsetTop', { configurable: true, value: index * 720 }))
    Object.defineProperty(stream, 'scrollTop', { configurable: true, value: 13 * 720, writable: true })
    fireEvent.scroll(stream)

    expect(onAnchorDateChange).toHaveBeenCalledTimes(1)
    expect(document.getElementById('calendar-stream-month-2025-10')).toBeNull()
    expect(document.getElementById('calendar-stream-month-2026-5')).toBeInTheDocument()
  })

  it('honors an explicit today request even when a previous scroll still has a pending anchor', async () => {
    const onAnchorDateChange = vi.fn()
    const may = new Date(2026, 4, 18)
    const { rerender } = render(<CalendarMonthStream anchorDate={may} positionRequestId={0} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    const stream = screen.getByRole('region', { name: '连续月历' })
    const months = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.closest('section')!)
    months.forEach((month, index) => Object.defineProperty(month, 'offsetTop', { configurable: true, value: index * 720 }))
    Object.defineProperty(stream, 'scrollTop', { configurable: true, value: 13 * 720, writable: true })
    fireEvent.scroll(stream)

    await waitFor(() => expect(document.getElementById('calendar-stream-month-2025-10')).toBeNull())

    rerender(<CalendarMonthStream anchorDate={may} positionRequestId={1} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

    await waitFor(() => expect(document.getElementById('calendar-stream-month-2025-10')).toBeInTheDocument())
  })

  it('does not treat its own initial positioning scroll as month navigation', async () => {
    const onAnchorDateChange = vi.fn()
    const originalScrollTo = HTMLElement.prototype.scrollTo
    const scrollTo = vi.fn(function (this: HTMLElement, options: ScrollToOptions) {
      Object.defineProperty(this, 'scrollTop', { configurable: true, writable: true, value: options.top ?? 0 })
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo })

    try {
      render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={onAnchorDateChange} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)

      const stream = screen.getByRole('region', { name: '连续月历' })
      await waitFor(() => expect(scrollTo).toHaveBeenCalled())
      fireEvent.scroll(stream)

      expect(onAnchorDateChange).not.toHaveBeenCalled()
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: originalScrollTo })
    }
  })

  it('repositions the active month when a calendar today request is repeated', async () => {
    const originalScrollTo = HTMLElement.prototype.scrollTo
    const scrollTo = vi.fn(function (this: HTMLElement, options: ScrollToOptions) {
      Object.defineProperty(this, 'scrollTop', { configurable: true, writable: true, value: options.top ?? 0 })
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo })

    try {
      const anchorDate = new Date(2026, 4, 18)
      const { rerender } = render(<CalendarMonthStream anchorDate={anchorDate} positionRequestId={0} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={vi.fn()} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)
      await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(1))

      rerender(<CalendarMonthStream anchorDate={anchorDate} positionRequestId={1} items={[]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={vi.fn()} onSelectTask={vi.fn()} onCreateDate={vi.fn()} />)
      await waitFor(() => expect(scrollTo).toHaveBeenCalledTimes(2))
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: originalScrollTo })
    }
  })

  it('moves an active task when it is dropped onto another day in the month stream', () => {
    const onMoveTask = vi.fn()
    render(<CalendarMonthStream anchorDate={new Date(2026, 4, 18)} items={[activeItem]} weekStartsOn={0} showLunar showHolidays onAnchorDateChange={vi.fn()} onSelectTask={vi.fn()} onCreateDate={vi.fn()} onMoveTask={onMoveTask} />)

    const transfer = { effectAllowed: '', setData: vi.fn(), getData: vi.fn(() => activeItem.id) }
    const task = screen.getByRole('button', { name: '待完成任务' })
    const target = document.querySelector<HTMLElement>('[data-date="2026-05-20"]')!
    fireEvent.dragStart(task, { dataTransfer: transfer })
    fireEvent.dragOver(target, { dataTransfer: transfer })
    fireEvent.drop(target, { dataTransfer: transfer })

    expect(task).toHaveAttribute('draggable', 'true')
    expect(onMoveTask).toHaveBeenCalledWith(activeItem, expect.objectContaining({ getDate: expect.any(Function) }))
    expect(onMoveTask.mock.calls[0][1]).toMatchObject(new Date(2026, 4, 20))
  })
})
