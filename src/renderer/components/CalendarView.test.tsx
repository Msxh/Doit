import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DOCUMENT, type CalendarItemDTO, type CreateTaskInput, type ListDTO, type TagDTO, type TaskDTO } from '../../shared/types'
import CalendarView from './CalendarView'
import CalendarQuickCreate from './CalendarQuickCreate'
import CalendarViewDock from './CalendarViewDock'

const calendarMock = vi.hoisted(() => ({ props: null as any }))

vi.mock('@fullcalendar/react', () => ({
  default: (props: any) => {
    calendarMock.props = props
    return <><button type="button" onClick={() => props.eventClick({ event: { extendedProps: { taskId: 'task-1' } } })}>模拟日历事件</button><button type="button" onClick={() => props.eventClick({ event: { extendedProps: { taskId: 'task-1', occurrenceKey: null }, start: new Date('2026-09-06T09:00:00.000Z'), end: new Date('2026-09-06T10:00:00.000Z'), allDay: false }, jsEvent: { ctrlKey: true, metaKey: false, shiftKey: false } })}>模拟多选日历事件</button></>
  }
}))

vi.mock('@fullcalendar/interaction', () => ({
  default: {},
  Draggable: class { destroy() {} }
}))

const workList: ListDTO = { id: 'work', folderId: null, name: '工作', color: '#12AB34', icon: 'work', system: false, position: 0, itemCount: 2, viewType: 'list', contentType: 'task', smartVisibility: 'all' }
const unscheduledTask: TaskDTO = {
  id: 'unscheduled', listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title: '等待安排', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
}

const calendarItem: CalendarItemDTO = {
  kind: 'task', id: 'event-1', taskId: 'task-1', listId: 'work', occurrenceKey: null, title: '产品评审', start: '2026-09-06T09:00:00.000Z', end: '2026-09-06T10:00:00.000Z',
  allDay: false, priority: 'high', completed: false, listColor: '#12AB34', parentPath: []
}

const habitCalendarItem = {
  kind: 'habit' as const, id: 'habit:water:2026-09-06', habitId: 'water', title: '喝水', start: '2026-09-06T09:00:00.000Z', end: null,
  allDay: false as const, completed: false, color: '#8B72D9'
}

const duplicateTask: TaskDTO = {
  ...unscheduledTask, id: 'duplicate', title: '产品评审', startAt: '2026-09-06T09:00:00.000Z', dueAt: '2026-09-06T10:00:00.000Z', revision: 4
}

function renderCalendar(overrides: Partial<{ onSelectTask: (id: string) => void; onCreateTask: (input: CreateTaskInput) => Promise<void>; onError: (message: string) => void; onModalOpenChange: (open: boolean) => void; timeFormat: 'system' | '12h' | '24h'; initialShowLunar: boolean; initialShowHolidays: boolean; showWeekNumbers: boolean; tags: TagDTO[]; onShowLunarChange: (visible: boolean) => Promise<void>; onShowHolidaysChange: (visible: boolean) => Promise<void>; navigationPaneWidth: number; onNavigationPaneWidthChange: (width: number) => void }> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const props = {
    onSelectTask: vi.fn(),
    onCreateTask: vi.fn().mockResolvedValue(undefined),
    onError: vi.fn(),
    weekStartsOn: 1 as const,
    lists: [workList],
    ...overrides
  }
  render(<QueryClientProvider client={queryClient}><CalendarView {...props} /></QueryClientProvider>)
  return props
}

async function showInteractiveCalendar() {
  fireEvent.click(screen.getByRole('button', { name: '选择日历视图' }))
  fireEvent.click(screen.getByRole('option', { name: '周视图' }))
  await screen.findByRole('button', { name: '模拟日历事件' })
}

beforeEach(() => {
  calendarMock.props = null
  window.localStorage.removeItem('doit.calendar.active-view')
  Object.defineProperty(window, 'doit', {
    configurable: true,
    value: {
      calendar: {
        entries: vi.fn().mockResolvedValue({ ok: true, data: [calendarItem] }),
        range: vi.fn().mockResolvedValue({ ok: true, data: [calendarItem] }),
        updateOccurrence: vi.fn().mockResolvedValue({ ok: true, data: undefined })
      },
      tasks: {
        list: vi.fn().mockResolvedValue({ ok: true, data: [unscheduledTask] }),
        duplicate: vi.fn().mockResolvedValue({ ok: true, data: duplicateTask }),
        update: vi.fn().mockResolvedValue({ ok: true, data: { ...duplicateTask, title: '产品评审（副本）', revision: 5 } }),
        complete: vi.fn().mockResolvedValue({ ok: true, data: duplicateTask }),
        skipOccurrence: vi.fn().mockResolvedValue({ ok: true, data: undefined })
      }
    }
  })
})

describe('CalendarView', () => {
  it('uses the shared navigation divider when the calendar selector is visible', () => {
    const onNavigationPaneWidthChange = vi.fn()
    renderCalendar({ navigationPaneWidth: 244, onNavigationPaneWidthChange })

    const divider = screen.getByRole('separator', { name: '调整日历导航宽度' })
    const capturePointer = vi.fn()
    Object.defineProperty(divider, 'setPointerCapture', { configurable: true, value: capturePointer })
    fireEvent.pointerDown(divider, { button: 0, clientX: 294 })
    fireEvent.pointerMove(document, { clientX: 350 })
    fireEvent.pointerUp(document)
    expect(onNavigationPaneWidthChange).toHaveBeenLastCalledWith(300)
    expect(capturePointer).toHaveBeenCalled()

    fireEvent.keyDown(divider, { key: 'ArrowLeft' })
    expect(onNavigationPaneWidthChange).toHaveBeenLastCalledWith(232)
  })

  it('shows habits in the calendar and lets the source filter hide them', async () => {
    const entries = window.doit.calendar.entries as ReturnType<typeof vi.fn>
    entries.mockImplementation(async (_start, _end, options) => ({ ok: true, data: options?.habits === false ? [calendarItem] : [calendarItem, habitCalendarItem] }))
    const { onSelectTask } = renderCalendar()

    await waitFor(() => expect(entries).toHaveBeenCalled())
    expect(entries.mock.calls[0][2]).toMatchObject({ tasks: true, habits: true, focus: true })
    await showInteractiveCalendar()
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(2))
    expect(calendarMock.props.events[0]).toMatchObject({ id: 'event-1', title: '产品评审' })
    expect(calendarMock.props.events[1]).toMatchObject({ id: habitCalendarItem.id, title: '喝水', extendedProps: { kind: 'habit', taskId: null } })

    calendarMock.props.eventClick({ event: { extendedProps: calendarMock.props.events[1].extendedProps } })
    expect(onSelectTask).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '筛选日历清单' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '习惯' }))
    await waitFor(() => expect(entries).toHaveBeenLastCalledWith(expect.any(String), expect.any(String), expect.objectContaining({ habits: false })))
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(1))
  })

  it('filters calendar tasks by an explicit tag source and can return to all sources', async () => {
    const releaseTag: TagDTO = { id: 'release', name: '发布', color: '#3974F6', parentTagId: null, position: 0, pinned: false }
    const taggedItem: CalendarItemDTO = { ...calendarItem, title: '带发布标签', tagIds: [releaseTag.id] }
    const otherItem: CalendarItemDTO = { ...calendarItem, id: 'event-2', taskId: 'task-2', title: '未标记任务', tagIds: [] }
    const entries = window.doit.calendar.entries as ReturnType<typeof vi.fn>
    entries.mockResolvedValue({ ok: true, data: [taggedItem, otherItem] })
    renderCalendar({ tags: [releaseTag] })

    await showInteractiveCalendar()
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(2))
    fireEvent.click(screen.getByRole('checkbox', { name: '发布' }))
    await waitFor(() => expect(calendarMock.props.events).toEqual([expect.objectContaining({ title: '带发布标签' })]))
    fireEvent.click(screen.getByRole('radio', { name: '显示全部日历' }))
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(2))
  })

  it('renders the seven-view controls and keeps toolbar and dock selection synchronized', async () => {
    renderCalendar()
    expect(screen.getByRole('button', { name: '新建日历任务' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '选择日历视图' })).toHaveTextContent('月')
    expect(screen.getAllByRole('tab')).toHaveLength(7)
    expect(screen.getByRole('tab', { name: '日视图' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '周视图' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '月视图' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: '日视图' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '选择日历视图' })).toHaveTextContent('日'))
    expect(window.localStorage.getItem('doit.calendar.active-view')).toBe('day')

    fireEvent.click(screen.getByRole('tab', { name: '周视图' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '选择日历视图' })).toHaveTextContent('周'))
    expect(window.localStorage.getItem('doit.calendar.active-view')).toBe('week')

    fireEvent.click(screen.getByRole('tab', { name: '年视图' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '选择日历视图' })).toHaveTextContent('年'))
    expect(await screen.findByLabelText(/年日历$/)).toBeInTheDocument()
    expect(window.localStorage.getItem('doit.calendar.active-view')).toBe('year')
  })

  it('restores the selected calendar view after the calendar remounts', async () => {
    window.localStorage.setItem('doit.calendar.active-view', 'week')

    renderCalendar()

    expect(screen.getByRole('button', { name: '选择日历视图' })).toHaveTextContent('周')
    await screen.findByRole('button', { name: '模拟日历事件' })
    expect(calendarMock.props.initialView).toBe('timeGridWeek')
  })

  it('collapses and restores the calendar selector from the book button', async () => {
    renderCalendar()

    expect(screen.getByRole('complementary', { name: '日历导航' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '收起日历导航' }))
    expect(screen.queryByRole('complementary', { name: '日历导航' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '展开日历导航' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '展开日历导航' }))
    expect(screen.getByRole('complementary', { name: '日历导航' })).toBeInTheDocument()
  })

  it('loads the fixed month grid through one bounded calendar read', async () => {
    renderCalendar()

    const entries = window.doit.calendar.entries as ReturnType<typeof vi.fn>
    await waitFor(() => expect(entries).toHaveBeenCalledTimes(1))
    const [[start, end]] = entries.mock.calls
    const duration = Date.parse(end) - Date.parse(start)
    // The fixed grid contains the visible leading/trailing days, never the
    // former 15-month stream. A six-row month stays within 42 days.
    expect(duration).toBeGreaterThan(0)
    expect(duration).toBeLessThanOrEqual(42 * 86_400_000)
  })

  it('adapts list color and opens the selected task without routing', async () => {
    const onSelectTask = vi.fn()
    renderCalendar({ onSelectTask })
    await showInteractiveCalendar()
    await waitFor(() => expect(calendarMock.props.events[0].extendedProps.listColor).toBe('#12AB34'))
    expect(calendarMock.props.firstDay).toBe(1)
    expect(calendarMock.props.editable).toBe(true)
    expect(calendarMock.props.eventStartEditable).toBe(true)
    expect(calendarMock.props.eventDurationEditable).toBe(true)
    expect(calendarMock.props.eventResizableFromStart).toBe(true)
    expect(calendarMock.props.selectable).toBe(true)
    expect(calendarMock.props.selectMinDistance).toBe(4)
    expect(calendarMock.props.slotDuration).toBe('00:15:00')
    expect(calendarMock.props.snapDuration).toBe('00:15:00')
    expect(calendarMock.props.slotMinTime).toBe('00:00:00')
    expect(calendarMock.props.slotMaxTime).toBe('24:00:00')
    expect(calendarMock.props.weekNumberContent({ num: 29 })).toBe('W29')
    expect(calendarMock.props.events[0].classNames).toContain('calendar-priority-high')
    expect(calendarMock.props.events[0].classNames).toContain('calendar-task')
    const eventContent = render(calendarMock.props.eventContent({ event: { title: '产品评审', extendedProps: calendarMock.props.events[0].extendedProps }, timeText: '09:00' }))
    expect(screen.getByLabelText('高优先级')).toHaveClass('priority-high')
    expect(eventContent.container.querySelector('.calendar-entry-type-icon')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '模拟日历事件' }))
    expect(onSelectTask).toHaveBeenCalledWith('task-1')
  })

  it('applies persisted calendar display options and saves lunar and holiday toggles', async () => {
    const onShowLunarChange = vi.fn().mockResolvedValue(undefined)
    const onShowHolidaysChange = vi.fn().mockResolvedValue(undefined)
    renderCalendar({ timeFormat: '12h', initialShowLunar: false, initialShowHolidays: false, showWeekNumbers: true, onShowLunarChange, onShowHolidaysChange })
    await showInteractiveCalendar()
    expect(calendarMock.props.weekNumbers).toBe(true)
    expect(calendarMock.props.eventTimeFormat).toMatchObject({ hour12: true })
    expect(calendarMock.props.slotLabelFormat).toMatchObject({ hour12: true })

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    expect(screen.getByRole('dialog', { name: '日历显示设置' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '显示农历' }))
    await waitFor(() => expect(onShowLunarChange).toHaveBeenCalledWith(true))
    fireEvent.click(screen.getByRole('button', { name: '关闭日历显示设置' }))
    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '显示节假日调休' }))
    await waitFor(() => expect(onShowHolidaysChange).toHaveBeenCalledWith(true))
    render(calendarMock.props.dayCellContent({ date: new Date(2026, 5, 20, 12) }))
    expect(screen.getByText('休')).toBeInTheDocument()
  })

  it('applies the saved colour, style, and visibility preferences from display settings', async () => {
    const releaseTag: TagDTO = { id: 'release', name: '发布', color: '#C96D9A', parentTagId: null, position: 0, pinned: false }
    const completed = { ...calendarItem, id: 'event-completed', taskId: 'task-completed', title: '已完成任务', completed: true }
    const onCalendarSettingsChange = vi.fn().mockResolvedValue(undefined)
    const entries = window.doit.calendar.entries as ReturnType<typeof vi.fn>
    entries.mockResolvedValue({ ok: true, data: [{ ...calendarItem, tagIds: [releaseTag.id] }, completed] })
    renderCalendar({
      tags: [releaseTag],
      calendarSettings: { calendarColorMode: 'tag', calendarContentStyle: 'classic', calendarShowWeekends: false, calendarShowCompleted: false, calendarShowRepeating: true, calendarShowHabits: false, calendarShowFocusRecords: false },
      onCalendarSettingsChange
    } as any)

    await showInteractiveCalendar()
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(1))
    expect(calendarMock.props.events[0].extendedProps.displayColor).toBe('#C96D9A')
    expect(calendarMock.props.weekends).toBe(false)
    expect(document.querySelector('.calendar-view')).toHaveClass('calendar-content-style-classic')
    expect(entries).toHaveBeenLastCalledWith(expect.any(String), expect.any(String), expect.objectContaining({ habits: false, focus: false }))

    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '显示设置' }))
    fireEvent.click(screen.getByRole('button', { name: '颜色' }))
    fireEvent.click(screen.getByRole('combobox', { name: '选择任务显示方式' }))
    fireEvent.click(screen.getByRole('option', { name: '按优先级颜色' }))
    await waitFor(() => expect(onCalendarSettingsChange).toHaveBeenCalledWith({ calendarColorMode: 'priority' }))
  })

  it('uses the saved fixed habit colour from display settings', async () => {
    const entries = window.doit.calendar.entries as ReturnType<typeof vi.fn>
    entries.mockResolvedValue({ ok: true, data: [habitCalendarItem] })
    renderCalendar({
      calendarSettings: { calendarHabitColorMode: 'fixed', calendarHabitFixedColor: '#E58910' }
    } as any)

    await showInteractiveCalendar()
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(1))
    expect(calendarMock.props.events[0].extendedProps.displayColor).toBe('#E58910')
  })

  it('persists freely dragged and resized timed ranges', async () => {
    renderCalendar()
    await showInteractiveCalendar()
    const updateOccurrence = window.doit.calendar.updateOccurrence as ReturnType<typeof vi.fn>
    const event = {
      extendedProps: { taskId: 'task-1', occurrenceKey: null },
      start: new Date('2026-09-06T11:15:00.000Z'),
      end: new Date('2026-09-06T13:45:00.000Z'),
      allDay: false
    }
    await act(async () => calendarMock.props.eventDrop({ event, revert: vi.fn() }))
    await calendarMock.props.eventResize({ event, revert: vi.fn() })
    expect(updateOccurrence).toHaveBeenCalledTimes(2)
    expect(updateOccurrence).toHaveBeenLastCalledWith(expect.objectContaining({
      taskId: 'task-1',
      startAt: '2026-09-06T11:15:00.000Z',
      dueAt: '2026-09-06T13:45:00.000Z',
      allDay: false,
      scope: 'series'
    }))
  })

  it('persists task drops from the fixed month grid', async () => {
    renderCalendar()
    await screen.findByRole('button', { name: '模拟日历事件' })
    const event = {
      extendedProps: { taskId: 'task-1', occurrenceKey: null },
      start: new Date('2026-09-08T09:00:00.000Z'),
      end: new Date('2026-09-08T10:00:00.000Z'),
      allDay: false
    }
    await act(async () => calendarMock.props.eventDrop({ event, revert: vi.fn() }))

    await waitFor(() => expect(window.doit.calendar.updateOccurrence).toHaveBeenCalledWith(expect.objectContaining({
      taskId: 'task-1', startAt: '2026-09-08T09:00:00.000Z', dueAt: '2026-09-08T10:00:00.000Z', allDay: false, scope: 'series'
    })))
  })

  it('requires an explicit scope when moving a repeating occurrence', async () => {
    renderCalendar()
    await showInteractiveCalendar()
    const updateOccurrence = window.doit.calendar.updateOccurrence as ReturnType<typeof vi.fn>
    const event = {
      extendedProps: { taskId: 'task-1', occurrenceKey: '2026-09-06T09:00:00.000Z' },
      start: new Date('2026-09-07T11:15:00.000Z'),
      end: new Date('2026-09-07T12:45:00.000Z'),
      allDay: false
    }

    await act(async () => calendarMock.props.eventDrop({ event, revert: vi.fn() }))
    expect(await screen.findByRole('dialog', { name: '修改重复任务' })).toBeInTheDocument()
    expect(updateOccurrence).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '仅本次' }))
    await waitFor(() => expect(updateOccurrence).toHaveBeenLastCalledWith(expect.objectContaining({
      taskId: 'task-1',
      occurrenceKey: '2026-09-06T09:00:00.000Z',
      startAt: '2026-09-07T11:15:00.000Z',
      dueAt: '2026-09-07T12:45:00.000Z',
      scope: 'occurrence'
    })))

    await act(async () => calendarMock.props.eventDrop({ event, revert: vi.fn() }))
    fireEvent.click(await screen.findByRole('button', { name: '整个系列' }))
    await waitFor(() => expect(updateOccurrence).toHaveBeenLastCalledWith(expect.objectContaining({ scope: 'series' })))
  })

  it('duplicates selected calendar tasks through the lossless task duplicate API', async () => {
    renderCalendar()
    await showInteractiveCalendar()
    fireEvent.click(screen.getByRole('button', { name: '模拟多选日历事件' }))
    fireEvent.click(screen.getByRole('button', { name: '复制' }))
    await waitFor(() => expect(window.doit.tasks.duplicate).toHaveBeenCalledWith('task-1'))
    expect(window.doit.tasks.update).toHaveBeenCalledWith('duplicate', expect.objectContaining({
      title: '产品评审（副本）', startAt: '2026-09-06T09:00:00.000Z', dueAt: '2026-09-06T10:00:00.000Z', repeatRule: null
    }), 4)
  })

  it('opens a deterministic all-day draft from the toolbar', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(undefined)
    renderCalendar({ onCreateTask })
    fireEvent.click(screen.getByRole('button', { name: '新建日历任务' }))
    fireEvent.change(screen.getByRole('textbox', { name: '任务标题' }), { target: { value: '安排复盘' } })
    fireEvent.click(screen.getByRole('button', { name: '创建' }))
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: '安排复盘', allDay: true, startAt: null, dueAt: null })))
  })

  it('reports its local modal state to the app coordinator', async () => {
    const onModalOpenChange = vi.fn()
    renderCalendar({ onModalOpenChange })
    fireEvent.click(screen.getByRole('button', { name: '新建日历任务' }))
    await waitFor(() => expect(onModalOpenChange).toHaveBeenLastCalledWith(true))
    fireEvent.click(screen.getByRole('button', { name: '取消新建' }))
    await waitFor(() => expect(onModalOpenChange).toHaveBeenLastCalledWith(false))
  })

  it('filters calendar events by list from the title menu', async () => {
    renderCalendar()
    await showInteractiveCalendar()
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: '筛选日历清单' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '工作' }))
    await waitFor(() => expect(calendarMock.props.events).toHaveLength(0))
  })

  it('opens the arrange panel and schedules an undated task through external drop', async () => {
    renderCalendar()
    await showInteractiveCalendar()
    fireEvent.click(screen.getByRole('button', { name: '更多日历操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '安排任务' }))
    expect(await screen.findByText('等待安排')).toBeInTheDocument()
    expect(calendarMock.props.droppable).toBe(true)
    await calendarMock.props.eventReceive({
      event: { extendedProps: { taskId: 'unscheduled' }, start: new Date('2026-09-06T09:00:00.000Z'), end: new Date('2026-09-06T10:00:00.000Z'), allDay: false, remove: vi.fn() },
      revert: vi.fn()
    })
    expect(window.doit.calendar.updateOccurrence).toHaveBeenCalledWith(expect.objectContaining({ taskId: 'unscheduled', scope: 'series', allDay: false }))
  })
})

describe('CalendarViewDock', () => {
  it('switches views with Arrow, Home, and End keys', () => {
    const onChange = vi.fn()
    const { rerender } = render(<CalendarViewDock activeView="month" onChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('tab', { name: '月视图' }), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('week')
    rerender(<CalendarViewDock activeView="week" onChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('tab', { name: '周视图' }), { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith('twoWeek')
    fireEvent.keyDown(screen.getByRole('tab', { name: '周视图' }), { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith('year')
  })
})

describe('CalendarQuickCreate', () => {
  it('labels a one-day exclusive all-day selection as a single day', () => {
    render(<CalendarQuickCreate draft={{ allDay: true, localDate: '2026-09-06', startAt: new Date(2026, 8, 6).toISOString(), dueAt: new Date(2026, 8, 7).toISOString() }} onSubmit={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('2026-09-06 · 全天')).toBeInTheDocument()
    expect(screen.queryByText(/跨日全天/)).not.toBeInTheDocument()
  })

  it('retains the title when creation fails', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('无法保存'))
    render(<CalendarQuickCreate draft={{ allDay: true, localDate: '2026-09-06', startAt: null, dueAt: null }} onSubmit={onSubmit} onCancel={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: '任务标题' })
    fireEvent.change(input, { target: { value: '保留的标题' } })
    fireEvent.click(screen.getByRole('button', { name: '创建' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('无法保存')
    expect(input).toHaveValue('保留的标题')
  })

  it('traps focus and closes on Escape', () => {
    const onCancel = vi.fn()
    render(<CalendarQuickCreate draft={{ allDay: true, localDate: '2026-09-06', startAt: null, dueAt: null }} onSubmit={vi.fn()} onCancel={onCancel} />)
    const dialog = screen.getByRole('dialog', { name: '新建任务' })
    const close = screen.getByRole('button', { name: '取消新建' })
    const create = screen.getByRole('button', { name: '创建' })
    fireEvent.change(screen.getByRole('textbox', { name: '任务标题' }), { target: { value: '测试任务' } })
    create.focus()
    fireEvent.keyDown(create, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(close, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledOnce()
  })
})
