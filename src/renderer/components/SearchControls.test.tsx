import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { SearchTaskRow, TaskSearchFilters } from './SearchControls'

const task: TaskDTO = { id: 't', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '重点任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'high', pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1, createdAt: '', updatedAt: '', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [] }

describe('SearchTaskRow priority', () => {
  it('combines color class with a readable priority label', () => {
    render(<SearchTaskRow task={task} query="" onSelect={vi.fn()} onToggle={vi.fn()} />)
    expect(screen.getByRole('button', { name: /高优先级/ })).toHaveClass('priority-high')
  })

  it('exposes the abandoned status and labels its action as restore', () => {
    const onChange = vi.fn()
    const abandoned = { ...task, status: 'abandoned' as const, abandonedAt: '2026-07-16T10:00:00.000Z' }
    render(<><TaskSearchFilters query={{ kind: 'task' }} lists={[]} tags={[]} onChange={onChange} /><SearchTaskRow task={abandoned} query="" onSelect={vi.fn()} onToggle={vi.fn()} /></>)
    fireEvent.click(screen.getByRole('combobox', { name: '状态' }))
    expect(screen.getByRole('option', { name: '不会做' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('option', { name: '不会做' }))
    expect(onChange).toHaveBeenCalledWith({ kind: 'task', status: 'abandoned' })
    expect(screen.getByRole('button', { name: /恢复任务：重点任务/ })).toHaveClass('status-abandoned')
  })
})
