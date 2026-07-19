import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskScheduleValue } from './TaskSchedulePicker'
import TaskSchedulePicker from './TaskSchedulePicker'

const scheduled = (patch: Partial<TaskScheduleValue> = {}): TaskScheduleValue => ({
  startAt: null,
  dueAt: '2026-07-16T15:59:59.999Z',
  allDay: true,
  localDate: '2026-07-16',
  timezone: 'Asia/Shanghai',
  repeatRule: null,
  reminders: [],
  ...patch
})

async function chooseScheduleOption(label: string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  fireEvent.click(await screen.findByRole('option', { name: option }))
  await act(async () => { await new Promise<void>((resolve) => requestAnimationFrame(() => resolve())) })
}

describe('TaskSchedulePicker', () => {
  it('keeps clear inside the draft and confirms destructive metadata clearing', () => {
    const onApply = vi.fn()
    render(<TaskSchedulePicker value={scheduled({ repeatRule: { rrule: 'FREQ=DAILY;INTERVAL=1', mode: 'scheduled' }, reminders: [{ offsetMinutes: -10, triggerAt: null }] })} onApply={onApply} />)

    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    fireEvent.click(screen.getByRole('button', { name: '清除' }))
    expect(onApply).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('清除日期将同时清除提醒和重复')
    fireEvent.click(screen.getByRole('button', { name: '继续清除' }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '确定' }))

    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenCalledWith({
      startAt: null, dueAt: null, allDay: false, localDate: null,
      timezone: 'Asia/Shanghai', repeatRule: null, reminders: []
    })
  })

  it('commits multiple reminders and a completion-based weekly count rule atomically', async () => {
    const onApply = vi.fn()
    render(<TaskSchedulePicker value={scheduled()} weekStartsOn={1} onApply={onApply} />)

    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    fireEvent.click(screen.getByRole('button', { name: '提醒' }))
    fireEvent.click(screen.getByRole('button', { name: '提前 10 分钟' }))
    fireEvent.click(screen.getByRole('button', { name: '提前 30 分钟' }))
    fireEvent.click(screen.getByRole('button', { name: '重复' }))
    fireEvent.click(screen.getByRole('button', { name: '每周' }))
    fireEvent.change(screen.getByLabelText('重复间隔'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: '一' }))
    fireEvent.click(screen.getByRole('button', { name: '五' }))
    await chooseScheduleOption('重复方式', '完成重复')
    expect(screen.getByRole('dialog', { name: '日期与时间' })).toBeInTheDocument()
    await chooseScheduleOption('结束', '按次数结束')
    expect(screen.getByRole('dialog', { name: '日期与时间' })).toBeInTheDocument()
    fireEvent.change(screen.getByRole('spinbutton', { name: '重复次数' }), { target: { value: '3' } })
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '确定' }))

    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({
      reminders: [{ offsetMinutes: -10, triggerAt: null }, { offsetMinutes: -30, triggerAt: null }],
      repeatRule: { rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH,FR;COUNT=3', mode: 'completion' }
    }))
  })

  it('preserves advanced RRULE fields that are not represented by common controls', () => {
    const onApply = vi.fn()
    render(<TaskSchedulePicker value={scheduled({ repeatRule: { rrule: 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=31;COUNT=4', mode: 'scheduled' } })} onApply={onApply} />)

    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    fireEvent.click(screen.getByRole('button', { name: '确定' }))

    const rule = onApply.mock.calls[0][0].repeatRule
    expect(rule.mode).toBe('scheduled')
    expect(rule.rrule.split(';')).toEqual(expect.arrayContaining(['FREQ=MONTHLY', 'INTERVAL=1', 'BYMONTHDAY=31', 'COUNT=4']))
  })

  it('uses the selected clock convention in the task summary', () => {
    const start = new Date(2026, 6, 16, 13, 5).toISOString()
    const due = new Date(2026, 6, 16, 14, 10).toISOString()
    render(<TaskSchedulePicker value={scheduled({ startAt: start, dueAt: due, allDay: false, localDate: null })} timeFormat="12h" onApply={vi.fn()} />)
    expect(screen.getByRole('button', { name: /日期与时间/ })).toHaveAccessibleName(/01:05.*02:10/)
  })

  it('shows the task IANA timezone when the setting is enabled', () => {
    render(<TaskSchedulePicker value={scheduled({ timezone: 'America/New_York' })} showTimeZone onApply={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    expect(screen.getByText('America/New_York')).toBeInTheDocument()
  })
})
