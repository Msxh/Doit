import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FocusRecordDTO, FocusSessionDTO, HabitDTO, TaskDTO } from '../../shared/types'
import FocusView, { formatFocusSeconds } from './FocusView'

const record: FocusRecordDTO = {
  id: 'record-1', mode: 'pomodoro', linkedKind: null, linkedId: null, linkedTitle: null,
  startedAt: '2026-07-16T01:00:00.000Z', endedAt: '2026-07-16T01:25:00.000Z',
  durationSeconds: 1500, pomodoroCount: 1, note: '原笔记', createdAt: '2026-07-16T01:25:00.000Z'
}

const task = { id: 'task-1', title: '撰写报告', status: 'active' } as TaskDTO
const habit = { id: 'habit-1', name: '喝水', archivedAt: null } as HabitDTO

function renderView(onError = vi.fn(), tasks: TaskDTO[] = [], habits: HabitDTO[] = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><FocusView tasks={tasks} habits={habits} onError={onError} /></QueryClientProvider>)
  return onError
}

beforeEach(() => {
  Object.defineProperty(window, 'doit', { configurable: true, value: { focus: {
    current: vi.fn().mockResolvedValue({ ok: true, data: null }),
    records: vi.fn().mockResolvedValue({ ok: true, data: [record] }),
    stats: vi.fn().mockResolvedValue({ ok: true, data: { totalSeconds: 1500, sessionCount: 1, focusedDays: 1, daily: [], byEntity: [] } }),
    start: vi.fn(), pause: vi.fn(), resume: vi.fn(), finish: vi.fn(), cancel: vi.fn(),
    addRecord: vi.fn(), updateRecord: vi.fn().mockResolvedValue({ ok: true, data: { ...record, note: '新笔记' } }),
    removeRecord: vi.fn()
  } } })
})

describe('FocusView', () => {
  it('uses an hour segment for long stopwatch sessions', () => {
    expect(formatFocusSeconds(3661)).toBe('01:01:01')
  })

  it('queries every record in the current local calendar month', async () => {
    renderView()
    await waitFor(() => expect(window.doit.focus.records).toHaveBeenCalled())
    const [start, end] = vi.mocked(window.doit.focus.records).mock.calls[0]
    const startDate = new Date(start!)
    const endDate = new Date(end!)
    expect(startDate.getDate()).toBe(1)
    expect(startDate.getHours()).toBe(0)
    expect(endDate.getDate()).toBe(1)
    expect(endDate.getHours()).toBe(0)
    expect(endDate.getMonth()).toBe((startDate.getMonth() + 1) % 12)
  })

  it('does not start a competing session when current-session recovery fails', async () => {
    vi.mocked(window.doit.focus.current)
      .mockResolvedValueOnce({ ok: false, error: { code: 'DATABASE_ERROR', message: '数据库暂不可用' } })
      .mockResolvedValueOnce({ ok: true, data: null })
    renderView()

    expect(await screen.findByRole('alert')).toHaveTextContent('无法恢复当前计时')
    const start = screen.getByRole('button', { name: '开始' })
    expect(start).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(start).toBeEnabled())
    expect(window.doit.focus.current).toHaveBeenCalledTimes(2)
    expect(window.doit.focus.start).not.toHaveBeenCalled()
  })

  it('shows the configured duration before a pomodoro starts', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><FocusView tasks={[]} habits={[]} settings={{
      focusMinutes: 30, shortBreakMinutes: 7, longBreakMinutes: 20, longBreakEvery: 4,
      autoStartBreak: false, autoStartFocus: false, notificationSound: true,
      whiteNoise: 'none', whiteNoiseVolume: 35
    }} onError={vi.fn()} /></QueryClientProvider>)

    expect(document.querySelector('.focus-clock strong')).toHaveTextContent('30:00')
    fireEvent.click(screen.getByText('专注', { selector: 'summary' }))
    fireEvent.click(screen.getByRole('button', { name: '短休息' }))
    expect(document.querySelector('.focus-clock strong')).toHaveTextContent('07:00')
    fireEvent.click(screen.getByRole('tab', { name: '正计时' }))
    expect(document.querySelector('.focus-clock strong')).toHaveTextContent('00:00')
  })

  it('returns to a focus phase after a break ends before starting the next session', async () => {
    const completedBreak: FocusSessionDTO = {
      id: 'break-1', mode: 'pomodoro', phase: 'short-break', status: 'running',
      linkedKind: null, linkedId: null, linkedTitle: null, startedAt: '2026-07-16T01:00:00.000Z',
      pausedAt: null, pausedSeconds: 0, targetSeconds: 300, note: ''
    }
    let current: FocusSessionDTO | null = completedBreak
    window.doit.focus.current = vi.fn().mockImplementation(async () => ({ ok: true, data: current }))
    window.doit.focus.finish = vi.fn().mockImplementation(async () => {
      current = null
      return { ok: true, data: null }
    })
    window.doit.focus.start = vi.fn().mockResolvedValue({ ok: true, data: completedBreak })
    renderView()

    expect(await screen.findByText('短休息', { selector: '.focus-clock span' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '完成本轮' }))
    await waitFor(() => expect(screen.getByRole('button', { name: '开始' })).toBeInTheDocument())
    expect(document.querySelector('.focus-clock strong')).toHaveTextContent('25:00')
    expect(document.querySelector('.focus-clock span')).toHaveTextContent('专注')

    fireEvent.click(screen.getByRole('button', { name: '开始' }))
    await waitFor(() => expect(window.doit.focus.start).toHaveBeenCalledWith(expect.objectContaining({ mode: 'pomodoro', phase: 'focus' })))
  })

  it('edits the idle pomodoro duration from the clock itself', async () => {
    const onFocusMinutesChange = vi.fn().mockResolvedValue(undefined)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><FocusView tasks={[]} habits={[]} settings={{
      focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4,
      autoStartBreak: false, autoStartFocus: false, notificationSound: true,
      whiteNoise: 'none', whiteNoiseVolume: 35
    }} onError={vi.fn()} onFocusMinutesChange={onFocusMinutesChange} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '调整番茄专注时长' }))
    const editor = await screen.findByRole('dialog', { name: '调整番茄专注时长' })
    fireEvent.change(within(editor).getByLabelText('番茄专注分钟'), { target: { value: '45' } })
    fireEvent.click(within(editor).getByRole('button', { name: '确定' }))

    await waitFor(() => expect(onFocusMinutesChange).toHaveBeenCalledWith(45))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '调整番茄专注时长' })).not.toBeInTheDocument())
  })

  it('matches TickTick’s four focus actions and enters the flip-clock immersion mode', async () => {
    const onOpenSettings = vi.fn()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><FocusView tasks={[]} habits={[]} onError={vi.fn()} onOpenSettings={onOpenSettings} /></QueryClientProvider>)

    expect(screen.getByRole('button', { name: '添加常用专注' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '更多专注操作' }))
    expect(await screen.findByRole('menu', { name: '专注更多操作' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '沉浸模式' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Mini 模式' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '统计' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: '沉浸模式' }))
    const immersive = await screen.findByRole('dialog', { name: '沉浸模式' })
    expect(immersive).toHaveTextContent('25')
    expect(immersive).toHaveTextContent('00')
    expect(within(immersive).getByRole('button', { name: '开始' })).toHaveFocus()
    fireEvent.keyDown(immersive, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '沉浸模式' })).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: '更多专注操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mini 模式' }))
    expect(await screen.findByRole('dialog', { name: 'Mini 模式' })).toHaveTextContent('25:00')
    fireEvent.click(screen.getByRole('button', { name: '关闭 Mini 模式' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mini 模式' })).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: '更多专注操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '统计' }))
    const statistics = await screen.findByRole('dialog', { name: '专注统计' })
    expect(statistics).toHaveTextContent('累计专注时长')
    expect(within(statistics).getByRole('button', { name: '关闭专注统计' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: '关闭专注统计' }))

    fireEvent.click(screen.getByRole('button', { name: '更多专注操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '专注设置' }))
    expect(onOpenSettings).toHaveBeenCalledOnce()
  })

  it('shows the available daily trend and linked-entity ranking in statistics', async () => {
    vi.mocked(window.doit.focus.stats).mockResolvedValue({ ok: true, data: {
      totalSeconds: 10_800, sessionCount: 6, focusedDays: 3,
      daily: [{ date: '2026-07-14', seconds: 1_500, sessions: 1 }, { date: '2026-07-15', seconds: 3_600, sessions: 2 }],
      byEntity: [{ kind: 'task', id: 'task-1', title: '撰写报告', seconds: 5_100 }, { kind: 'habit', id: 'habit-1', title: '喝水', seconds: 1_800 }]
    } })
    renderView()

    fireEvent.click(screen.getByRole('button', { name: '更多专注操作' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: '统计' }))

    const statistics = await screen.findByRole('dialog', { name: '专注统计' })
    expect(within(statistics).getByRole('list', { name: '本月每日专注趋势' })).toHaveTextContent('14')
    expect(within(statistics).getByRole('list', { name: '专注关联排行' })).toHaveTextContent('撰写报告')
    expect(within(statistics).getByRole('list', { name: '专注关联排行' })).toHaveTextContent('喝水')
  })

  it('shows TickTick’s empty focus-record copy', async () => {
    window.doit.focus.records = vi.fn().mockResolvedValue({ ok: true, data: [] })
    renderView()

    expect(await screen.findByText('还没有专注记录')).toBeInTheDocument()
  })

  it('opens manual entry from the focus-record heading', async () => {
    renderView()

    fireEvent.click(screen.getByRole('button', { name: '添加专注记录' }))

    expect(await screen.findByRole('dialog', { name: '添加专注记录' })).toBeInTheDocument()
  })

  it('uses a TickTick-style calendar popover for manual focus times', async () => {
    renderView()
    fireEvent.click(screen.getByRole('button', { name: '添加专注记录' }))
    const dialog = await screen.findByRole('dialog', { name: '添加专注记录' })
    fireEvent.click(within(dialog).getByRole('button', { name: '开始时间选择器' }))
    const picker = await screen.findByRole('dialog', { name: '开始时间选择器' })
    expect(within(picker).getByRole('button', { name: '上个月' })).toBeInTheDocument()
    expect(within(picker).getByRole('button', { name: '下个月' })).toBeInTheDocument()
    fireEvent.change(within(picker).getByLabelText('开始时间时刻'), { target: { value: '9:15' } })
    fireEvent.click(within(picker).getByRole('button', { name: '确定' }))

    expect((within(dialog).getByLabelText('开始时间') as HTMLInputElement).value).toMatch(/T09:15$/)
  })

  it('exposes real tabs and edits an existing focus record', async () => {
    renderView()
    expect(screen.getByRole('tab', { name: '番茄计时' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '正计时' })).toHaveAttribute('aria-selected', 'false')
    fireEvent.click(await screen.findByRole('button', { name: '编辑专注记录：自由专注' }))
    const dialog = screen.getByRole('dialog', { name: '编辑专注记录' })
    fireEvent.change(within(dialog).getByLabelText('专注笔记'), { target: { value: '新笔记' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(window.doit.focus.updateRecord).toHaveBeenCalledWith('record-1', expect.objectContaining({ mode: 'pomodoro', durationSeconds: 1500, note: '新笔记' })))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑专注记录' })).not.toBeInTheDocument())
  })

  it('preserves exact timestamps and active duration when only record metadata changes', async () => {
    const pausedRecord: FocusRecordDTO = {
      ...record,
      startedAt: '2026-07-16T01:00:05.000Z',
      endedAt: '2026-07-16T01:30:05.000Z',
      durationSeconds: 1200
    }
    window.doit.focus.records = vi.fn().mockResolvedValue({ ok: true, data: [pausedRecord] })
    window.doit.focus.updateRecord = vi.fn().mockResolvedValue({ ok: true, data: { ...pausedRecord, note: '只改备注' } })
    renderView()

    fireEvent.click(await screen.findByRole('button', { name: '编辑专注记录：自由专注' }))
    const dialog = screen.getByRole('dialog', { name: '编辑专注记录' })
    fireEvent.change(within(dialog).getByLabelText('专注笔记'), { target: { value: '只改备注' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(window.doit.focus.updateRecord).toHaveBeenCalledWith('record-1', expect.objectContaining({
      startedAt: pausedRecord.startedAt,
      endedAt: pausedRecord.endedAt,
      durationSeconds: pausedRecord.durationSeconds,
      note: '只改备注'
    })))
  })

  it('keeps the record dialog open when the time range is invalid', async () => {
    renderView()
    fireEvent.click(await screen.findByRole('button', { name: '编辑专注记录：自由专注' }))
    const dialog = screen.getByRole('dialog', { name: '编辑专注记录' })
    fireEvent.change(within(dialog).getByLabelText('结束时间'), { target: { value: '2026-07-16T08:00' } })
    fireEvent.change(within(dialog).getByLabelText('开始时间'), { target: { value: '2026-07-16T09:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('结束时间必须晚于开始时间')
    expect(window.doit.focus.updateRecord).not.toHaveBeenCalled()
  })

  it('associates a manually added focus record with a task', async () => {
    window.doit.focus.addRecord = vi.fn().mockResolvedValue({ ok: true, data: { ...record, id: 'record-2', linkedKind: 'task', linkedId: task.id, linkedTitle: task.title } })
    renderView(vi.fn(), [task], [habit])
    fireEvent.click(screen.getByRole('button', { name: '添加专注记录' }))
    const dialog = screen.getByRole('dialog', { name: '添加专注记录' })
    expect(within(dialog).getByLabelText('开始时间')).toHaveValue('')
    expect(within(dialog).getByLabelText('结束时间')).toHaveValue('')
    expect(within(dialog).getByRole('combobox', { name: '类型' })).toHaveTextContent('番茄计时 · 0 个番茄')
    expect(within(dialog).getByLabelText('番茄个数')).toHaveValue(0)
    expect(within(dialog).getByRole('button', { name: '保存' })).toBeDisabled()
    fireEvent.click(within(dialog).getByRole('combobox', { name: '专注任务' }))
    fireEvent.click(screen.getByRole('option', { name: task.title }))
    fireEvent.change(within(dialog).getByLabelText('开始时间'), { target: { value: '2026-07-16T09:00' } })
    fireEvent.change(within(dialog).getByLabelText('结束时间'), { target: { value: '2026-07-16T09:25' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(window.doit.focus.addRecord).toHaveBeenCalledWith(expect.objectContaining({
      linkedKind: 'task', linkedId: task.id, linkedTitle: task.title
    })))
  })

  it('creates a TickTick-style common focus from the header action', async () => {
    const onFocusSettingsChange = vi.fn().mockResolvedValue(undefined)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><FocusView tasks={[]} habits={[]} settings={{
      focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4,
      autoStartBreak: false, autoStartFocus: false, notificationSound: true,
      whiteNoise: 'none', whiteNoiseVolume: 35, commonFocusPresets: []
    }} onError={vi.fn()} onFocusSettingsChange={onFocusSettingsChange} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '添加常用专注' }))
    const dialog = await screen.findByRole('dialog', { name: '添加常用专注' })
    expect(within(dialog).getByRole('button', { name: '保存' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('名称'), { target: { value: '深度阅读' } })
    fireEvent.change(within(dialog).getByLabelText('番茄计时分钟'), { target: { value: '40' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(onFocusSettingsChange).toHaveBeenCalledWith(expect.objectContaining({
      commonFocusPresets: [expect.objectContaining({ name: '深度阅读', icon: '🙂', mode: 'pomodoro', minutes: 40 })]
    })))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '添加常用专注' })).not.toBeInTheDocument())
  })

  it('stores the manual pomodoro count shown by TickTick', async () => {
    window.doit.focus.addRecord = vi.fn().mockResolvedValue({ ok: true, data: { ...record, id: 'record-3', pomodoroCount: 3 } })
    renderView()
    fireEvent.click(screen.getByRole('button', { name: '添加专注记录' }))
    const dialog = screen.getByRole('dialog', { name: '添加专注记录' })
    fireEvent.change(within(dialog).getByLabelText('开始时间'), { target: { value: '2026-07-16T09:00' } })
    fireEvent.change(within(dialog).getByLabelText('结束时间'), { target: { value: '2026-07-16T10:15' } })
    fireEvent.change(within(dialog).getByLabelText('番茄个数'), { target: { value: '3' } })
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))

    await waitFor(() => expect(window.doit.focus.addRecord).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'pomodoro', pomodoroCount: 3
    })))
  })

  it('blocks duplicate manual records and closing while a save is pending', async () => {
    let resolveAdd!: (value: { ok: true; data: FocusRecordDTO }) => void
    window.doit.focus.addRecord = vi.fn(() => new Promise<{ ok: true; data: FocusRecordDTO }>((resolve) => { resolveAdd = resolve }))
    renderView()
    fireEvent.click(screen.getByRole('button', { name: '添加专注记录' }))
    const dialog = screen.getByRole('dialog', { name: '添加专注记录' })
    fireEvent.change(within(dialog).getByLabelText('开始时间'), { target: { value: '2026-07-16T09:00' } })
    fireEvent.change(within(dialog).getByLabelText('结束时间'), { target: { value: '2026-07-16T09:25' } })

    fireEvent.submit(dialog)
    fireEvent.submit(dialog)

    expect(window.doit.focus.addRecord).toHaveBeenCalledTimes(1)
    expect(dialog).toHaveAttribute('aria-busy', 'true')
    expect(within(dialog).getByRole('button', { name: '保存中…' })).toBeDisabled()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: '添加专注记录' })).toBeInTheDocument()

    await act(async () => resolveAdd({ ok: true, data: record }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '添加专注记录' })).not.toBeInTheDocument())
  })

  it('preserves a historical association that is no longer in the active entity lists', async () => {
    const historical = { ...record, linkedKind: 'task' as const, linkedId: 'completed-task', linkedTitle: '已完成旧任务' }
    window.doit.focus.records = vi.fn().mockResolvedValue({ ok: true, data: [historical] })
    window.doit.focus.updateRecord = vi.fn().mockResolvedValue({ ok: true, data: historical })
    renderView()
    fireEvent.click(await screen.findByRole('button', { name: '编辑专注记录：已完成旧任务' }))
    const dialog = screen.getByRole('dialog', { name: '编辑专注记录' })
    expect(within(dialog).getByRole('combobox', { name: '专注任务' })).toHaveTextContent('已完成旧任务（历史）')
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(window.doit.focus.updateRecord).toHaveBeenCalledWith('record-1', expect.objectContaining({
      linkedKind: 'task', linkedId: 'completed-task', linkedTitle: '已完成旧任务'
    })))
  })

  it('keeps every monthly focus record accessible for editing', async () => {
    window.doit.focus.records = vi.fn().mockResolvedValue({ ok: true, data: Array.from({ length: 9 }, (_, index) => ({
      ...record, id: `record-${index + 1}`, linkedTitle: `会话 ${index + 1}`
    })) })
    renderView()

    expect(await screen.findByRole('button', { name: '编辑专注记录：会话 9' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /编辑专注记录/ })).toHaveLength(9)
  })
})
