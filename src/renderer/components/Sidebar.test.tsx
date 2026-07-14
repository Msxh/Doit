import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Sidebar from './Sidebar'

describe('Sidebar', () => {
  const baseProps = {
    view: 'today' as const,
    listId: null,
    folders: [],
    lists: [{ id: 'inbox', folderId: null, name: '收集箱', color: '#2563EB', icon: 'inbox', system: true, position: 0, itemCount: 3, viewType: 'list' as const, contentType: 'mixed' as const, smartVisibility: 'all' as const }],
    onNavigate: vi.fn(),
    onSettings: vi.fn(),
    onAddList: vi.fn(),
    onEditList: vi.fn(),
    onRemoveList: vi.fn(),
    onCreateFolder: vi.fn(async () => undefined)
  }

  it('announces and highlights the active navigation item', () => {
    render(<Sidebar {...baseProps} />)
    expect(screen.getByRole('button', { name: '今天' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('opens the full list creator', () => {
    const onAddList = vi.fn()
    render(<Sidebar {...baseProps} onAddList={onAddList} />)
    fireEvent.click(screen.getByRole('button', { name: '新建清单' }))
    expect(onAddList).toHaveBeenCalledTimes(1)
  })

  it('keeps feature modules outside the task navigation', () => {
    render(<Sidebar {...baseProps} />)
    expect(screen.getByRole('button', { name: '任务' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '四象限' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '日历' })).not.toBeInTheDocument()
  })

  it('keeps task and a concrete list mutually exclusive and manages the list menu', async () => {
    const custom = { id: 'work', folderId: null, name: '工作任务', color: '#FF5D5D', icon: 'work' as const, system: false, position: 1, itemCount: 4, viewType: 'board' as const, contentType: 'task' as const, smartVisibility: 'all' as const }
    const onEditList = vi.fn()
    render(<Sidebar {...baseProps} view="all" listId="work" lists={[...baseProps.lists, custom]} onEditList={onEditList} />)
    expect(screen.getByText('工作任务').closest('button')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: '任务' })).not.toHaveAttribute('aria-current')
    const trigger = screen.getByRole('button', { name: '管理清单：工作任务' })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menuitem', { name: '编辑清单' })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})
