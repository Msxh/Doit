import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import BoardView, { boardGroupTaskDefaults, boardGroupTaskPatch } from './BoardView'

function task(id: string, title: string, priority: TaskDTO['priority'], position: number, pinned = false): TaskDTO {
  return {
    id, listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title, description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority,
    pinned, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai',
    repeatRule: null, position, revision: 1, createdAt: '2026-07-14T00:00:00.000Z',
    updatedAt: '2026-07-14T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
  }
}

describe('BoardView', () => {
  it('groups all four priorities and sorts pinned tasks first', () => {
    render(<BoardView title="工作任务" loading={false} tasks={[
      task('pinned', '置顶高优先', 'high', 99, true), task('late', '普通高优先', 'high', 1),
      task('medium', '中优先', 'medium', 1), task('low', '低优先', 'low', 1)
    ]} groupMode="priority" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    expect(screen.getByRole('heading', { name: '高优先级' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '中优先级' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '低优先级' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '无优先级' })).toBeInTheDocument()
    const high = screen.getByRole('heading', { name: '高优先级' }).closest('section')!
    expect([...high.querySelectorAll('.board-card-main strong')].map((node) => node.textContent)).toEqual(['置顶高优先', '普通高优先'])
    expect(screen.getByText('拖动任务到这里')).toBeInTheDocument()
  })

  it('opens the shared task actions menu from a card context click', () => {
    render(<BoardView title="工作任务" loading={false} tasks={[task('menu', '看板右键任务', 'high', 1)]} lists={[]} tags={[]} groupMode="none" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} onDuplicateTask={vi.fn()} />)

    fireEvent.contextMenu(screen.getByRole('button', { name: '看板右键任务' }))

    expect(screen.getByRole('menu', { name: '任务操作：看板右键任务' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '创建副本' })).toBeInTheDocument()
  })

  it('creates a task inside a board column with the matching group property', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    render(<BoardView title="工作任务" loading={false} tasks={[]} groupMode="priority" onSelect={vi.fn()} onCreateTask={onCreateTask} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '在高优先级中添加任务' }))
    fireEvent.change(screen.getByRole('textbox', { name: '在高优先级中添加任务' }), { target: { value: '修复发布阻塞' } })
    fireEvent.click(screen.getByRole('button', { name: '保存任务' }))

    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith({ title: '修复发布阻塞', priority: 'high' }))
    await waitFor(() => expect(screen.queryByRole('textbox', { name: '在高优先级中添加任务' })).not.toBeInTheDocument())
  })

  it('maps time and tag columns to stable create defaults', () => {
    expect(boardGroupTaskDefaults('tag', 'tag-1', null, 'Asia/Shanghai')).toEqual({ tags: ['tag-1'] })
    expect(boardGroupTaskDefaults('time', null, '2026-07-20', 'Asia/Shanghai')).toMatchObject({ startAt: null, dueAt: null, localDate: null, allDay: false })
    expect(boardGroupTaskDefaults('time', 'tomorrow', null, 'Asia/Shanghai', new Date('2026-07-16T04:00:00.000Z'))).toMatchObject({ localDate: '2026-07-17', allDay: true, timezone: 'Asia/Shanghai' })
    const tagged = { ...task('tagged', '标签任务', 'none', 1), tags: [
      { id: 'tag-1', name: '当前', color: '#3974F6', parentTagId: null, position: 0, pinned: false },
      { id: 'tag-2', name: '目标', color: '#16A085', parentTagId: null, position: 1, pinned: false }
    ] }
    expect(boardGroupTaskPatch('tag', 'tag-2', tagged, 'Asia/Shanghai')).toEqual({ tags: ['tag-2', 'tag-1'] })
    expect(boardGroupTaskPatch('time', null, tagged, 'Asia/Shanghai')).toMatchObject({ startAt: null, dueAt: null, localDate: null, allDay: false })
  })

  it('enables cross-column dragging for time grouping', () => {
    render(<BoardView title="工作任务" loading={false} tasks={[task('move', '移动日期', 'none', 1)]} groupMode="time" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    expect(screen.getByRole('button', { name: '拖动任务：移动日期' })).toBeInTheDocument()
  })

  it('keeps an inline board draft when creation fails', async () => {
    const onCreateTask = vi.fn().mockRejectedValue(new Error('保存失败'))
    render(<BoardView title="工作任务" loading={false} tasks={[]} groupMode="priority" onSelect={vi.fn()} onCreateTask={onCreateTask} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '在高优先级中添加任务' }))
    const input = screen.getByRole('textbox', { name: '在高优先级中添加任务' })
    fireEvent.change(input, { target: { value: '保留草稿' } })
    fireEvent.click(screen.getByRole('button', { name: '保存任务' }))
    await waitFor(() => expect(onCreateTask).toHaveBeenCalled())
    await waitFor(() => expect(input).not.toBeDisabled())
    expect(input).toHaveValue('保留草稿')
  })
})
