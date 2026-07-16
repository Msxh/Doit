import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import SearchResultsView from './SearchResultsView'

const task: TaskDTO = { id: 't', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '搜索命中', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'low', pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1, createdAt: '', updatedAt: '', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [] }

describe('SearchResultsView', () => {
  it('forwards a task hit so App can route it through openEntity', () => {
    const onSelect = vi.fn()
    render(<SearchResultsView query={{ kind: 'task', text: '命中' }} lists={[]} tags={[]} tasks={[task]} loading={false} error={false} onQueryChange={vi.fn()} onSelect={onSelect} onToggleCompletion={vi.fn()} onRetry={vi.fn()} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '打开任务：搜索命中' }))
    expect(onSelect).toHaveBeenCalledWith('t')
  })

  it('names saved filters inline and cancels without a native prompt', async () => {
    const onSaveFilter = vi.fn(async () => undefined)
    render(<SearchResultsView query={{ kind: 'task', text: '命中' }} lists={[]} tags={[]} tasks={[task]} loading={false} error={false} onQueryChange={vi.fn()} onSelect={vi.fn()} onToggleCompletion={vi.fn()} onRetry={vi.fn()} onClose={vi.fn()} onSaveFilter={onSaveFilter} />)
    fireEvent.click(screen.getByRole('button', { name: '保存过滤器' }))
    const input = screen.getByLabelText('过滤器名称')
    fireEvent.change(input, { target: { value: ' 重点任务 ' } })
    fireEvent.submit(input.closest('form')!)
    await waitFor(() => expect(onSaveFilter).toHaveBeenCalledWith('重点任务'))
    expect(screen.queryByLabelText('过滤器名称')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '保存过滤器' }))
    fireEvent.change(screen.getByLabelText('过滤器名称'), { target: { value: '不保存' } })
    fireEvent.keyDown(screen.getByLabelText('过滤器名称'), { key: 'Escape' })
    expect(screen.queryByLabelText('过滤器名称')).not.toBeInTheDocument()
    expect(onSaveFilter).toHaveBeenCalledOnce()
  })

  it('keeps a failed filter name available for retry', async () => {
    const onSaveFilter = vi.fn().mockRejectedValue(new Error('failed'))
    render(<SearchResultsView query={{ kind: 'task', text: '命中' }} lists={[]} tags={[]} tasks={[task]} loading={false} error={false} onQueryChange={vi.fn()} onSelect={vi.fn()} onToggleCompletion={vi.fn()} onRetry={vi.fn()} onClose={vi.fn()} onSaveFilter={onSaveFilter} />)
    fireEvent.click(screen.getByRole('button', { name: '保存过滤器' }))
    fireEvent.change(screen.getByLabelText('过滤器名称'), { target: { value: '待重试' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('保存过滤器失败'))
    expect(screen.getByLabelText('过滤器名称')).toHaveValue('待重试')
  })
})
