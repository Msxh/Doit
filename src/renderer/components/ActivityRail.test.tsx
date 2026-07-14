import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ActivityRail from './ActivityRail'

describe('ActivityRail', () => {
  it('renders ordered modules and accessible secondary actions', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" {...actions} />)
    const labels = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
    expect(labels).toEqual(['任务', '四象限', '日历', '搜索', '设置'])
    expect(screen.getByRole('button', { name: '任务' })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(screen.getByRole('button', { name: '四象限' }))
    expect(actions.onQuadrant).toHaveBeenCalledOnce()
  })

  it('adds quadrant shortcuts and returns the rule trigger element', () => {
    const actions = {
      onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onToday: vi.fn(), onNext7: vi.fn(),
      onSearch: vi.fn(), onRefresh: vi.fn(), onSettings: vi.fn(), onShowRules: vi.fn()
    }
    render(<ActivityRail active="quadrant" {...actions} />)
    const labels = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
    expect(labels).toEqual(['任务', '四象限', '今天', '最近 7 天', '日历', '搜索', '刷新四象限', '设置', '四象限规则说明'])
    fireEvent.click(screen.getByRole('button', { name: '刷新四象限' }))
    fireEvent.click(screen.getByRole('button', { name: '四象限规则说明' }))
    expect(actions.onRefresh).toHaveBeenCalledOnce()
    expect(actions.onShowRules).toHaveBeenCalledWith(screen.getByRole('button', { name: '四象限规则说明' }))
  })
})
