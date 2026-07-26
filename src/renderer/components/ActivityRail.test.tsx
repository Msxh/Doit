import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ActivityRail, { reorderVisibleActivityRailItems } from './ActivityRail'

describe('ActivityRail', () => {
  it('renders ordered modules and accessible secondary actions', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" {...actions} />)
    const labels = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
    expect(labels).toEqual(['个人信息', '任务', '四象限', '专注', '习惯', '日历', '搜索'])
    expect(screen.getByRole('button', { name: '任务' })).toHaveAttribute('aria-current', 'page')
    fireEvent.click(screen.getByRole('button', { name: '个人信息' }))
    expect(actions.onSettings).toHaveBeenCalledWith()
    fireEvent.click(screen.getByRole('button', { name: '四象限' }))
    expect(actions.onQuadrant).toHaveBeenCalledOnce()
  })

  it('uses the TickTick-shaped glyph set for the five module buttons', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" {...actions} />)

    expect(screen.getByLabelText('任务').querySelector('[data-ticktick-glyph="task"]')).toBeInTheDocument()
    expect(screen.getByLabelText('任务').querySelector('[data-ticktick-glyph="task"] rect')).toHaveAttribute('fill', 'var(--task-glyph-fill, currentColor)')
    expect(screen.getByLabelText('任务').querySelector('[data-ticktick-glyph="task"] path')).toHaveAttribute('stroke', 'var(--task-glyph-check, #fff)')
    const quadrantGlyph = screen.getByLabelText('四象限').querySelector('[data-ticktick-glyph="quadrant"]')
    expect(quadrantGlyph).toBeInTheDocument()
    expect(quadrantGlyph?.querySelectorAll('rect')).toHaveLength(4)
    expect(quadrantGlyph).toHaveAttribute('fill', 'none')
    expect(screen.getByLabelText('专注').querySelector('[data-ticktick-glyph="focus"]')).toBeInTheDocument()
    const habitGlyph = screen.getByLabelText('习惯').querySelector('[data-ticktick-glyph="habit"]')
    expect(habitGlyph).toBeInTheDocument()
    expect(habitGlyph).toHaveAttribute('fill', 'none')
    expect(habitGlyph?.querySelector('path:first-child')).toHaveAttribute('fill', 'currentColor')
    expect(habitGlyph?.querySelector('path:last-child')).toHaveAttribute('stroke', 'var(--activity-rail-background)')
    expect(screen.getByLabelText('日历').querySelector('[data-ticktick-glyph="calendar"]')).toBeInTheDocument()
    expect(screen.getByLabelText('日历').querySelector('[data-ticktick-glyph="calendar"] path')).toHaveAttribute('stroke', 'var(--activity-rail-background)')
  })

  it('uses the abstract default-avatar image instead of a generic account outline', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" {...actions} />)

    const avatar = screen.getByLabelText('个人信息').querySelector('[data-ticktick-glyph="account-avatar"]')
    expect(avatar).toBeInTheDocument()
    expect(avatar).toHaveAttribute('data-profile-avatar', 'default')
    expect(avatar?.tagName).toBe('IMG')
    expect(avatar).toHaveAttribute('src', expect.stringContaining('default-profile-avatar.png'))
  })

  it('reflects the selected appearance icon in the settings entry immediately', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" appIcon="rose" {...actions} />)

    expect(screen.getByLabelText('个人信息')).toHaveAttribute('data-ticktick-app-icon', 'rose')
  })

  it('keeps an account avatar in the rail when the application icon changes', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" appIcon="purple" {...actions} />)

    expect(screen.getByLabelText('个人信息').querySelector('[data-ticktick-glyph="account-avatar"]')).toHaveAttribute('src', expect.stringContaining('default-profile-avatar.png'))
  })

  it('shows the local nickname and custom avatar with a safe default fallback', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" profile={{ nickname: '小明', gender: 'unset', phone: '', email: '', signature: '', avatarAssetId: 'avatar-1' }} {...actions} />)

    const profileButton = screen.getByRole('button', { name: '小明 · 个人信息' })
    const image = profileButton.querySelector('img')
    expect(image).toHaveAttribute('src', 'doit-asset://asset/avatar-1')
    fireEvent.error(image!)
    expect(profileButton.querySelector('[data-profile-avatar="default"]')).toBeInTheDocument()
  })

  it('keeps the same module order in quadrant mode and returns the rule trigger element', () => {
    const actions = {
      onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onToday: vi.fn(), onNext7: vi.fn(),
      onSearch: vi.fn(), onRefresh: vi.fn(), onSettings: vi.fn(), onShowRules: vi.fn()
    }
    render(<ActivityRail active="quadrant" {...actions} />)
    const labels = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
    expect(labels).toEqual(['个人信息', '任务', '四象限', '专注', '习惯', '日历', '搜索', '刷新四象限', '编辑四象限规则'])
    fireEvent.click(screen.getByRole('button', { name: '刷新四象限' }))
    fireEvent.click(screen.getByRole('button', { name: '编辑四象限规则' }))
    expect(actions.onRefresh).toHaveBeenCalledOnce()
    expect(actions.onShowRules).toHaveBeenCalledWith(screen.getByRole('button', { name: '编辑四象限规则' }))
  })

  it('renders a saved custom order for all six primary modules', () => {
    const actions = { onTasks: vi.fn(), onQuadrant: vi.fn(), onCalendar: vi.fn(), onSearch: vi.fn(), onSettings: vi.fn() }
    render(<ActivityRail active="tasks" features={{ quadrant: true, calendar: true, focus: true, habits: true, search: true, order: ['search', 'habits', 'tasks', 'calendar', 'quadrant', 'focus'] }} {...actions} />)

    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      '个人信息', '搜索', '习惯', '任务', '日历', '四象限', '专注'
    ])
  })

  it('reorders only visible slots so hidden modules keep their saved position', () => {
    const order = ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] as const
    const visible = ['tasks', 'focus', 'habits', 'calendar', 'search'] as const

    expect(reorderVisibleActivityRailItems(order, [...visible], 'search', 'tasks')).toEqual([
      'search', 'quadrant', 'tasks', 'focus', 'habits', 'calendar'
    ])
  })
})
