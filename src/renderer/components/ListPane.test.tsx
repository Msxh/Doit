import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import ListPane from './ListPane'

vi.mock('@tanstack/react-virtual', () => ({ useVirtualizer: ({ count }: { count: number }) => ({ getTotalSize: () => count * 42, getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, start: index * 42, size: 42 })) }) }))
vi.mock('@dnd-kit/core', () => ({ DndContext: ({ children }: { children: React.ReactNode }) => children, KeyboardSensor: class {}, PointerSensor: class {}, closestCenter: vi.fn(), useSensor: vi.fn(), useSensors: () => [] }))
vi.mock('@dnd-kit/sortable', () => ({ SortableContext: ({ children }: { children: React.ReactNode }) => children, sortableKeyboardCoordinates: vi.fn(), verticalListSortingStrategy: {}, useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }) }))
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Transform: { toString: () => undefined } } }))
vi.mock('./QuickAddBar', () => ({ default: () => <div data-testid="quick-add" /> }))

const task: TaskDTO = {
  id: 'task', listId: 'inbox', title: '任务 A', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'high', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [], subtasks: [], reminders: []
}

describe('ListPane task rows', () => {
  it('keeps the main row and three-dot action as sibling buttons', () => {
    render(<ListPane title="今天" view="today" loading={false} tasks={[task]} notes={[]} lists={[]} tags={[]} weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onEmptyTrash={vi.fn()} />)
    const main = screen.getByRole('button', { name: '任务 A' })
    const more = screen.getByRole('button', { name: '更多操作：任务 A' })
    expect(main.parentElement).toBe(more.parentElement)
    expect(main).not.toContainElement(more)
    expect(screen.getByRole('button', { name: '完成任务：任务 A' })).toHaveClass('priority-high')
  })

  it('marks overdue active dates with the danger class', () => {
    const { container } = render(<ListPane title="今天" view="today" loading={false} tasks={[{ ...task, localDate: '2000-01-01' }]} notes={[]} lists={[]} tags={[]} weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onEmptyTrash={vi.fn()} />)
    expect(container.querySelector('.date-meta')).toHaveClass('overdue')
  })
})

const completedTask: TaskDTO = {
  ...task,
  id: 'completed',
  title: '已完成任务',
  status: 'completed',
  completedAt: '2026-07-14T12:00:00.000Z',
  updatedAt: '2026-07-14T12:00:00.000Z'
}

function renderCompletedList(overrides: Partial<ComponentProps<typeof ListPane>> = {}) {
  const props: ComponentProps<typeof ListPane> = {
    title: '任务',
    view: 'all',
    loading: false,
    tasks: [completedTask, task],
    notes: [],
    lists: [],
    tags: [],
    weekStartsOn: 1,
    timeZone: 'Asia/Shanghai',
    contentType: 'task',
    showCompletedSection: true,
    completedCollapsed: false,
    onToggleCompletedCollapsed: vi.fn(),
    selection: null,
    onSelect: vi.fn(),
    onCreateTask: vi.fn(),
    onCreateNote: vi.fn(),
    onToggleCompletion: vi.fn(),
    onUpdateTask: vi.fn(),
    onRemoveTask: vi.fn(),
    onRestoreTask: vi.fn(),
    onOpenSubtask: vi.fn(),
    onReorder: vi.fn(),
    onEmptyTrash: vi.fn(),
    ...overrides
  }
  render(<ListPane {...props} />)
}

describe('ListPane completed section', () => {
  it('places completed tasks in an expanded section after active content', () => {
    renderCompletedList()

    const activeTitle = screen.getByText('任务 A')
    const heading = screen.getByRole('button', { name: '折叠已完成任务，共 1 项' })
    const completedTitle = screen.getByText('已完成任务')
    expect(heading).toHaveAttribute('aria-expanded', 'true')
    expect(activeTitle.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(heading.compareDocumentPosition(completedTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('1 项')).toBeInTheDocument()
  })

  it('collapses the section from its heading control', () => {
    const onToggleCompletedCollapsed = vi.fn()
    renderCompletedList({ completedCollapsed: true, onToggleCompletedCollapsed })

    const heading = screen.getByRole('button', { name: '展开已完成任务，共 1 项' })
    expect(heading).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('已完成任务')).not.toBeInTheDocument()
    fireEvent.click(heading)
    expect(onToggleCompletedCollapsed).toHaveBeenCalledOnce()
  })

  it('does not render an empty completed section', () => {
    renderCompletedList({ tasks: [task] })

    expect(screen.queryByRole('button', { name: /已完成任务，共/ })).not.toBeInTheDocument()
    expect(screen.getByText('任务 A')).toBeInTheDocument()
  })

  it('restores a completed task from its check without exposing a drag handle', () => {
    const onToggleCompletion = vi.fn()
    renderCompletedList({ onToggleCompletion })

    fireEvent.click(screen.getByRole('button', { name: '恢复为未完成：已完成任务' }))
    expect(onToggleCompletion).toHaveBeenCalledWith(completedTask)
    expect(screen.queryByRole('button', { name: '拖动排序：已完成任务' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '拖动排序：任务 A' })).toBeInTheDocument()
  })
})
