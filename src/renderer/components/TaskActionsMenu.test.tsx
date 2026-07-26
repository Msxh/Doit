import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { addCalendarDays, dateKeyInTimeZone } from '../../shared/zonedDate'
import TaskActionsMenu, { taskMenuDateSummary } from './TaskActionsMenu'

vi.mock('./FloatingMenu', () => ({ default: ({ label, role = 'menu', children }: { label: string; role?: 'menu' | 'dialog'; children: React.ReactNode }) => <div role={role} aria-label={label}>{children}</div> }))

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
    task: { ...task, ...overrides }, anchor: document.createElement('button'), lists, tags: [{ id: 'tag-1', name: '重点', color: '#FF0000', parentTagId: null, position: 0, pinned: false }, { id: 'tag-2', name: '本周', color: '#00AA00', parentTagId: null, position: 1, pinned: false }], weekStartsOn: 1 as const, timeZone: 'Asia/Shanghai', focusMinutes: 25,
    onClose: vi.fn(), onUpdate: vi.fn(async () => undefined), onComplete: vi.fn(async () => undefined), onAbandon: vi.fn(async () => undefined), onRestore: vi.fn(async () => undefined), onRemove: vi.fn(async () => undefined), onOpenSubtask: vi.fn(),
    onStartFocus: vi.fn(async () => undefined), onDuplicate: vi.fn(async () => undefined), onCopyLink: vi.fn(async () => undefined), onOpenStickyNote: vi.fn(async () => undefined), onConvertToNote: vi.fn(async () => undefined)
  }
}

describe('TaskActionsMenu', () => {
  it('formats a scheduled day using the task time zone', () => {
    const now = new Date('2026-07-17T04:00:00.000Z')
    expect(taskMenuDateSummary({ localDate: '2026-07-18', dueAt: null, startAt: null }, 'Asia/Shanghai', now)).toBe('明天')
    expect(taskMenuDateSummary({ localDate: '2027-01-02', dueAt: null, startAt: null }, 'Asia/Shanghai', now)).toBe('2027年1月2日')
  })

  it('keeps the menu date header as a utility label instead of repeating the task date', () => {
    const tomorrow = addCalendarDays(dateKeyInTimeZone(new Date(), 'Asia/Shanghai'), 1)
    render(<TaskActionsMenu {...props({ localDate: tomorrow, allDay: true })} />)
    expect(screen.getByText('日期')).toBeInTheDocument()
    expect(screen.queryByText('明天')).not.toBeInTheDocument()
  })

  it('sends an in-app scheduled date and colored priority patches', async () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)
    expect(screen.getByRole('menuitem', { name: '下周' })).toHaveTextContent('7')
    fireEvent.click(screen.getByRole('menuitem', { name: '选择任务日期' }))
    const schedule = screen.getByRole('dialog', { name: '日期与时间' })
    fireEvent.click(within(schedule).getByRole('button', { name: '今天' }))
    fireEvent.click(within(schedule).getByRole('button', { name: '确定' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith(expect.objectContaining({ allDay: true, localDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), startAt: null })))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '高优先级' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ priority: 'high' }))
  })

  it('shows the fifth date icon only for scheduled tasks and clears the whole schedule', async () => {
    const undated = props()
    const { rerender } = render(<TaskActionsMenu {...undated} />)
    expect(screen.queryByRole('menuitem', { name: '清除日期' })).not.toBeInTheDocument()

    const scheduled = props({ localDate: '2026-08-20', allDay: true })
    rerender(<TaskActionsMenu {...scheduled} />)
    fireEvent.click(screen.getByRole('menuitem', { name: '清除日期' }))
    await waitFor(() => expect(scheduled.onUpdate).toHaveBeenCalledWith({ startAt: null, dueAt: null, localDate: null, allDay: false }))
  })

  it('keeps overdue postponement in the group header instead of duplicating it in the action menu', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-19T02:00:00.000Z'))
    try {
      const overdue = props({ localDate: '2026-07-18', allDay: true })
      render(<TaskActionsMenu {...overdue} />)
      expect(screen.queryByRole('menuitem', { name: '顺延到今天' })).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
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

  it('filters note lists and saves a searched multi-tag draft as one snapshot', async () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)
    fireEvent.click(screen.getByRole('menuitem', { name: /移动到/ }))
    expect(screen.getByRole('menuitem', { name: '工作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '工作' })).toHaveAttribute('aria-current', 'true')
    expect(screen.queryByRole('menuitem', { name: '资料' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('搜索移动目标'), { target: { value: '不存在' } })
    expect(screen.queryByRole('menuitem', { name: '工作' })).not.toBeInTheDocument()
    expect(screen.getByText('没有匹配的清单')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /标签/ }))
    expect(screen.getByRole('checkbox', { name: /重点/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('checkbox', { name: /本周/ }))
    expect(value.onUpdate).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('搜索标签'), { target: { value: '本周' } })
    expect(screen.queryByRole('checkbox', { name: /重点/ })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /本周/ })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ tags: ['tag-1', 'tag-2'] }))
  })

  it('leaves completion to the task-row checkbox instead of duplicating it in the action menu', () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)

    expect(screen.queryByRole('menuitem', { name: '完成' })).not.toBeInTheDocument()
    expect(value.onComplete).not.toHaveBeenCalled()
  })

  it('creates and selects a missing tag from the picker before saving the task', async () => {
    const value = props()
    const created = { id: 'tag-3', name: '临时', color: '#3974F6', parentTagId: null, position: 2, pinned: false }
    const onCreateTag = vi.fn(async () => created)
    render(<TaskActionsMenu {...value} onCreateTag={onCreateTag} />)

    fireEvent.click(screen.getByRole('menuitem', { name: '标签' }))
    fireEvent.change(screen.getByRole('textbox', { name: '搜索标签' }), { target: { value: '临时' } })
    fireEvent.click(screen.getByRole('button', { name: '新建标签“临时”' }))

    await waitFor(() => expect(onCreateTag).toHaveBeenCalledWith('临时'))
    expect(screen.getByRole('checkbox', { name: '临时' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ tags: ['tag-1', 'tag-3'] }))
  })

  it('keeps child tags visually nested beneath their parent in the picker', () => {
    const value = props()
    const tags = [
      { id: 'parent', name: '工作', color: '#3974F6', parentTagId: null, position: 0, pinned: false },
      { id: 'child', name: '紧急', color: '#F97316', parentTagId: 'parent', position: 0, pinned: false }
    ]
    render(<TaskActionsMenu {...value} tags={tags} />)

    fireEvent.click(screen.getByRole('menuitem', { name: '标签' }))

    expect(screen.getByRole('checkbox', { name: '工作' })).not.toHaveStyle({ paddingLeft: '24px' })
    expect(screen.getByRole('checkbox', { name: '紧急' })).toHaveStyle({ paddingLeft: '24px' })
  })

  it('opens TickTick-style cascading pickers when their parent rows are hovered or clicked', () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)

    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: /移动到/ }))
    expect(screen.getByRole('menu', { name: '移动任务到清单' })).toBeInTheDocument()

    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: /标签/ }))
    expect(screen.getByRole('dialog', { name: '设置任务标签' })).toBeInTheDocument()

    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: /开始专注/ }))
    expect(screen.getByRole('menu', { name: '选择专注模式' })).toBeInTheDocument()
  })

  it('moves into a target list section without dropping the section choice', async () => {
    const value = props({ sectionId: 'section-current' })
    const onRelocate = vi.fn(async () => undefined)
    const onLoadSections = vi.fn(async (listId: string) => listId === 'work' ? [
      { id: 'section-current', listId: 'work', name: '进行中', position: 0 },
      { id: 'section-next', listId: 'work', name: '下一步', position: 1 }
    ] : [])
    render(<TaskActionsMenu {...value} onRelocate={onRelocate} onLoadSections={onLoadSections} />)
    fireEvent.click(screen.getByRole('menuitem', { name: /移动到/ }))

    const targetList = screen.getByRole('menuitem', { name: '工作' })
    await waitFor(() => expect(targetList).toHaveAttribute('aria-haspopup', 'menu'))
    fireEvent.click(targetList)
    const sectionMenu = screen.getByRole('menu', { name: '移动到工作栏目' })
    expect(within(sectionMenu).getByRole('menuitem', { name: '进行中' })).toHaveAttribute('aria-current', 'true')
    fireEvent.click(within(sectionMenu).getByRole('menuitem', { name: '下一步' }))

    await waitFor(() => expect(onRelocate).toHaveBeenCalledWith({ listId: 'work', sectionId: 'section-next', parentTaskId: null }))
  })

  it('opens a list section branch when the pointer rests on the list row', async () => {
    const value = props()
    const onLoadSections = vi.fn(async (listId: string) => listId === 'work' ? [
      { id: 'section-todo', listId: 'work', name: '待规划', position: 0 }
    ] : [])
    render(<TaskActionsMenu {...value} onLoadSections={onLoadSections} />)

    fireEvent.pointerEnter(screen.getByRole('menuitem', { name: /移动到/ }))
    const targetList = await screen.findByRole('menuitem', { name: '工作' })
    await waitFor(() => expect(targetList).toHaveAttribute('aria-haspopup', 'menu'))
    fireEvent.pointerEnter(targetList)

    expect(screen.getByRole('menu', { name: '移动到工作栏目' })).toBeInTheDocument()
  })

  it('cancels a tag draft without mutating the task or closing the parent menu', () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)
    fireEvent.click(screen.getByRole('menuitem', { name: /标签/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /本周/ }))
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(value.onUpdate).not.toHaveBeenCalled()
    expect(value.onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('menu', { name: '任务操作：发布版本' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: '设置任务标签' })).not.toBeInTheDocument()
  })

  it('removes an assigned tag from the picker header before saving', async () => {
    const value = props()
    render(<TaskActionsMenu {...value} />)

    fireEvent.click(screen.getByRole('menuitem', { name: /标签/ }))
    fireEvent.click(screen.getByRole('button', { name: '移除标签：重点' }))

    expect(screen.getByRole('checkbox', { name: /重点/ })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ tags: [] }))
  })

  it('sets an estimated pomodoro count using the configured focus duration', async () => {
    const value = props()
    render(<TaskActionsMenu {...value} focusMinutes={30} />)
    fireEvent.click(screen.getByRole('menuitem', { name: /开始专注/ }))
    expect(screen.getByRole('menuitem', { name: '开始番茄专注' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '开始正计时' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: '预计番茄 / 时长' }))
    expect(screen.getByRole('combobox', { name: '预计专注类型' })).toHaveTextContent('预计番茄')
    fireEvent.change(screen.getByLabelText('预计番茄数量'), { target: { value: '2' } })
    expect(value.onUpdate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '确定' }))
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith({ estimatedFocusMinutes: 60 }))
  })

  it('skips the current occurrence of an active repeating task', async () => {
    const value = props({
      allDay: true,
      localDate: '2026-03-08',
      dueAt: '2026-03-09T03:59:59.999Z',
      timezone: 'America/New_York',
      repeatRule: { rrule: 'FREQ=DAILY;INTERVAL=1', mode: 'scheduled' }
    })
    const onSkipOccurrence = vi.fn(async () => undefined)
    render(<TaskActionsMenu {...value} onSkipOccurrence={onSkipOccurrence} />)
    fireEvent.click(screen.getByRole('menuitem', { name: '跳过本次' }))
    await waitFor(() => expect(onSkipOccurrence).toHaveBeenCalledWith('2026-03-08T05:00:00.000Z'))
  })

  it('preserves a non-pomodoro estimate as minutes and cancels without saving', () => {
    const value = props({ estimatedFocusMinutes: 45 })
    render(<TaskActionsMenu {...value} focusMinutes={25} />)
    fireEvent.click(screen.getByRole('menuitem', { name: /开始专注/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: '预计番茄 / 时长' }))
    expect(screen.getByRole('combobox', { name: '预计专注类型' })).toHaveTextContent('预计时长')
    expect(screen.getByLabelText('预计时长分钟')).toHaveValue(45)
    fireEvent.click(screen.getByRole('combobox', { name: '预计专注类型' }))
    fireEvent.click(screen.getByRole('option', { name: '预计番茄' }))
    expect(screen.getByLabelText('预计番茄数量')).toHaveValue(2)
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(value.onUpdate).not.toHaveBeenCalled()
    expect(screen.getByRole('menuitem', { name: '预计番茄 / 时长' })).toBeInTheDocument()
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
    const confirm = vi.spyOn(window, 'confirm')
    render(<TaskActionsMenu {...value} />)
    for (const name of ['添加子任务', '置顶', '放弃', '移动到', '标签', '开始专注', '创建副本', '复制链接', '打开便签', '转换为笔记', '删除']) {
      expect(screen.getByRole('menuitem', { name: new RegExp(name) })).toBeInTheDocument()
    }
    expect(screen.queryByRole('menuitem', { name: '完成' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /开始专注/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: '开始番茄专注' }))
    await waitFor(() => expect(value.onStartFocus).toHaveBeenCalledWith('pomodoro'))
    fireEvent.click(screen.getByRole('menuitem', { name: '创建副本' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '复制链接' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '打开便签' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '转换为笔记' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '删除' }))
    await waitFor(() => {
      expect(value.onDuplicate).toHaveBeenCalledOnce()
      expect(value.onCopyLink).toHaveBeenCalledOnce()
      expect(value.onOpenStickyNote).toHaveBeenCalledOnce()
      expect(value.onConvertToNote).toHaveBeenCalledOnce()
      expect(value.onRemove).toHaveBeenCalledOnce()
    })
    expect(confirm).not.toHaveBeenCalled()
  })
})
