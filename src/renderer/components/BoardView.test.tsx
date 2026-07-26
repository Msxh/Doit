import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, SectionDTO, TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { addCalendarDays, dateKeyInTimeZone } from '../../shared/zonedDate'
import BoardView, { boardGroupTaskDefaults, boardGroupTaskPatch } from './BoardView'

function task(id: string, title: string, priority: TaskDTO['priority'], position: number, pinned = false): TaskDTO {
  return {
    id, listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title, description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority,
    pinned, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai',
    repeatRule: null, position, revision: 1, createdAt: '2026-07-14T00:00:00.000Z',
    updatedAt: '2026-07-14T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
  }
}

const workSection: SectionDTO = { id: 'work-section', listId: 'work', name: '工作', position: 0 }
const lists: ListDTO[] = [
  { id: 'work', folderId: null, name: '工作任务', color: '#8b5e3c', icon: 'work', system: false, position: 0, itemCount: 2, viewType: 'board', contentType: 'task', smartVisibility: 'all' },
  { id: 'plan', folderId: null, name: '个人规划', color: '#ef4f91', icon: 'personal', system: false, position: 1, itemCount: 0, viewType: 'list', contentType: 'task', smartVisibility: 'all' }
]

describe('BoardView', () => {
  it('matches the TickTick board title identity for smart and regular lists', () => {
    const { container, rerender } = render(<BoardView title="工作任务" listId="work" loading={false} tasks={[]} lists={lists} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    expect(container.querySelector('[data-ticktick-workspace-glyph="board"]')).toBeInTheDocument()
    expect(container.querySelector('.board-list-header-identity')).toBeInTheDocument()

    rerender(<BoardView title="收集箱" listId="inbox" loading={false} tasks={[]} lists={[...lists, { ...lists[0], id: 'inbox', name: '收集箱', system: true }]} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    expect(container.querySelector('[data-ticktick-workspace-glyph="board"]')).toBeInTheDocument()
    expect(container.querySelector('.board-list-header-identity')).not.toBeInTheDocument()
  })

  it('renders a board due date as text without a calendar glyph', () => {
    const dueTask = { ...task('due', '无图标日期', 'none', 1), localDate: '2026-07-18', allDay: true }
    render(<BoardView title="收集箱" loading={false} tasks={[dueTask]} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    const card = screen.getByText('无图标日期').closest('.board-card')!
    expect(card.querySelector('.board-card-main > span > small')).toBeInTheDocument()
    expect(card.querySelector('.board-card-main > span > small svg')).not.toBeInTheDocument()
  })

  it('shows the originating list identity on smart board cards', () => {
    const dueTask = { ...task('smart-list', '智能视图事项', 'none', 1), localDate: dateKeyInTimeZone(new Date(), 'Asia/Shanghai'), allDay: true }
    render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} tasks={[dueTask]} lists={lists} timeZone="Asia/Shanghai" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    const card = screen.getByText('智能视图事项').closest('.board-card')!
    expect(card.querySelector('.board-card-list')).toHaveTextContent('工作任务')
    expect(card.querySelector('.board-card-list .list-semantic-icon')).toHaveAttribute('aria-hidden', 'true')
  })

  it('uses text-only inbox attribution on smart board cards', () => {
    const inbox = { ...lists[0], id: 'inbox', name: '收集箱', icon: 'inbox' as const, system: true }
    const dueTask = { ...task('smart-inbox', '收集箱事项', 'none', 1), listId: 'inbox', localDate: dateKeyInTimeZone(new Date(), 'Asia/Shanghai'), allDay: true }
    render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} tasks={[dueTask]} lists={[...lists, inbox]} timeZone="Asia/Shanghai" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    const source = screen.getByText('收集箱').closest('.board-card-list')!
    expect(source.querySelector('.list-semantic-icon')).toBeNull()
  })

  it('places the due date before the list attribution on board cards', () => {
    const dueTask = { ...task('board-meta-order', '看板元数据顺序', 'none', 1), localDate: '2026-07-18', allDay: true }
    const { container } = render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} tasks={[dueTask]} lists={lists} timeZone="Asia/Shanghai" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    const metadata = container.querySelector('.board-card-meta')!
    expect(metadata.children[0]).not.toHaveClass('board-card-list')
    expect(metadata.children[1]).toHaveTextContent('工作任务')
    expect(metadata.children[1]).toHaveClass('board-card-list')
  })

  it('marks only an overdue active due date red without changing its priority marker', () => {
    const timeZone = 'Asia/Shanghai'
    const yesterday = addCalendarDays(dateKeyInTimeZone(new Date(), timeZone), -1)
    const overdueTask = { ...task('overdue-date-style', '仅日期标红', 'high', 1), localDate: yesterday, allDay: true }

    render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} tasks={[overdueTask]} timeZone={timeZone} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    const card = screen.getByText('仅日期标红').closest('.board-card')!
    expect(card.querySelector('.board-card-date')).toHaveClass('overdue')
    expect(card.querySelector('.board-card-check')).toHaveClass('priority-high')
  })

  it('places smart today tasks into the overdue and today board columns', () => {
    const timeZone = 'Asia/Shanghai'
    const today = dateKeyInTimeZone(new Date(), timeZone)
    const yesterday = addCalendarDays(today, -1)
    render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} timeZone={timeZone} tasks={[
      { ...task('overdue', '已过期事项', 'none', 1), localDate: yesterday, allDay: true },
      { ...task('today', '今日事项', 'none', 2), localDate: today, allDay: true }
    ]} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    expect(screen.getByRole('heading', { name: '已过期', level: 2 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '今天', level: 2 })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '未分组', level: 2 })).not.toBeInTheDocument()
    expect(screen.getByText('已过期事项').closest('.board-column')?.querySelector('h2')?.textContent).toBe('已过期')
    expect(screen.getByText('今日事项').closest('.board-column')?.querySelector('h2')?.textContent).toBe('今天')
  })

  it('postpones only overdue today-board tasks from the overdue column header', async () => {
    const timeZone = 'Asia/Shanghai'
    const today = dateKeyInTimeZone(new Date(), timeZone)
    const overdue = { ...task('board-overdue', '看板过期事项', 'none', 1), localDate: addCalendarDays(today, -1), allDay: true }
    const current = { ...task('board-today', '看板今日事项', 'none', 2), localDate: today, allDay: true }
    const onUpdate = vi.fn().mockResolvedValue(undefined)

    render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} timeZone={timeZone} tasks={[overdue, current]} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={onUpdate} onRefresh={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '将全部过期任务顺延到今天' }))

    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith('board-overdue', expect.objectContaining({ allDay: true, localDate: today, startAt: null }), 1))
    expect(onUpdate).not.toHaveBeenCalledWith('board-today', expect.anything(), expect.anything())
  })

  it('hides the overdue postpone control when the today board has no active overdue task', () => {
    const timeZone = 'Asia/Shanghai'
    const today = dateKeyInTimeZone(new Date(), timeZone)
    render(<BoardView title="今天" scope={{ kind: 'smart', view: 'today' }} loading={false} timeZone={timeZone} tasks={[
      { ...task('board-current-only', '仅今日事项', 'none', 1), localDate: today, allDay: true }
    ]} onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

    expect(screen.getByRole('heading', { name: '已过期', level: 2 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '将全部过期任务顺延到今天' })).not.toBeInTheDocument()
  })

  it('groups all four priorities and sorts pinned tasks first', () => {
    render(<BoardView title="工作任务" loading={false} tasks={[
      task('pinned', '置顶高优先', 'high', 99, true), task('late', '普通高优先', 'high', 1),
      task('medium', '中优先', 'medium', 1), task('low', '低优先', 'low', 1)
    ]} groupMode="priority" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    expect(screen.getByRole('heading', { name: '高优先级' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '中优先级' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '低优先级' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '无优先级' })).not.toBeInTheDocument()
    const high = screen.getByRole('heading', { name: '高优先级' }).closest('.board-task-group')!
    expect([...high.querySelectorAll('.board-card-main strong')].map((node) => node.textContent)).toEqual(['置顶高优先', '普通高优先'])
    expect(screen.getByRole('heading', { name: '未分组' })).toBeInTheDocument()
  })

  it('opens the shared task actions menu from a card context click', () => {
    render(<BoardView title="工作任务" loading={false} tasks={[task('menu', '看板右键任务', 'high', 1)]} lists={[]} tags={[]} groupMode="none" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onRefresh={vi.fn()} onDuplicateTask={vi.fn()} />)

    fireEvent.contextMenu(screen.getByRole('button', { name: '看板右键任务' }))

    expect(screen.getByRole('menu', { name: '任务操作：看板右键任务' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '创建副本' })).toBeInTheDocument()
  })

  it('creates a task inside a board column with the matching group property', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    render(<BoardView title="工作任务" loading={false} tasks={[task('existing', '已有高优先', 'high', 1)]} groupMode="priority" onSelect={vi.fn()} onCreateTask={onCreateTask} onUpdate={vi.fn()} onRefresh={vi.fn()} />)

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
    render(<BoardView title="工作任务" loading={false} tasks={[task('existing', '已有高优先', 'high', 1)]} groupMode="priority" onSelect={vi.fn()} onCreateTask={onCreateTask} onUpdate={vi.fn()} onRefresh={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '在高优先级中添加任务' }))
    const input = screen.getByRole('textbox', { name: '在高优先级中添加任务' })
    fireEvent.change(input, { target: { value: '保留草稿' } })
    fireEvent.click(screen.getByRole('button', { name: '保存任务' }))
    await waitFor(() => expect(onCreateTask).toHaveBeenCalled())
    await waitFor(() => expect(input).not.toBeDisabled())
    expect(input).toHaveValue('保留草稿')
  })

  it('creates a persisted section from the board-only add control and inserts it at the requested position', async () => {
    const created: SectionDTO = { id: 'new-section', listId: 'work', name: '任务2', position: 1 }
    const onCreateSection = vi.fn(async () => created)
    const onReorderSections = vi.fn(async () => undefined)
    render(<BoardView title="工作任务" listId="work" loading={false} tasks={[]} lists={lists} sections={[workSection]} groupMode="custom" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onCreateSection={onCreateSection} onUpdateSection={vi.fn()} onMoveSection={vi.fn()} onRemoveSection={vi.fn()} onReorderSections={onReorderSections} onRefresh={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '添加分组' }))
    fireEvent.change(screen.getByRole('textbox', { name: '新分组名称' }), { target: { value: '任务2' } })
    fireEvent.click(screen.getByRole('button', { name: '保存分组' }))

    await waitFor(() => expect(onCreateSection).toHaveBeenCalledWith('任务2'))
    expect(onReorderSections).toHaveBeenCalledWith(['work-section', 'new-section'])
  })

  it('matches the section action flow for rename, adjacent insert, move-to-list, and delete', async () => {
    const onMoveSection = vi.fn(async () => undefined)
    const onUpdateSection = vi.fn(async () => undefined)
    const onRemoveSection = vi.fn(async () => undefined)
    render(<BoardView title="工作任务" listId="work" loading={false} tasks={[]} lists={lists} sections={[workSection]} groupMode="custom" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={onUpdateSection} onMoveSection={onMoveSection} onRemoveSection={onRemoveSection} onReorderSections={vi.fn()} onRefresh={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '分组操作：工作' }))
    expect(screen.getByRole('menu', { name: '分组操作：工作' }).parentElement).toBe(document.body)
    expect(screen.getByRole('menuitem', { name: '重命名' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '在左侧添加分组' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '在右侧添加分组' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '删除' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: '重命名' }))
    const rename = screen.getByRole('textbox', { name: '重命名分组：工作' })
    fireEvent.change(rename, { target: { value: '工作安排' } })
    fireEvent.keyDown(rename, { key: 'Enter' })
    await waitFor(() => expect(onUpdateSection).toHaveBeenCalledWith(workSection, '工作安排'))

    fireEvent.click(screen.getByRole('button', { name: '分组操作：工作' }))
    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: '移动到' }))
    expect(screen.getByRole('menu', { name: '移动分组：工作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitemradio', { name: '工作任务' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: '个人规划' }))
    await waitFor(() => expect(onMoveSection).toHaveBeenCalledWith(workSection, 'plan'))

    fireEvent.click(screen.getByRole('button', { name: '分组操作：工作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '删除' }))
    expect(screen.getByRole('alertdialog', { name: '删除分组' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '删除' }))
    await waitFor(() => expect(onRemoveSection).toHaveBeenCalledWith(workSection))
  })

  it.each([
    ['在左侧添加分组', ['new-section', 'work-section']],
    ['在右侧添加分组', ['work-section', 'new-section']]
  ])('inserts a section through %s at the matching column position', async (menuItem, expectedOrder) => {
    const created: SectionDTO = { id: 'new-section', listId: 'work', name: '任务2', position: 1 }
    const onCreateSection = vi.fn(async () => created)
    const onReorderSections = vi.fn(async () => undefined)
    render(<BoardView title="工作任务" listId="work" loading={false} tasks={[]} lists={lists} sections={[workSection]} groupMode="custom" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onCreateSection={onCreateSection} onUpdateSection={vi.fn()} onMoveSection={vi.fn()} onRemoveSection={vi.fn()} onReorderSections={onReorderSections} onRefresh={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: '分组操作：工作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: menuItem }))
    fireEvent.change(screen.getByRole('textbox', { name: '新分组名称' }), { target: { value: '任务2' } })
    fireEvent.click(screen.getByRole('button', { name: '保存分组' }))

    await waitFor(() => expect(onCreateSection).toHaveBeenCalledWith('任务2'))
    expect(onReorderSections).toHaveBeenCalledWith(expectedOrder)
  })

  it('portals the move submenu and flips it to the left at the right viewport edge', async () => {
    render(<BoardView title="工作任务" listId="work" loading={false} tasks={[]} lists={lists} sections={[workSection]} groupMode="custom" onSelect={vi.fn()} onCreateTask={vi.fn()} onUpdate={vi.fn()} onCreateSection={vi.fn()} onUpdateSection={vi.fn()} onMoveSection={vi.fn()} onRemoveSection={vi.fn()} onReorderSections={vi.fn()} onRefresh={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: '分组操作：工作' })
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === trigger) return { x: 940, y: 70, width: 28, height: 28, top: 70, right: 968, bottom: 98, left: 940, toJSON: () => ({}) } as DOMRect
      if (this.classList.contains('board-section-menu')) return { x: 828, y: 101, width: 164, height: 190, top: 101, right: 992, bottom: 291, left: 828, toJSON: () => ({}) } as DOMRect
      if (this.classList.contains('board-section-move-menu')) return { x: 0, y: 0, width: 202, height: 306, top: 0, right: 202, bottom: 306, left: 0, toJSON: () => ({}) } as DOMRect
      if (this.getAttribute('role') === 'menuitem' && this.textContent?.includes('移动到')) return { x: 828, y: 205, width: 164, height: 34, top: 205, right: 992, bottom: 239, left: 828, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, toJSON: () => ({}) } as DOMRect
    })
    const previousWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: '移动到' }))
    const submenu = screen.getByRole('menu', { name: '移动分组：工作' })
    expect(submenu.parentElement).toBe(document.body)
    await waitFor(() => expect(Number.parseFloat(submenu.style.left)).toBeLessThan(828))
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousWidth })
    rect.mockRestore()
  })
})
