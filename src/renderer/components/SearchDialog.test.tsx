import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import SearchDialog from './SearchDialog'

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { tasks: [task], lists: [] }, isLoading: false, isError: false, refetch: vi.fn() }) }))
const task: TaskDTO = { id: 't', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '搜索任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'low', pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1, createdAt: '', updatedAt: '', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [] }

describe('SearchDialog', () => {
  it('uses Enter for full results and a row click for a precise entity hit', () => {
    const onOpenTask = vi.fn()
    render(<SearchDialog open lists={[]} tags={[]} initialQuery={{ kind: 'task', text: '搜索' }} onClose={vi.fn()} onOpenTask={onOpenTask} onOpenList={vi.fn()} />)
    fireEvent.keyDown(screen.getByLabelText('搜索关键词'), { key: 'Enter' })
    expect(onOpenTask).toHaveBeenCalledWith(expect.objectContaining({ kind: 'task', text: '搜索' }))
    fireEvent.click(screen.getByRole('button', { name: /搜索任务/ }))
    expect(onOpenTask).toHaveBeenCalledWith(expect.anything(), 't')
  })

  it('lists local commands and executes an explicit command query with Enter', () => {
    const onClose = vi.fn()
    const run = vi.fn()
    render(<SearchDialog open lists={[]} tags={[]} initialQuery={{ kind: 'task', text: '' }} onClose={onClose} onOpenTask={vi.fn()} onOpenList={vi.fn()} commands={[{
      id: 'settings', label: '打开设置', description: '调整外观和通用选项', keywords: ['偏好'], shortcut: 'Ctrl ,', run
    }]} />)
    expect(screen.getByRole('button', { name: /打开设置/ })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('搜索关键词'), { target: { value: '>偏好' } })
    fireEvent.keyDown(screen.getByLabelText('搜索关键词'), { key: 'Enter' })
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('matches TickTick search categories by opening a tag result from the 标签 tab', () => {
    const onOpenTag = vi.fn()
    render(<SearchDialog open lists={[]} tags={[{ id: 'tag-1', name: '重点', color: '#EF4444', parentTagId: null, position: 0, pinned: false }]} initialQuery={{ kind: 'task', text: '' }} onClose={vi.fn()} onOpenTask={vi.fn()} onOpenList={vi.fn()} onOpenTag={onOpenTag} />)
    fireEvent.click(screen.getByRole('button', { name: '标签' }))
    expect(screen.getByRole('button', { name: '搜索标签：重点' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '搜索标签：重点' }))
    expect(onOpenTag).toHaveBeenCalledWith('tag-1')
  })
})
