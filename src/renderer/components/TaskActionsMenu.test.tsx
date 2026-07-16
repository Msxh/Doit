import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import TaskActionsMenu from './TaskActionsMenu'

vi.mock('./FloatingMenu', () => ({ default: ({ label, children }: { label: string; children: React.ReactNode }) => <div role="menu" aria-label={label}>{children}</div> }))

const task: TaskDTO = {
  id: 'task', listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title: '发布版本', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 3,
  createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [{ id: 'tag-1', name: '重点', color: '#FF0000', parentTagId: null, position: 0, pinned: false }], checkItems: [], reminders: []
}
const lists: ListDTO[] = [
  { id: 'work', folderId: null, name: '工作', color: '#3974F6', icon: 'work', system: false, position: 1, itemCount: 1, viewType: 'list', contentType: 'task', smartVisibility: 'all' },
  { id: 'notes', folderId: null, name: '资料', color: '#3974F6', icon: 'study', system: false, position: 2, itemCount: 0, viewType: 'list', contentType: 'note', smartVisibility: 'all' }
]

function props(overrides: Partial<TaskDTO> = {}) {
  return {
    task: { ...task, ...overrides }, anchor: document.createElement('button'), lists, tags: [{ id: 'tag-1', name: '重点', color: '#FF0000', parentTagId: null, position: 0, pinned: false }, { id: 'tag-2', name: '本周', color: '#00AA00', parentTagId: null, position: 1, pinned: false }], weekStartsOn: 1 as const, timeZone: 'Asia/Shanghai',
    onClose: vi.fn(), onUpdate: vi.fn(async () => undefined), onComplete: vi.fn(async () => undefined), onAbandon: vi.fn(async () => undefined), onRestore: vi.fn(async () => undefined), onRemove: vi.fn(async () => undefined), onOpenSubtask: vi.fn(),
    onStartFocus: vi.fn(async () => undefined), onDuplicate: vi.fn(async () => undefined), onCopyLink: vi.fn(async () => undefined), onOpenStickyNote: vi.fn(async () => undefined), onConvertToNote: vi.fn(async () => undefined)
  }
}

describe('TaskActionsMenu', () => {
  it('sends all-day date and colored priority patches', async () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)
    expect(screen.getByRole('menuitem', { name: '下周' })).toHaveTextContent('7')
    fireEvent.change(screen.getByLabelText('选择任务日期'), { target: { value: '2026-08-20' } })
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith(expect.objectContaining({ allDay: true, localDate: '2026-08-20', startAt: null })))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '高优先级' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ priority: 'high' }))
  })

  it('applies the completed and trash action matrices', () => {
    const completed = props({ status: 'completed' })
    const { rerender } = render(<TaskActionsMenu {...completed} />)
    expect(screen.queryByText('今天')).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /恢复/ })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /添加子任务/ })).not.toBeInTheDocument()
    rerender(<TaskActionsMenu {...props({ status: 'deleted' })} />)
    expect(screen.getAllByRole('menuitem')).toHaveLength(1)
    expect(screen.getByRole('menuitem', { name: /恢复/ })).toBeInTheDocument()
  })

  it('filters note lists and sends a complete tag id snapshot', async () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)
    fireEvent.click(screen.getByRole('menuitem', { name: /移动到/ }))
    expect(screen.getByRole('menuitem', { name: '工作' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: '资料' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /标签/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /本周/ }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ tags: ['tag-1', 'tag-2'] }))
  })

  it('keeps the menu open when a revision conflict is rejected', async () => {
    const value = props()
    value.onUpdate = vi.fn().mockRejectedValue(new Error('revision conflict'))
    render(<TaskActionsMenu {...value} />)
    fireEvent.click(screen.getByRole('menuitemradio', { name: '高优先级' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ priority: 'high' }))
    expect(value.onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('menu', { name: '任务操作：发布版本' })).toBeInTheDocument()
  })

  it('closes the menu when routing into subtask editing', () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)
    fireEvent.click(screen.getByRole('menuitem', { name: '添加子任务' }))
    expect(value.onOpenSubtask).toHaveBeenCalledOnce()
    expect(value.onClose).toHaveBeenCalledOnce()
  })

  it('matches the TickTick task context-menu action set and dispatches the new actions', async () => {
    const value = props()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<TaskActionsMenu {...value} />)
    for (const name of ['添加子任务', '置顶', '放弃', '移动到', '标签', '开始专注', '创建副本', '复制链接', '打开便签', '转换为笔记', '删除']) {
      expect(screen.getByRole('menuitem', { name: new RegExp(name) })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('menuitem', { name: /开始专注/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: '番茄专注' }))
    await waitFor(() => expect(value.onStartFocus).toHaveBeenCalledWith('pomodoro'))
    fireEvent.click(screen.getByRole('menuitem', { name: '创建副本' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '复制链接' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '打开便签' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '转换为笔记' }))
    await waitFor(() => {
      expect(value.onDuplicate).toHaveBeenCalledOnce()
      expect(value.onCopyLink).toHaveBeenCalledOnce()
      expect(value.onOpenStickyNote).toHaveBeenCalledOnce()
      expect(value.onConvertToNote).toHaveBeenCalledOnce()
    })
  })
})
