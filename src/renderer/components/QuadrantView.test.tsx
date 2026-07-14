import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import QuadrantView from './QuadrantView'

const workList: ListDTO = {
  id: 'work', folderId: null, name: '工作任务', color: '#4f73ff', icon: 'work', system: false,
  position: 0, itemCount: 1, viewType: 'list', contentType: 'task', smartVisibility: 'all'
}

function task(overrides: Partial<TaskDTO> = {}): TaskDTO {
  return {
    id: 'task', listId: 'work', title: '未来任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'high',
    pinned: false, startAt: null, dueAt: null, allDay: true, localDate: '2026-08-20', timezone: 'Asia/Shanghai', repeatRule: null,
    position: 0, revision: 1, createdAt: '2026-07-14T00:00:00.000Z', updatedAt: '2026-07-14T00:00:00.000Z',
    completedAt: null, deletedAt: null, tags: [], subtasks: [], reminders: [], ...overrides
  }
}

function renderView(overrides: Partial<React.ComponentProps<typeof QuadrantView>> = {}) {
  const props: React.ComponentProps<typeof QuadrantView> = {
    tasks: [task()], lists: [workList], taskLoading: false, listLoading: false, taskError: false, listError: false,
    retrying: false, onRetry: vi.fn(), onSelect: vi.fn(), onUpdate: vi.fn(), onToggleCompletion: vi.fn(), onShowRules: vi.fn(),
    now: new Date(2026, 6, 14, 12), ...overrides
  }
  return { props, ...render(<QuadrantView {...props} />) }
}

describe('QuadrantView', () => {
  it('renders TickTick-style quadrants, date groups and concrete dates', () => {
    renderView({ tasks: [task(), task({ id: 'undated', title: '无日期任务', priority: 'none', dueAt: null, localDate: null, allDay: false })] })
    expect(screen.getByRole('heading', { name: '重要不紧急' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /更远1/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('8月20日')).toBeInTheDocument()
    expect(screen.getAllByText('工作任务')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /无日期1/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /完成“未来任务”，高优先级/ })).toHaveClass('priority-high')
    expect(screen.getByRole('button', { name: /完成“无日期任务”，无优先级/ })).toHaveClass('priority-none')
  })

  it('opens a task, completes it independently and collapses its date group', () => {
    const onSelect = vi.fn()
    const onToggleCompletion = vi.fn()
    renderView({ onSelect, onToggleCompletion })
    fireEvent.click(screen.getByRole('button', { name: /未来任务工作任务8月20日/ }))
    expect(onSelect).toHaveBeenCalledWith('task')
    fireEvent.click(screen.getByRole('button', { name: /完成“未来任务”，高优先级/ }))
    expect(onToggleCompletion).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledTimes(1)
    const group = screen.getByRole('button', { name: /更远1/ })
    fireEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'false')
  })

  it('keeps tasks visible without list metadata and exposes retry states', () => {
    const { rerender, props } = renderView({ listError: true })
    expect(screen.getByText('未来任务')).toBeInTheDocument()
    expect(screen.queryByText('工作任务')).not.toBeInTheDocument()
    expect(screen.getByText('清单信息加载失败')).toBeInTheDocument()
    rerender(<QuadrantView {...props} listError retrying />)
    expect(screen.getByRole('button', { name: '重试中…' })).toHaveAttribute('aria-busy', 'true')
    rerender(<QuadrantView {...props} taskError taskLoading={false} />)
    const alert = screen.getByRole('alert')
    expect(within(alert).getByText('任务加载失败')).toBeInTheDocument()
    expect(within(alert).getByRole('button', { name: /重新加载/ })).toBeInTheDocument()
  })

  it('supports keyboard-friendly expand and collapse actions', async () => {
    renderView()
    const more = screen.getByRole('button', { name: '四象限更多操作' })
    fireEvent.click(more)
    const collapseAll = await screen.findByRole('menuitem', { name: '全部折叠' })
    await vi.waitFor(() => expect(screen.getByRole('menuitem', { name: '全部展开' })).toHaveFocus())
    fireEvent.click(collapseAll)
    expect(screen.getByRole('button', { name: /更远1/ })).toHaveAttribute('aria-expanded', 'false')
    await vi.waitFor(() => expect(more).toHaveFocus())
  })

  it('closes the custom menu when Tab moves focus away', async () => {
    renderView()
    fireEvent.click(screen.getByRole('button', { name: '四象限更多操作' }))
    const menu = await screen.findByRole('menu', { name: '四象限操作' })
    fireEvent.keyDown(menu, { key: 'Tab' })
    expect(screen.queryByRole('menu', { name: '四象限操作' })).not.toBeInTheDocument()
  })
})
