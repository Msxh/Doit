import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import QuickAddBar from './QuickAddBar'

describe('QuickAddBar', () => {
  it('keeps the task composer compact until the title field is focused', () => {
    const { container } = render(<QuickAddBar contentType="task" focusSignal={0} onCreateTask={vi.fn()} onCreateNote={vi.fn()} />)
    const input = screen.getByLabelText('新任务标题')

    expect(input).toHaveAttribute('placeholder', '添加任务')
    expect(container.querySelector('.quick-add')).not.toHaveClass('is-editing')

    fireEvent.focus(input)

    expect(container.querySelector('.quick-add')).toHaveClass('is-editing')
  })

  it('submits a strict task list as a task', async () => {
    const onCreateTask = vi.fn(async () => undefined)
    render(<QuickAddBar contentType="task" focusSignal={0} onCreateTask={onCreateTask} onCreateNote={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('新任务标题'), { target: { value: '准备周报' } })
    fireEvent.keyDown(screen.getByLabelText('新任务标题'), { key: 'Enter' })
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith({ title: '准备周报' }))
  })

  it('defaults today tasks to the visible date and supports a due time', async () => {
    const onCreateTask = vi.fn(async () => undefined)
    render(<QuickAddBar contentType="task" focusSignal={0} defaultTaskDate="2026-07-15" onCreateTask={onCreateTask} onCreateNote={vi.fn()} />)
    fireEvent.focus(screen.getByLabelText('新任务标题'))
    fireEvent.click(screen.getByRole('button', { name: /日期与时间：7月15日/ }))
    fireEvent.click(screen.getByRole('button', { name: '时间' }))
    fireEvent.change(screen.getByLabelText('截止时间'), { target: { value: '09:30' } })
    fireEvent.click(screen.getByRole('button', { name: '确定' }))
    fireEvent.change(screen.getByLabelText('新任务标题'), { target: { value: '晨会' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith(expect.objectContaining({
      title: '晨会', allDay: false, localDate: null, dueAt: expect.any(String), timezone: expect.any(String)
    })))
  })

  it('creates a timed duration with independent start and end values', async () => {
    const onCreateTask = vi.fn(async () => undefined)
    render(<QuickAddBar contentType="task" focusSignal={0} defaultTaskDate="2026-07-15" onCreateTask={onCreateTask} onCreateNote={vi.fn()} />)
    fireEvent.focus(screen.getByLabelText('新任务标题'))
    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    fireEvent.click(screen.getByRole('tab', { name: '时间段' }))
    fireEvent.click(screen.getByRole('checkbox', { name: '全天' }))
    fireEvent.change(screen.getByLabelText('开始时间'), { target: { value: '09:00' } })
    fireEvent.change(screen.getByLabelText('结束时间'), { target: { value: '10:30' } })
    fireEvent.click(screen.getByRole('button', { name: '确定' }))
    fireEvent.change(screen.getByLabelText('新任务标题'), { target: { value: '评审' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith(expect.objectContaining({
      title: '评审', allDay: false, localDate: null, startAt: expect.any(String), dueAt: expect.any(String)
    })))
  })

  it('lets mixed lists switch kind and resets kind when content type changes', async () => {
    const onCreateNote = vi.fn(async () => undefined)
    const { rerender } = render(<QuickAddBar contentType="mixed" focusSignal={0} onCreateTask={vi.fn()} onCreateNote={onCreateNote} />)
    fireEvent.click(screen.getByRole('button', { name: '笔记' }))
    fireEvent.change(screen.getByLabelText('新笔记标题'), { target: { value: '灵感' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onCreateNote).toHaveBeenCalledWith('灵感'))

    rerender(<QuickAddBar contentType="task" focusSignal={1} onCreateTask={vi.fn()} onCreateNote={onCreateNote} />)
    expect(screen.getByLabelText('新任务标题')).toHaveFocus()
    expect(screen.queryByRole('button', { name: '笔记' })).not.toBeInTheDocument()
  })
})
