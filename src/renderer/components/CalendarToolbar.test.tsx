import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CalendarToolbar from './CalendarToolbar'

const callbacks = {
  onAdd: vi.fn(), onChangeView: vi.fn(), onPrevious: vi.fn(), onToday: vi.fn(), onNext: vi.fn(),
  onToggleLunar: vi.fn(), onToggleHolidays: vi.fn(), onToggleList: vi.fn(), onShowAllLists: vi.fn(),
  onToggleArrange: vi.fn(), onToggleCalendarNavigation: vi.fn()
}

describe('CalendarToolbar', () => {
  it('uses the book button for calendar navigation and a top-layer picker for views', () => {
    render(<CalendarToolbar title="2026年7月" activeView="month" calendarNavigationOpen showLunar showHolidays lists={[]} hiddenListIds={new Set()} arranging={false} {...callbacks} />)

    fireEvent.click(screen.getByRole('button', { name: '收起日历导航' }))
    expect(callbacks.onToggleCalendarNavigation).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: '选择日历视图' }))
    const picker = screen.getByRole('listbox', { name: '选择日历视图' })
    expect(picker).toHaveClass('floating-menu', 'calendar-view-picker')
    expect(picker.closest('.calendar-toolbar')).toBeNull()
    expect(screen.getByRole('option', { name: '月视图' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('option', { name: '周视图' }))
    expect(callbacks.onChangeView).toHaveBeenCalledWith('week')
  })
})
