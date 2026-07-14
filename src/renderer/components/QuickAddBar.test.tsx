import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import QuickAddBar from './QuickAddBar'

describe('QuickAddBar', () => {
  it('submits a strict task list as a task', async () => {
    const onCreateTask = vi.fn(async () => undefined)
    render(<QuickAddBar contentType="task" focusSignal={0} onCreateTask={onCreateTask} onCreateNote={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('新任务标题'), { target: { value: '准备周报' } })
    fireEvent.keyDown(screen.getByLabelText('新任务标题'), { key: 'Enter' })
    await waitFor(() => expect(onCreateTask).toHaveBeenCalledWith('准备周报'))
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
