import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CalendarToolbar from './CalendarToolbar'

describe('Calendar type icon settings', () => {
  it('opens as a child page, persists its toggle, and returns to styles', () => {
    const onToggleTypeIcons = vi.fn()
    render(<CalendarToolbar
      title="2026年7月" activeView="month" calendarNavigationOpen showLunar showHolidays
      lists={[]} hiddenListIds={new Set()} arranging={false} showTypeIcons
      onAdd={vi.fn()} onChangeView={vi.fn()} onPrevious={vi.fn()} onToday={vi.fn()} onNext={vi.fn()}
      onToggleLunar={vi.fn()} onToggleHolidays={vi.fn()} onToggleList={vi.fn()} onShowAllLists={vi.fn()}
      onToggleArrange={vi.fn()} onToggleCalendarNavigation={vi.fn()} onToggleTypeIcons={onToggleTypeIcons}
    />)

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    fireEvent.click(screen.getByRole('button', { name: '样式' }))
    fireEvent.click(screen.getByRole('button', { name: '显示类型图标' }))

    expect(screen.getByRole('dialog', { name: '日历类型图标设置' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '显示类型图标' }))
    expect(onToggleTypeIcons).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: '返回显示设置' }))
    expect(screen.getByRole('dialog', { name: '日历样式设置' })).toBeInTheDocument()
  })
})
