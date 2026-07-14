import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { SearchTaskRow } from './SearchControls'

const task: TaskDTO = { id: 't', listId: 'inbox', title: '重点任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'high', pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1, createdAt: '', updatedAt: '', completedAt: null, deletedAt: null, tags: [], subtasks: [], reminders: [] }

describe('SearchTaskRow priority', () => {
  it('combines color class with a readable priority label', () => {
    render(<SearchTaskRow task={task} query="" onSelect={vi.fn()} onToggle={vi.fn()} />)
    expect(screen.getByRole('button', { name: /高优先级/ })).toHaveClass('priority-high')
  })
})
