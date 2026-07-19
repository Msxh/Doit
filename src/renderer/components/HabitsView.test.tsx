import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HabitDTO } from '../../shared/types'
import HabitsView, { HabitCheckInDialog, habitDetailCheckInRange } from './HabitsView'

const habit: HabitDTO = {
  id: 'read', name: '阅读', encouragement: '翻开一页', icon: '📖', color: '#5B8FF9', section: 'evening',
  frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2020-01-01', endDate: null }, checkInMode: 'manual', targetAmount: 20, unit: '分钟',
  reminderTimes: ['21:00'], showInToday: true, showInNext7: true, logsEnabled: true, checkedStyle: 'check', position: 1, archivedAt: null,
  createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z'
}

function renderView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onError = vi.fn()
  render(<QueryClientProvider client={queryClient}><HabitsView onError={onError} /></QueryClientProvider>)
  return { onError }
}

async function chooseHabitOption(label: string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  fireEvent.click(await screen.findByRole('option', { name: option }))
}

beforeEach(() => {
  Object.defineProperty(window, 'doit', { configurable: true, value: {
    habits: {
      list: vi.fn().mockResolvedValue({ ok: true, data: [habit] }),
      create: vi.fn().mockResolvedValue({ ok: true, data: habit }),
      update: vi.fn().mockResolvedValue({ ok: true, data: habit }),
      archive: vi.fn().mockResolvedValue({ ok: true, data: habit }),
      restore: vi.fn().mockResolvedValue({ ok: true, data: habit }),
      remove: vi.fn().mockResolvedValue({ ok: true, data: undefined }),
      stats: vi.fn().mockResolvedValue({ ok: true, data: { completedDays: 0, currentStreak: 0, bestStreak: 0, totalAmount: 0, checkIns: [] } })
    },
    habitCheckIns: {
      list: vi.fn().mockResolvedValue({ ok: true, data: [] }),
      set: vi.fn().mockResolvedValue({ ok: true, data: { id: 'check', habitId: habit.id, localDate: '2026-07-16', amount: 20, completed: true, mood: 'great', note: '状态不错', createdAt: '', updatedAt: '' } }),
      remove: vi.fn().mockResolvedValue({ ok: true, data: undefined })
    }
  } })
})

describe('HabitsView', () => {
  it('keeps the natural-week check-in range intact across a new year', () => {
    expect(habitDetailCheckInRange('2026-01-01', '2027-01-01', '2026-01-03')).toEqual({ start: '2025-12-29', end: '2027-01-01' })
    expect(habitDetailCheckInRange('2025-01-01', '2026-01-01', '2026-01-03')).toEqual({ start: '2025-01-01', end: '2026-01-04' })
  })

  it('shows total check-in quantity instead of a year-limited completion count', async () => {
    vi.mocked(window.doit.habits.stats).mockResolvedValue({ ok: true, data: { completedDays: 2, currentStreak: 3, bestStreak: 8, totalAmount: 126, checkIns: [] } })
    renderView()

    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '选择阅读' }))
    await waitFor(() => expect(screen.getByText('累计量').parentElement).toHaveTextContent('126 分钟'))
    expect(screen.queryByText('总打卡')).not.toBeInTheDocument()
  })

  it('matches TickTick’s habit title scope picker and switches to archived habits', async () => {
    renderView()

    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '习惯范围' }))
    expect(screen.getByRole('menu', { name: '习惯范围' })).toBeInTheDocument()
    expect(screen.getByRole('menuitemradio', { name: '坚持中' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: '已归档' }))

    await waitFor(() => expect(window.doit.habits.list).toHaveBeenLastCalledWith(true))
    expect(screen.queryByRole('menu', { name: '习惯范围' })).not.toBeInTheDocument()
  })

  it('uses the TickTick week strip and empty workspace when no habits exist', async () => {
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [] })
    renderView()

    expect(await screen.findByTestId('ticktick-habit-empty')).toBeInTheDocument()
    expect(screen.getByText('你这一天没有习惯')).toBeInTheDocument()
    expect(screen.getByLabelText('习惯周视图')).toHaveTextContent('周一')
    const current = new Date()
    const monday = new Date(current)
    monday.setDate(current.getDate() - ((current.getDay() + 6) % 7))
    fireEvent.click(screen.getByRole('button', { name: `周一 ${monday.getDate()}日` }))
    expect(screen.getByTestId('ticktick-habit-empty')).toHaveTextContent(`${monday.getMonth() + 1}月${monday.getDate()}日`)
    expect(screen.queryByText('今日习惯')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '新习惯' }))
    expect(screen.getByRole('dialog', { name: '添加习惯' })).toBeInTheDocument()
  })

  it('does not mistake a failed habits query for an empty workspace', async () => {
    vi.mocked(window.doit.habits.list)
      .mockResolvedValueOnce({ ok: false, error: { code: 'DATABASE_ERROR', message: '数据库暂不可用' } })
      .mockResolvedValueOnce({ ok: true, data: [habit] })
    renderView()

    expect(await screen.findByRole('alert')).toHaveTextContent('习惯读取失败')
    expect(screen.queryByText('从一个小习惯开始')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新习惯' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新习惯' })).toBeEnabled()
  })

  it('matches the TickTick add-habit fields and persists a bounded schedule', async () => {
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '新习惯' }))
    expect(screen.getByRole('dialog', { name: '添加习惯' })).toBeInTheDocument()
    expect(screen.getByLabelText('频率')).toBeInTheDocument()
    expect(screen.getByLabelText('目标')).toBeInTheDocument()
    expect(screen.getByLabelText('开始日期')).toBeInTheDocument()
    expect(screen.getByLabelText('坚持天数')).toBeInTheDocument()
    expect(screen.getByLabelText('所属分组')).toBeInTheDocument()
    expect(screen.getByText('自动弹出打卡日志')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('习惯名称'), { target: { value: '运动' } })
    fireEvent.change(screen.getByLabelText('开始日期'), { target: { value: '2026-07-16' } })
    await chooseHabitOption('坚持天数', '截止日期')
    fireEvent.change(screen.getByLabelText('截止日期'), { target: { value: '2026-08-16' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(window.doit.habits.create).toHaveBeenCalledWith(expect.objectContaining({ name: '运动', frequency: expect.objectContaining({ startDate: '2026-07-16', endDate: '2026-08-16' }) })))
  }, 10_000)

  it('preserves multi-code-point emoji used as habit icons', async () => {
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '新习惯' }))
    fireEvent.change(screen.getByLabelText('习惯名称'), { target: { value: '跑步' } })
    fireEvent.change(screen.getByLabelText('图标'), { target: { value: '🏃🏽‍♀️' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(window.doit.habits.create).toHaveBeenCalledWith(expect.objectContaining({ icon: '🏃🏽‍♀️' })))
  }, 10_000)

  it('creates an interval habit anchored to its start date', async () => {
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '新习惯' }))
    fireEvent.change(screen.getByLabelText('习惯名称'), { target: { value: '每三天整理' } })
    await chooseHabitOption('频率', '按时间间隔')
    fireEvent.change(screen.getByLabelText('时间间隔天数'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('开始日期'), { target: { value: '2026-07-17' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(window.doit.habits.create).toHaveBeenCalledWith(expect.objectContaining({
      frequency: expect.objectContaining({ type: 'interval', intervalDays: 3, startDate: '2026-07-17' })
    })))
  }, 10_000)

  it('adds a visible start-date anchor when a legacy habit changes to interval', async () => {
    const legacyHabit = { ...habit, frequency: { type: 'daily' as const, target: 1, daysOfWeek: [], endDate: null } }
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [legacyHabit] })
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '选择阅读' }))
    fireEvent.click(screen.getByRole('button', { name: '编辑习惯' }))
    await chooseHabitOption('频率', '按时间间隔')
    const startDate = (screen.getByLabelText('开始日期') as HTMLInputElement).value
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(window.doit.habits.update).toHaveBeenCalledWith(legacyHabit.id, expect.objectContaining({
      frequency: expect.objectContaining({ type: 'interval', intervalDays: 2, startDate })
    })))
  }, 10_000)

  it('records quantity, journal, and mood in one check-in flow', async () => {
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '打卡 阅读' }))
    fireEvent.change(screen.getByLabelText(/^记录数量/), { target: { value: '30' } })
    fireEvent.change(screen.getByLabelText('打卡日志'), { target: { value: '状态不错' } })
    fireEvent.click(screen.getByRole('button', { name: /很好/ }))
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(window.doit.habitCheckIns.set).toHaveBeenCalledWith('read', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 30, '状态不错', 'great'))
  }, 10_000)

  it('opens a check-in from the selected habit’s right-side calendar date', async () => {
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '选择阅读' }))
    const current = new Date()
    const localDate = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`

    fireEvent.click(screen.getByRole('button', { name: `打卡日期 ${localDate}` }))
    const dialog = await screen.findByRole('dialog', { name: '打卡 阅读' })
    expect(dialog).toHaveTextContent(localDate)
    fireEvent.change(screen.getByLabelText(/^记录数量/), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(window.doit.habitCheckIns.set).toHaveBeenCalledWith('read', localDate, 25, '', null))
  }, 10_000)

  it('keeps the right-side calendar date selection scoped to the selected habit', async () => {
    const secondHabit: HabitDTO = { ...habit, id: 'stretch', name: '拉伸', section: 'morning' }
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [habit, secondHabit] })
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '选择阅读' }))

    const current = new Date()
    const previous = new Date(current)
    previous.setDate(current.getDate() - 1)
    const todayDate = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`
    const previousDate = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}-${String(previous.getDate()).padStart(2, '0')}`

    fireEvent.click(screen.getByRole('button', { name: `打卡日期 ${previousDate}` }))
    fireEvent.click(await screen.findByRole('button', { name: '取消' }))
    expect(screen.getByRole('button', { name: `打卡日期 ${previousDate}` })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: '选择拉伸' }))
    await waitFor(() => expect(screen.getByRole('button', { name: `打卡日期 ${previousDate}` })).toHaveAttribute('aria-pressed', 'false'))
    expect(screen.getByRole('button', { name: `打卡日期 ${todayDate}` })).toHaveAttribute('aria-pressed', 'true')
  }, 10_000)

  it('keeps the default habit workspace detail blank until a habit is selected', async () => {
    renderView()
    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })

    expect(screen.queryByText('月打卡')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '选择阅读' }))
    expect(await screen.findByText('月打卡')).toBeInTheDocument()
  })

  it('blocks duplicate check-ins and closing while a save is pending', async () => {
    let resolveSave!: () => void
    const onClose = vi.fn()
    const onSave = vi.fn(() => new Promise<void>((resolve) => { resolveSave = resolve }))
    render(<HabitCheckInDialog
      target={{ habit, localDate: '2026-07-16', existing: null }}
      onClose={onClose}
      onSave={onSave}
    />)
    const dialog = screen.getByRole('dialog', { name: '打卡 阅读' })

    fireEvent.submit(dialog)
    fireEvent.submit(dialog)

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(dialog).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('button', { name: '保存中…' })).toBeDisabled()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => resolveSave())
    await waitFor(() => expect(dialog).toHaveAttribute('aria-busy', 'false'))
  })

  it('increments auto check-ins by one instead of jumping to the target amount', async () => {
    const autoHabit: HabitDTO = { ...habit, checkInMode: 'auto', targetAmount: 5, unit: '杯', logsEnabled: false }
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [autoHabit] })
    renderView()

    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    fireEvent.click(screen.getByRole('button', { name: '打卡 阅读' }))
    await waitFor(() => expect(window.doit.habitCheckIns.set).toHaveBeenCalledWith(
      'read', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 1, '', null
    ))
    expect(screen.queryByRole('dialog', { name: '打卡 阅读' })).not.toBeInTheDocument()
  }, 10_000)

  it('uses a flat TickTick-style habit row and keeps the selected completion style', async () => {
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [{ ...habit, checkedStyle: 'icon' }] })
    vi.mocked(window.doit.habitCheckIns.list).mockResolvedValue({ ok: true, data: [{ id: 'check', habitId: habit.id, localDate: '2026-07-16', amount: 20, completed: true, mood: null, note: '', createdAt: '', updatedAt: '' }] })
    renderView()

    const check = await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    expect(screen.queryByText('晚上')).not.toBeInTheDocument()
    expect(screen.getByLabelText('累计打卡 0天')).toBeInTheDocument()
    expect(screen.getByLabelText('当前连续 0天')).toBeInTheDocument()
    await waitFor(() => expect(check).toHaveTextContent('📖'))
  }, 10_000)

  it('only shows habits scheduled for the selected date in the habit list', async () => {
    const tomorrowWeekday = (new Date().getDay() + 1) % 7
    const unscheduledToday: HabitDTO = {
      ...habit,
      id: 'weekend-only',
      name: '休息日拉伸',
      frequency: { type: 'specific-days', target: 1, daysOfWeek: [tomorrowWeekday], startDate: '2020-01-01', endDate: null }
    }
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [habit, unscheduledToday] })
    renderView()

    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    const current = new Date()
    expect(screen.getByText(`${current.getMonth() + 1}月${current.getDate()}日`)).toBeInTheDocument()
    expect(screen.queryByText('休息日拉伸')).not.toBeInTheDocument()
  })

  it('filters the flat habit list when a date is selected from the week strip', async () => {
    const current = new Date()
    const monday = new Date(current)
    monday.setDate(current.getDate() - ((current.getDay() + 6) % 7))
    const selected = new Date(monday)
    selected.setDate(monday.getDate() + (current.getDay() === 1 ? 1 : 0))
    const selectedKey = `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}`
    const selectedDayHabit: HabitDTO = {
      ...habit,
      id: 'selected-day',
      name: '周内拉伸',
      frequency: { type: 'specific-days', target: 1, daysOfWeek: [selected.getDay()], startDate: '2020-01-01', endDate: null }
    }
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [habit, selectedDayHabit] })
    renderView()

    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    expect(screen.queryByText('周内拉伸')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: `本周打卡日期 ${selectedKey}` }))

    expect(await screen.findByText('周内拉伸')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `本周打卡日期 ${selectedKey}` })).toHaveAttribute('aria-pressed', 'true')
  })

  it('does not show habits opted out of the today workspace', async () => {
    const hiddenFromToday: HabitDTO = { ...habit, id: 'hidden-today', name: '仅在最近七天显示', showInToday: false }
    vi.mocked(window.doit.habits.list).mockResolvedValue({ ok: true, data: [habit, hiddenFromToday] })
    renderView()

    await screen.findByRole('button', { name: '打卡 阅读' }, { timeout: 5_000 })
    expect(screen.queryByText('仅在最近七天显示')).not.toBeInTheDocument()
  })
})
