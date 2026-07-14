import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarItemDTO, CreateTaskInput } from '../../shared/types'
import CalendarView from './CalendarView'
import CalendarQuickCreate from './CalendarQuickCreate'
import CalendarViewDock from './CalendarViewDock'

const calendarMock = vi.hoisted(() => ({ props: null as any }))

vi.mock('@fullcalendar/react', () => ({
  default: (props: any) => {
    calendarMock.props = props
    return <button type="button" onClick={() => props.eventClick({ event: { extendedProps: { taskId: 'task-1' } } })}>模拟日历事件</button>
  }
}))

const calendarItem: CalendarItemDTO = {
  id: 'event-1', taskId: 'task-1', occurrenceKey: null, title: '产品评审', start: '2026-09-06T09:00:00.000Z', end: '2026-09-06T10:00:00.000Z',
  allDay: false, priority: 'high', completed: false, listColor: '#12AB34'
}

function renderCalendar(overrides: Partial<{ onSelectTask: (id: string) => void; onCreateTask: (input: CreateTaskInput) => Promise<void>; onError: (message: string) => void; onModalOpenChange: (open: boolean) => void }> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const props = {
    onSelectTask: vi.fn(),
    onCreateTask: vi.fn().mockResolvedValue(undefined),
    onError: vi.fn(),
    weekStartsOn: 1 as const,
    ...overrides
  }
  render(<QueryClientProvider client={queryClient}><CalendarView {...props} /></QueryClientProvider>)
  return props
}

beforeEach(() => {
  calendarMock.props = null
  Object.defineProperty(window, 'doit', {
    configurable: true,
    value: {
      calendar: {
        range: vi.fn().mockResolvedValue({ ok: true, data: [calendarItem] }),
        updateOccurrence: vi.fn().mockResolvedValue({ ok: true, data: undefined })
      }
    }
  })
})

describe('CalendarView', () => {
  it('renders the seven-view controls and keeps toolbar and dock selection synchronized', async () => {
    renderCalendar()
    expect(screen.getByRole('button', { name: '新建日历任务' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '选择日历视图' })).toHaveValue('month')
    expect(screen.getAllByRole('tab')).toHaveLength(7)

    fireEvent.click(screen.getByRole('tab', { name: '年视图' }))
    await waitFor(() => expect(screen.getByRole('combobox', { name: '选择日历视图' })).toHaveValue('year'))
    expect(await screen.findByLabelText(/年日历$/)).toBeInTheDocument()
  })

  it('adapts list color and opens the selected task without routing', async () => {
    const onSelectTask = vi.fn()
    renderCalendar({ onSelectTask })
    await screen.findByRole('button', { name: '模拟日历事件' })
    await waitFor(() => expect(calendarMock.props.events[0].extendedProps.listColor).toBe('#12AB34'))
    expect(calendarMock.props.firstDay).toBe(1)
    expect(calendarMock.props.events[0].classNames).toContain('calendar-priority-high')
    render(calendarMock.props.eventContent({ event: { title: '产品评审', extendedProps: calendarMock.props.events[0].extendedProps }, timeText: '09:00' }))
    expect(screen.getByLabelText('高优先级')).toHaveClass('priority-high')
    fireEvent.click(screen.getByRole('button', { name: '模拟日历事件' }))
    expect(onSelectTask).toHaveBeenCalledWith('task-1')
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
    create.removeAttribute('disabled')
    create.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(close).toHaveFocus()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledOnce()
  })
})
