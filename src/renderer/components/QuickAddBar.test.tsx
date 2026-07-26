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
    fireEvent.click(screen.getByRole('combobox', { name: '截止时间' }))
    fireEvent.click(screen.getByRole('option', { name: '09:30' }))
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

  it('opens the property menu from the date arrow without opening the time picker', async () => {
    const onCreateTask = vi.fn(async () => undefined)
    render(<QuickAddBar contentType="task" focusSignal={0} lists={[{ id: 'work', folderId: null, name: '工作', color: '#4f7df3', icon: 'work', system: false, position: 1, itemCount: 0, viewType: 'list', contentType: 'task', smartVisibility: 'all' }]} onCreateTask={onCreateTask} onCreateNote={vi.fn()} />)
    fireEvent.focus(screen.getByLabelText('新任务标题'))
    fireEvent.click(screen.getByRole('button', { name: '更多新任务属性' }))

    expect(screen.getByRole('dialog', { name: '新任务属性' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: '日期与时间' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '高优先级' }))
    fireEvent.click(screen.getByRole('button', { name: '选择清单' }))
    fireEvent.click(screen.getByRole('button', { name: '工作' }))
    fireEvent.change(screen.getByLabelText('新任务标题'), { target: { value: '发布版本' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith(expect.objectContaining({ title: '发布版本', priority: 'high', listId: 'work' })))
  })

  it('selects a task template from the shared floating picker', async () => {
    Object.defineProperty(window, 'doit', { configurable: true, value: { templates: { list: vi.fn().mockResolvedValue({ ok: true, data: [{
      id: 'weekly-template', name: '周报模板', snapshot: { title: '整理周报' }, createdAt: '2026-07-20T00:00:00.000Z', updatedAt: '2026-07-20T00:00:00.000Z'
    }] }) } } })
    const onCreateFromTemplate = vi.fn(async () => undefined)
    render(<QuickAddBar contentType="task" focusSignal={0} onCreateTask={vi.fn()} onCreateFromTemplate={onCreateFromTemplate} onCreateNote={vi.fn()} />)
    fireEvent.focus(screen.getByLabelText('新任务标题'))

    const templatePicker = await screen.findByRole('combobox', { name: '任务模板' })
    fireEvent.click(templatePicker)
    fireEvent.click(screen.getByRole('option', { name: '周报模板' }))
    expect(templatePicker).toHaveTextContent('周报模板')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(onCreateFromTemplate).toHaveBeenCalledWith('weekly-template', {}))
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
