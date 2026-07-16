import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import BoardView from './BoardView'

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
})
