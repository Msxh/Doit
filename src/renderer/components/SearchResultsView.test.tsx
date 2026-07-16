import { fireEvent, render, screen } from '@testing-library/react'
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
})
