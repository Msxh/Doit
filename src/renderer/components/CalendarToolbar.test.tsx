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

  it('ports the calendar more menu above the calendar grid', () => {
    render(<CalendarToolbar title="2026年7月" activeView="month" calendarNavigationOpen showLunar showHolidays lists={[]} hiddenListIds={new Set()} arranging={false} {...callbacks} />)

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))

    const menu = screen.getByRole('menu')
    expect(menu).toHaveClass('floating-menu', 'calendar-more-menu')
    expect(menu.parentElement).toBe(document.body)
    expect(screen.getByRole('menuitem', { name: '显示设置' })).toBeVisible()
  })

  it('opens interactive colour and style settings and reports display preference changes', () => {
    const onCalendarColorModeChange = vi.fn()
    const onCalendarContentStyleChange = vi.fn()
    const onToggleWeekends = vi.fn()
    const onToggleHeatmap = vi.fn()
    const toolbarProps = {
      title: '2026年7月', activeView: 'month' as const, calendarNavigationOpen: true, showLunar: true, showHolidays: true,
      lists: [], hiddenListIds: new Set<string>(), arranging: false,
      calendarColorMode: 'list', calendarContentStyle: 'modern', showWeekends: true, showCompleted: true, showRepeating: true, showHeatmap: true,
      onCalendarColorModeChange, onCalendarContentStyleChange, onToggleWeekends, onToggleHeatmap,
      ...callbacks
    }
    render(<CalendarToolbar {...(toolbarProps as any)} />)

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    const settingsDialog = screen.getByRole('dialog', { name: '日历显示设置' })
    expect(settingsDialog.closest('.calendar-display-backdrop')?.parentElement).toBe(document.body)
    fireEvent.click(screen.getByRole('button', { name: '颜色' }))
    expect(screen.getByRole('dialog', { name: '日历颜色设置' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('combobox', { name: '选择任务显示方式' }))
    fireEvent.click(screen.getByRole('option', { name: '按标签颜色' }))
    expect(onCalendarColorModeChange).toHaveBeenCalledWith('tag')

    fireEvent.click(screen.getByRole('button', { name: '返回显示设置' }))
    fireEvent.click(screen.getByRole('button', { name: '样式' }))
    expect(screen.getByRole('dialog', { name: '日历样式设置' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '经典样式' }))
    expect(onCalendarContentStyleChange).toHaveBeenCalledWith('classic')
    fireEvent.click(screen.getByRole('radio', { name: '隐藏热力图' }))
    expect(onToggleHeatmap).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: '返回显示设置' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '显示周末' }))
    expect(onToggleWeekends).toHaveBeenCalledOnce()
  })

  it('separates task and habit colour controls like the TickTick display settings', () => {
    const onCalendarHabitColorModeChange = vi.fn()
    render(<CalendarToolbar
      title="2026年7月" activeView="month" calendarNavigationOpen showLunar showHolidays lists={[]} hiddenListIds={new Set()} arranging={false}
      calendarColorMode="list" calendarContentStyle="classic" calendarHabitColorMode="theme" calendarHabitFixedColor="#E58910"
      onCalendarHabitColorModeChange={onCalendarHabitColorModeChange}
      {...callbacks}
    />)

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    fireEvent.click(screen.getByRole('button', { name: '颜色' }))

    expect(screen.getByRole('tab', { name: '任务' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: '习惯' }))
    expect(screen.getByRole('combobox', { name: '选择习惯显示方式' })).toHaveTextContent('跟随主题色')
    fireEvent.click(screen.getByRole('combobox', { name: '选择习惯显示方式' }))
    fireEvent.click(screen.getByRole('option', { name: '按固定颜色' }))
    expect(onCalendarHabitColorModeChange).toHaveBeenCalledWith('fixed')
  })

  it('offers theme colour as a task display mode', () => {
    const onCalendarColorModeChange = vi.fn()
    render(<CalendarToolbar title="2026年7月" activeView="month" calendarNavigationOpen showLunar showHolidays lists={[]} hiddenListIds={new Set()} arranging={false} calendarColorMode="list" onCalendarColorModeChange={onCalendarColorModeChange} {...callbacks} />)

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    fireEvent.click(screen.getByRole('button', { name: '颜色' }))
    fireEvent.click(screen.getByRole('combobox', { name: '选择任务显示方式' }))
    fireEvent.click(screen.getByRole('option', { name: '跟随主题色' }))
    expect(onCalendarColorModeChange).toHaveBeenCalledWith('theme')
  })
})
