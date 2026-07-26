import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { HabitDTO, NoteDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { dateKeyInTimeZone } from '../../shared/zonedDate'
import ListPane, { projectTaskDrop, resolveListTaskDrop, taskInsertionPosition } from './ListPane'

const dragHarness = vi.hoisted(() => ({ dndProps: null as Record<string, unknown> | null, sortableProps: null as Record<string, unknown> | null }))

vi.mock('@tanstack/react-virtual', () => ({ useVirtualizer: ({ count }: { count: number }) => ({ getTotalSize: () => count * 42, getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, start: index * 42, size: 42 })) }) }))
vi.mock('@dnd-kit/core', () => ({ DndContext: ({ children, ...props }: { children: React.ReactNode } & Record<string, unknown>) => { dragHarness.dndProps = props; return children }, KeyboardSensor: class {}, PointerSensor: class {}, closestCenter: vi.fn(), useDroppable: () => ({ setNodeRef: vi.fn(), isOver: false }), useSensor: vi.fn(), useSensors: () => [] }))
vi.mock('@dnd-kit/sortable', () => ({ SortableContext: ({ children, ...props }: { children: React.ReactNode } & Record<string, unknown>) => { dragHarness.sortableProps = props; return children }, sortableKeyboardCoordinates: vi.fn(), verticalListSortingStrategy: vi.fn(() => ({ x: 0, y: 1, scaleX: 1, scaleY: 1 })), useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: vi.fn(), transform: null, transition: undefined, isDragging: false }) }))
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Transform: { toString: () => undefined } } }))
vi.mock('./QuickAddBar', () => ({ default: () => <div data-testid="quick-add" /> }))

const task: TaskDTO = {
  id: 'task', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '任务 A', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'high', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
}

function dragEntry(value: TaskDTO, groupId: string, groupValue: string | null) {
  return { key: `task:${value.id}`, kind: 'task' as const, task: value, depth: value.parentPath.length, hasChildren: false, groupId, groupValue }
}

function endDrag(activeId: string, overId: string, activeTop: number, overTop: number) {
  const onDragEnd = dragHarness.dndProps?.onDragEnd as ((event: unknown) => void) | undefined
  expect(onDragEnd).toBeTypeOf('function')
  onDragEnd!({
    active: { id: `task:${activeId}`, rect: { current: { translated: { top: activeTop, height: 40 } } } },
    over: { id: overId, rect: { top: overTop, height: 40 } },
    delta: { x: 0, y: overTop - activeTop }
  })
}

describe('ListPane drag resolution', () => {
  it('calculates stable positions at group boundaries and between neighbours', () => {
    const first = { ...task, id: 'first', position: 10 }
    const second = { ...task, id: 'second', position: 20 }
    expect(taskInsertionPosition([first, second], 0, 'asc', 99)).toBe(9)
    expect(taskInsertionPosition([first, second], 1, 'asc', 99)).toBe(15)
    expect(taskInsertionPosition([first, second], 2, 'asc', 99)).toBe(21)
    expect(taskInsertionPosition([{ ...second, position: 20 }, { ...first, position: 10 }], 0, 'desc', 99)).toBe(21)
    expect(taskInsertionPosition([], 0, 'asc', 99)).toBe(99)
  })

  it('moves a task into the target custom section instead of globally reordering it', () => {
    const planned = { ...task, id: 'planned', title: '待规划任务', sectionId: 'planned', position: 10 }
    const later = { ...task, id: 'later', title: '下一项', sectionId: 'planned', position: 20 }
    const active = { ...task, id: 'active', title: '进行中任务', sectionId: 'doing', position: 30 }
    const plannedEntry = dragEntry(planned, 'section:planned', 'planned')
    const resolution = resolveListTaskDrop({
      active: dragEntry(active, 'section:doing', 'doing'),
      target: { kind: 'task', item: plannedEntry, placement: 'before' },
      entries: [plannedEntry, dragEntry(later, 'section:planned', 'planned'), dragEntry(active, 'section:doing', 'doing')],
      groupMode: 'custom', direction: 'asc'
    })
    expect(resolution).toEqual({ kind: 'relocate', position: 9, targetGroupId: 'section:planned', sectionId: 'planned' })
  })

  it('reorders only siblings inside the same group', () => {
    const first = { ...task, id: 'first', sectionId: 'planned', position: 10 }
    const active = { ...task, id: 'active', sectionId: 'planned', position: 20 }
    const entries = [dragEntry(first, 'section:planned', 'planned'), dragEntry(active, 'section:planned', 'planned')]
    expect(resolveListTaskDrop({
      active: entries[1], target: { kind: 'task', item: entries[0], placement: 'before' }, entries,
      groupMode: 'custom', direction: 'asc'
    })).toEqual({ kind: 'reorder', position: 9, targetGroupId: 'section:planned' })

    const child = { ...active, id: 'child', parentTaskId: first.id, parentPath: [{ id: first.id, title: first.title }] }
    expect(resolveListTaskDrop({
      active: dragEntry(child, 'section:planned', 'planned'), target: { kind: 'task', item: entries[1], placement: 'after' },
      entries: [...entries, dragEntry(child, 'section:planned', 'planned')], groupMode: 'custom', direction: 'asc'
    })).toBeNull()
  })

  it('drops into an empty section and detaches a child task to the section root', () => {
    const parent = { ...task, id: 'parent', title: '父任务', sectionId: 'doing' }
    const active = { ...task, id: 'child', title: '子任务', sectionId: 'doing', parentTaskId: parent.id, parentPath: [{ id: parent.id, title: parent.title }], position: 40 }
    const resolution = resolveListTaskDrop({
      active: dragEntry(active, 'section:doing', 'doing'),
      target: { kind: 'group', item: { key: 'group:section:waiting', kind: 'group-heading', groupId: 'section:waiting', groupValue: 'waiting', title: '等待', count: 0 } },
      entries: [dragEntry(parent, 'section:doing', 'doing'), dragEntry(active, 'section:doing', 'doing')],
      groupMode: 'custom', direction: 'asc'
    })
    expect(resolution).toEqual({ kind: 'relocate', position: 40, targetGroupId: 'section:waiting', sectionId: 'waiting', parentTaskId: null })
  })

  it('rejects cross-group drops for attribute-derived groups', () => {
    const high = { ...task, id: 'high', priority: 'high' as const, position: 1 }
    const low = { ...task, id: 'low', priority: 'low' as const, position: 2 }
    expect(resolveListTaskDrop({
      active: dragEntry(high, 'priority:high', 'high'),
      target: { kind: 'task', item: dragEntry(low, 'priority:low', 'low'), placement: 'after' },
      entries: [dragEntry(high, 'priority:high', 'high'), dragEntry(low, 'priority:low', 'low')],
      groupMode: 'priority', direction: 'asc'
    })).toBeNull()
  })

  it('projects the moved subtree into the destination section immediately', () => {
    const active = { ...task, id: 'active', title: '父任务', sectionId: 'doing', position: 30 }
    const child = { ...task, id: 'child', title: '子任务', sectionId: 'doing', parentTaskId: active.id, parentPath: [{ id: active.id, title: active.title }], position: 31 }
    const projected = projectTaskDrop([active, child], active, { kind: 'relocate', position: 5, targetGroupId: 'section:planned', sectionId: 'planned' }, 'asc')
    expect(projected.find((item) => item.id === active.id)).toMatchObject({ sectionId: 'planned', position: 5 })
    expect(projected.find((item) => item.id === child.id)).toMatchObject({ sectionId: 'planned', parentTaskId: active.id })
  })

  it('persists a cross-section drop, locks dragging while saving, and rolls back on failure', async () => {
    const planned = { ...task, id: 'planned-task', title: '待规划任务', sectionId: 'planned', position: 10 }
    const active = { ...task, id: 'doing-task', title: '进行中任务', sectionId: 'doing', position: 20 }
    let rejectSave: ((reason?: unknown) => void) | undefined
    const saving = new Promise<void>((_resolve, reject) => { rejectSave = reject })
    const onRelocate = vi.fn(() => saving)
    const view = renderCompletedList({
      tasks: [planned, active], showCompletedSection: false, groupMode: 'custom', sortMode: 'manual', onRelocate,
      sections: [
        { id: 'planned', listId: 'inbox', name: '待规划', position: 0 },
        { id: 'doing', listId: 'inbox', name: '进行中', position: 1 }
      ]
    })

    const strategy = dragHarness.sortableProps?.strategy as ((arguments_: Record<string, unknown>) => unknown) | undefined
    expect(strategy?.({ activeIndex: 1, overIndex: 0, index: 0, rects: [], activeNodeRect: null })).toBeNull()

    act(() => endDrag(active.id, `task:${planned.id}`, 90, 100))
    expect(onRelocate).toHaveBeenCalledWith(active, { position: 9, sectionId: 'planned' })
    expect(screen.queryByRole('button', { name: `拖动排序：${active.title}` })).not.toBeInTheDocument()
    const projectedTitle = screen.getByText(active.title)
    const doingHeading = view.container.querySelector<HTMLElement>('[data-group-id="section:doing"]')!
    expect(projectedTitle.compareDocumentPosition(doingHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await act(async () => { rejectSave!(new Error('保存失败')); await saving.catch(() => undefined) })
    await waitFor(() => expect(screen.getByRole('button', { name: `拖动排序：${active.title}` })).toBeInTheDocument())
    expect(doingHeading.compareDocumentPosition(screen.getByText(active.title)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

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

  it('hides manual drag handles when another sort mode controls the list', () => {
    renderCompletedList({ tasks: [task], showCompletedSection: false, sortMode: 'title' })
    expect(screen.queryByRole('button', { name: '拖动排序：任务 A' })).not.toBeInTheDocument()
  })

  it('marks overdue active dates with the danger class', () => {
    const { container } = render(<ListPane title="今天" view="today" loading={false} tasks={[{ ...task, localDate: '2000-01-01' }]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)
    expect(container.querySelector('.date-meta')).toHaveClass('overdue')
  })

  it('keeps today tasks under the TickTick-style date heading', () => {
    const today = dateKeyInTimeZone(new Date(), 'Asia/Shanghai')
    render(<ListPane title="今天" view="today" loading={false} tasks={[{ ...task, localDate: today }]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)
    expect(document.querySelector('.task-group-heading > span')?.textContent).toBe('今天')
  })

  it('keeps the weekday in the recent-seven today heading', () => {
    const today = dateKeyInTimeZone(new Date(), 'Asia/Shanghai')
    renderCompletedList({ view: 'next7', title: '最近7天', showCompletedSection: false, tasks: [{ ...task, localDate: today }] })

    expect(document.querySelector('.task-group-heading > span')?.textContent).toMatch(/^今天，周/)
  })

  it('uses TickTick’s tomorrow label in the recent-seven heading', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-26T04:00:00.000Z'))
    try {
      renderCompletedList({ view: 'next7', title: '最近7天', showCompletedSection: false, tasks: [{ ...task, localDate: '2026-07-27' }] })

      expect(document.querySelector('.task-group-heading > span')?.textContent).toBe('明天，周一')
    } finally {
      vi.useRealTimers()
    }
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

      const overdueHeading = screen.getByText('已过期')
      const overdueTask = screen.getByText('昨天未完成')
      const todayHeading = [...document.querySelectorAll('.task-group-heading > span')].find((element) => element.textContent === '今天')
      expect(todayHeading).toBeTruthy()
      expect(overdueHeading.compareDocumentPosition(overdueTask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(overdueTask.compareDocumentPosition(todayHeading!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('postpones only overdue smart-list tasks to today from the overdue heading', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-19T02:00:00.000Z'))
    try {
      const onUpdateTask = vi.fn(async () => undefined)
      const overdue = { ...task, id: 'overdue-postpone', title: '昨天未完成', localDate: '2026-07-18' }
      const today = { ...task, id: 'today-keep', title: '今天任务', localDate: '2026-07-19' }
      renderCompletedList({
        view: 'today',
        title: '今天',
        showCompletedSection: false,
        tasks: [overdue, today],
        onUpdateTask
      })

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: '将全部过期任务顺延到今天' }))
        await Promise.resolve()
      })

      expect(onUpdateTask).toHaveBeenCalledWith(overdue, {
        allDay: true,
        localDate: '2026-07-19',
        startAt: null,
        dueAt: '2026-07-19T15:59:59.999Z'
      })
      expect(onUpdateTask).toHaveBeenCalledTimes(1)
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
    const { container } = renderCompletedList({
      view: 'today',
      tasks: [{ ...task, listId: 'work' }],
      lists: [{ id: 'work', folderId: null, name: '工作任务', color: '#3974F6', icon: 'work', contentType: 'task', viewType: 'list', position: 1, system: false, itemCount: 1, smartVisibility: 'all' }]
    })

    expect(screen.getByText('工作任务')).toBeInTheDocument()
    expect(container.querySelector('.list-meta .list-semantic-icon')).toHaveAttribute('aria-hidden', 'true')
  })

  it('keeps the inbox source as text-only in smart task metadata', () => {
    const { container } = renderCompletedList({
      view: 'today',
      lists: [{ id: 'inbox', folderId: null, name: '收集箱', color: '#3974F6', icon: 'inbox', contentType: 'mixed', viewType: 'list', position: 0, system: true, itemCount: 1, smartVisibility: 'all' }]
    })

    const metadata = container.querySelector('.list-meta')!
    expect(metadata).toHaveTextContent('收集箱')
    expect(metadata.querySelector('.list-semantic-icon')).toBeNull()
  })

  it('uses the shared workspace glyph instead of a redundant inbox icon in the inbox header', () => {
    const inbox = { id: 'inbox', folderId: null, name: '收集箱', color: '#3974F6', icon: 'inbox' as const, contentType: 'mixed' as const, viewType: 'list' as const, position: 0, system: true, itemCount: 1, smartVisibility: 'all' as const }
    const { container } = renderCompletedList({ view: 'inbox', title: '收集箱', activeList: inbox, lists: [inbox] })

    const headerMark = container.querySelector('.list-header-mark')!
    expect(headerMark.querySelector('[data-ticktick-workspace-glyph="navigation"]')).toBeInTheDocument()
    expect(headerMark.querySelector('.list-semantic-icon')).toBeNull()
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

  it('adds child tasks inline under the expanded parent instead of opening the detail properties', async () => {
    const parent = { ...task, id: 'parent', title: '水电费', position: 1 }
    const existingChild = { ...task, id: 'existing-child', title: '已有子任务', parentTaskId: parent.id, parentPath: [{ id: parent.id, title: parent.title }], position: 2 }
    const onCreateTask = vi.fn(async () => undefined)
    render(<ListPane title="今天" view="today" loading={false} tasks={[parent, existingChild]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={onCreateTask} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)

    const parentRow = screen.getByRole('button', { name: '水电费' }).parentElement
    expect(parentRow).not.toBeNull()
    fireEvent.contextMenu(parentRow!, { clientX: 420, clientY: 180 })
    fireEvent.click(await screen.findByRole('menuitem', { name: '添加子任务' }))

    const input = await screen.findByRole('textbox', { name: '添加子任务：水电费' })
    expect(input.closest('.inline-subtask-row')).toHaveAttribute('data-parent-task-id', 'parent')
    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()
    fireEvent.change(input, { target: { value: '缴费' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith({ title: '缴费', listId: 'inbox', sectionId: null, parentTaskId: 'parent', startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai' }))
  })

  it('keeps child tasks directly beneath the parent and toggles them from the left tree arrow', () => {
    const parent = { ...task, id: 'parent', title: '水电费', position: 1 }
    const child = { ...task, id: 'child', title: '222', parentTaskId: parent.id, parentPath: [{ id: parent.id, title: parent.title }], position: 2 }
    render(<ListPane title="今天" view="today" loading={false} tasks={[parent, child]} notes={[]} lists={[]} tags={[]} sections={[]} groupMode="none" weekStartsOn={1} timeZone="Asia/Shanghai" contentType="task" showCompletedSection={false} completedCollapsed={false} onToggleCompletedCollapsed={vi.fn()} selection={null} onSelect={vi.fn()} onCreateTask={vi.fn()} onCreateNote={vi.fn()} onToggleCompletion={vi.fn()} onUpdateTask={vi.fn()} onRemoveTask={vi.fn()} onRestoreTask={vi.fn()} onOpenSubtask={vi.fn()} onReorder={vi.fn()} onRelocate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onRemoveSection={vi.fn()} onEmptyTrash={vi.fn()} />)

    const treeToggle = screen.getByRole('button', { name: '收起子任务' })
    expect(screen.getByTitle('222')).toBeInTheDocument()
    fireEvent.click(treeToggle)
    expect(screen.queryByTitle('222')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '展开子任务' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '展开子任务' }))
    expect(screen.getByTitle('222')).toBeInTheDocument()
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
