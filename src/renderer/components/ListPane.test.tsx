import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { HabitDTO, NoteDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { dateKeyInTimeZone } from '../../shared/zonedDate'
import ListPane from './ListPane'

vi.mock('@tanstack/react-virtual', () => ({ useVirtualizer: ({ count }: { count: number }) => ({ getTotalSize: () => count * 42, getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, start: index * 42, size: 42 })) }) }))
vi.mock('@dnd-kit/core', () => ({ DndContext: ({ children }: { children: React.ReactNode }) => children, KeyboardSensor: class {}, PointerSensor: class {}, closestCenter: vi.fn(), useSensor: vi.fn(), useSensors: () => [] }))
vi.mock('@dnd-kit/sortable', () => ({ SortableContext: ({ children }: { children: React.ReactNode }) => children, sortableKeyboardCoordinates: vi.fn(), verticalListSortingStrategy: {}, useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }) }))
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Transform: { toString: () => undefined } } }))
vi.mock('./QuickAddBar', () => ({ default: () => <div data-testid="quick-add" /> }))

const task: TaskDTO = {
  id: 'task', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '任务 A', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'high', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
}

describe('ListPane task rows', () => {
  it('keeps the main row and three-dot action as sibling buttons', () => {
    render(<ListPane title="今天" view="today" loading={false} tasks={[task]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)
    const main = screen.getByRole('button', { name: '任务 A' })
    const more = screen.getByRole('button', { name: '更多操作：任务 A' })
    expect(main.parentElement).toBe(more.parentElement)
    expect(main).not.toContainElement(more)
    expect(screen.getByRole('button', { name: '完成任务：任务 A' })).toHaveClass('priority-high')
    expect(document.querySelector('[data-ticktick-workspace-glyph="navigation"]')).toBeInTheDocument()
  })

  it('marks overdue active dates with the danger class', () => {
    const { container } = render(<ListPane title="今天" view="today" loading={false} tasks={[{ ...task, localDate: '2000-01-01' }]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)
    expect(container.querySelector('.date-meta')).toHaveClass('overdue')
  })

  it('keeps today tasks under the TickTick-style date heading', () => {
    const today = dateKeyInTimeZone(new Date(), 'Asia/Shanghai')
    render(<ListPane title="今天" view="today" loading={false} tasks={[{ ...task, localDate: today }]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)
    expect(screen.getByText(/^今天，周/)).toBeInTheDocument()
  })

  it('groups overdue smart-list tasks under the overdue heading before today', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-19T02:00:00.000Z'))
    try {
      renderCompletedList({
        view: 'today',
        title: '今天',
        showCompletedSection: false,
        tasks: [
          { ...task, id: 'overdue', title: '昨天未完成', localDate: '2026-07-18' },
          { ...task, id: 'today', title: '今天任务', localDate: '2026-07-19' }
        ]
      })

      const overdueHeading = screen.getByText('已逾期')
      const overdueTask = screen.getByText('昨天未完成')
      const todayHeading = screen.getByText(/^今天，周/)
      expect(overdueHeading.compareDocumentPosition(overdueTask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(overdueTask.compareDocumentPosition(todayHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not repeat the open list name in its own task rows', () => {
    renderCompletedList({
      activeList: { id: 'inbox', folderId: null, name: '工作任务', color: '#3974F6', icon: 'work', contentType: 'task', viewType: 'list', position: 1, system: false, itemCount: 1, smartVisibility: 'all' },
      lists: [{ id: 'inbox', folderId: null, name: '工作任务', color: '#3974F6', icon: 'work', contentType: 'task', viewType: 'list', position: 1, system: false, itemCount: 1, smartVisibility: 'all' }]
    })

    expect(screen.queryByText('工作任务')).not.toBeInTheDocument()
  })

  it('keeps list attribution for a smart list task row', () => {
    renderCompletedList({
      view: 'today',
      lists: [{ id: 'inbox', folderId: null, name: '工作任务', color: '#3974F6', icon: 'work', contentType: 'task', viewType: 'list', position: 1, system: false, itemCount: 1, smartVisibility: 'all' }]
    })

    expect(screen.getAllByText('工作任务')).toHaveLength(2)
  })

  it('matches TickTick’s Today empty state without a generic add-task CTA', () => {
    renderCompletedList({ view: 'today', title: '今天', tasks: [], showCompletedSection: false })

    expect(screen.getByRole('heading', { name: '今天没有任务' })).toBeInTheDocument()
    expect(screen.getByText('夜深了，早点休息')).toBeInTheDocument()
    expect(document.querySelector('[data-ticktick-empty-art="today"]')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /添加第一项/ })).not.toBeInTheDocument()
  })

  it('uses the configured timezone when marking a local date overdue', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-16T16:30:00.000Z'))
    try {
      const losAngeles = renderCompletedList({ tasks: [{ ...task, localDate: '2026-07-16' }], timeZone: 'America/Los_Angeles', showCompletedSection: false })
      expect(losAngeles.container.querySelector('.date-meta')).not.toHaveClass('overdue')
      losAngeles.unmount()

      const shanghai = renderCompletedList({ tasks: [{ ...task, localDate: '2026-07-16' }], timeZone: 'Asia/Shanghai', showCompletedSection: false })
      expect(shanghai.container.querySelector('.date-meta')).toHaveClass('overdue')
    } finally {
      vi.useRealTimers()
    }
  })

  it('opens the task action menu from the row context-menu gesture', async () => {
    render(<ListPane title="今天" view="today" loading={false} tasks={[task]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)
    const row = screen.getByRole('button', { name: '任务 A' }).parentElement
    expect(row).not.toBeNull()
    fireEvent.contextMenu(row!, { clientX: 420, clientY: 180 })
    expect(await screen.findByRole('menu', { name: '任务操作：任务 A' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '添加子任务' })).toBeInTheDocument()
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
    sections: [],
    groupMode: 'none',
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
    onRelocate: vi.fn(),
    onCreateSection: vi.fn(),
    onUpdateSection: vi.fn(),
    onRemoveSection: vi.fn(),
    onEmptyTrash: vi.fn(),
    ...overrides
  }
  return render(<ListPane {...props} />)
}

describe('ListPane completed section', () => {
  it('asks for a task list before adding into an empty folder', () => {
    const onEmptyAction = vi.fn()
    renderCompletedList({
      tasks: [],
      showCompletedSection: false,
      creationBlockedReason: '“工作任务”文件夹中还没有任务清单。',
      emptyActionLabel: '新建任务清单',
      onEmptyAction
    })

    expect(screen.queryByTestId('quick-add')).not.toBeInTheDocument()
    expect(screen.getByText('先创建一个任务清单')).toBeInTheDocument()
    expect(screen.getByText('“工作任务”文件夹中还没有任务清单。')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '新建任务清单' }))
    expect(onEmptyAction).toHaveBeenCalledOnce()
  })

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
    const dragHandle = screen.getByRole('button', { name: '拖动排序：任务 A' })
    expect(dragHandle).toBeInTheDocument()
    expect(dragHandle.compareDocumentPosition(screen.getByRole('button', { name: '完成任务：任务 A' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('ListPane batch selection', () => {
  it('uses Ctrl and Shift ranges and applies a priority patch to every selected task', async () => {
    const second = { ...task, id: 'task-2', title: '任务 B', position: 2 }
    const third = { ...task, id: 'task-3', title: '任务 C', position: 3 }
    const onUpdateTask = vi.fn(async (_selected: TaskDTO, _patch: TaskPatchInput) => undefined)
    renderCompletedList({ tasks: [task, second, third], showCompletedSection: false, onUpdateTask })

    fireEvent.click(screen.getByRole('button', { name: '任务 A' }), { ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: '任务 C' }), { shiftKey: true })
    expect(screen.getByRole('toolbar', { name: '批量任务操作' })).toHaveTextContent('已选择 3 项')
    expect(screen.getByRole('button', { name: '任务 B' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('combobox', { name: '批量优先级' }))
    fireEvent.click(screen.getByRole('option', { name: '高' }))
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledTimes(3))
    expect(onUpdateTask.mock.calls.map(([selected, patch]) => [selected.id, patch])).toEqual([
      ['task', { priority: 'high' }], ['task-2', { priority: 'high' }], ['task-3', { priority: 'high' }]
    ])
  })

  it('applies an all-day date through the shared date picker without changing scheduling metadata', async () => {
    const second = { ...task, id: 'task-2', title: '任务 B', position: 2 }
    const onUpdateTask = vi.fn(async (_selected: TaskDTO, _patch: TaskPatchInput) => undefined)
    renderCompletedList({ tasks: [task, second], showCompletedSection: false, onUpdateTask })

    fireEvent.click(screen.getByRole('button', { name: '任务 A' }), { ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: '任务 B' }), { ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: '批量设置日期' }))
    expect(screen.getByRole('dialog', { name: '日期与时间' })).toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: '日期模式' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '提醒' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '重复' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '今天' }))
    fireEvent.click(screen.getByRole('button', { name: '确定' }))
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledTimes(2))
    const today = dateKeyInTimeZone(new Date(), 'Asia/Shanghai')
    expect(onUpdateTask.mock.calls.map(([selected, patch]) => [selected.id, patch])).toEqual([
      ['task', expect.objectContaining({ allDay: true, localDate: today, timezone: 'Asia/Shanghai' })],
      ['task-2', expect.objectContaining({ allDay: true, localDate: today, timezone: 'Asia/Shanghai' })]
    ])
    expect(onUpdateTask.mock.calls.every(([, patch]) => !('repeatRule' in patch) && !('reminders' in patch))).toBe(true)
  })
})

describe('ListPane note grouping', () => {
  it('keeps tagged notes visible when a note-only list is grouped by tag', () => {
    const tag = { id: 'context', name: '电脑前', color: '#3974F6', parentTagId: null, position: 0, pinned: true }
    const note: NoteDTO = {
      id: 'note', listId: 'notes', sectionId: null, title: '资料笔记', content: EMPTY_DOCUMENT, contentText: '', pinned: false,
      status: 'active', position: 1, revision: 1, createdAt: '2026-07-14', updatedAt: '2026-07-14', deletedAt: null, tags: [tag]
    }
    renderCompletedList({ tasks: [], notes: [note], tags: [tag], groupMode: 'tag', contentType: 'note', showCompletedSection: false })
    expect(screen.getByText('电脑前')).toBeInTheDocument()
    expect(screen.getByText('资料笔记')).toBeInTheDocument()
  })
})

describe('ListPane smart habits', () => {
  it('shows habits enabled for a smart list and completes their check-in flow', async () => {
    const habit: HabitDTO = {
      id: 'read', name: '阅读', encouragement: '', icon: '📖', color: '#5B8FF9', section: 'evening',
      frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-16', endDate: null }, checkInMode: 'manual', targetAmount: 20, unit: '分钟',
      reminderTimes: [], showInToday: true, showInNext7: true, logsEnabled: true, checkedStyle: 'check', position: 1, archivedAt: null,
      createdAt: '', updatedAt: ''
    }
    const onSetHabitCheckIn = vi.fn(async () => undefined)
    const onToggleCompletion = vi.fn()
    renderCompletedList({
      tasks: [], showCompletedSection: false,
      habitEntries: [{ id: 'read:2026-07-16', habit, localDate: '2026-07-16', checkIn: null }],
      onSetHabitCheckIn,
      onToggleCompletion
    })

    expect(screen.getByText('今日习惯')).toBeInTheDocument()
    expect(screen.getByText('阅读')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '打卡 阅读 2026-07-16' }))
    expect(screen.getByRole('dialog', { name: '打卡 阅读' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^记录数量/), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('打卡日志'), { target: { value: '读完一章' } })
    fireEvent.click(screen.getByRole('button', { name: /很好/ }))
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(onSetHabitCheckIn).toHaveBeenCalledWith('read', '2026-07-16', 30, '读完一章', 'great'))
    expect(onToggleCompletion).not.toHaveBeenCalled()
  })

  it('keeps recent-seven habits under today instead of presenting future scheduled entries', () => {
    const habit: HabitDTO = {
      id: 'read', name: '阅读', encouragement: '', icon: '📖', color: '#5B8FF9', section: 'evening',
      frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-16', endDate: null }, checkInMode: 'manual', targetAmount: 20, unit: '分钟',
      reminderTimes: [], showInToday: true, showInNext7: true, logsEnabled: true, checkedStyle: 'check', position: 1, archivedAt: null,
      createdAt: '', updatedAt: ''
    }
    renderCompletedList({
      view: 'next7', tasks: [], showCompletedSection: false,
      habitEntries: [{ id: 'read:2026-07-16', habit, localDate: '2026-07-16', checkIn: null }]
    })

    expect(screen.getByText('7月16日，周四')).toBeInTheDocument()
    expect(screen.queryByText('7月17日，周五')).not.toBeInTheDocument()
    expect(screen.queryByText('今日习惯')).not.toBeInTheDocument()
  })
})
