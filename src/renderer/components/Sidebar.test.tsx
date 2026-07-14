import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Sidebar from './Sidebar'

describe('Sidebar', () => {
  const baseProps = {
    view: 'today' as const,
    listId: null,
    folders: [],
    lists: [{ id: 'inbox', folderId: null, name: '收集箱', color: '#2563EB', icon: 'inbox', system: true, position: 0, taskCount: 3 }],
    onNavigate: vi.fn(),
    onSettings: vi.fn(),
    onCreateList: vi.fn(async () => undefined),
    onCreateFolder: vi.fn(async () => undefined)
  }

  it('announces and highlights the active navigation item', () => {
    render(<Sidebar {...baseProps} />)
    expect(screen.getByRole('button', { name: '今天' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('supports creating a list from the keyboard', async () => {
    const onCreateList = vi.fn(async () => undefined)
    render(<Sidebar {...baseProps} onCreateList={onCreateList} />)
    fireEvent.click(screen.getByRole('button', { name: '新建清单' }))
    const input = screen.getByRole('textbox', { name: '清单名称' })
    fireEvent.change(input, { target: { value: '工作任务' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onCreateList).toHaveBeenCalledWith('工作任务')
  })
})

