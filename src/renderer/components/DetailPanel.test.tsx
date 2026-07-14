import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, NoteDTO, TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import DetailPanel from './DetailPanel'

vi.mock('./RichTextEditor', () => ({ default: ({ label }: { label: string }) => <div aria-label={label} /> }))

const lists: ListDTO[] = [
  { id: 'inbox', folderId: null, name: '收集箱', color: '#3974F6', icon: 'inbox', system: true, position: 0, itemCount: 0, viewType: 'list', contentType: 'mixed', smartVisibility: 'all' },
  { id: 'tasks', folderId: null, name: '任务清单', color: '#3974F6', icon: 'list', system: false, position: 1, itemCount: 0, viewType: 'list', contentType: 'task', smartVisibility: 'all' },
  { id: 'notes', folderId: null, name: '笔记清单', color: '#35C97A', icon: 'list', system: false, position: 2, itemCount: 0, viewType: 'list', contentType: 'note', smartVisibility: 'all' }
]

const task: TaskDTO = {
  id: 'task', listId: 'inbox', title: '任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [], subtasks: [], reminders: []
}

const note: NoteDTO = {
  id: 'note', listId: 'inbox', title: '笔记', content: EMPTY_DOCUMENT, contentText: '', pinned: false, status: 'active', position: 1,
  revision: 1, createdAt: '2026-07-14', updatedAt: '2026-07-14', deletedAt: null, tags: []
}

const callbacks = {
  onClose: vi.fn(), onUpdateTask: vi.fn(), onUpdateNote: vi.fn(), onRemoveTask: vi.fn(), onRemoveNote: vi.fn(), onRestoreTask: vi.fn(), onRestoreNote: vi.fn()
}

describe('DetailPanel list compatibility', () => {
  it('disables note-only destinations for a task', () => {
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)
    expect(screen.getByRole('option', { name: '笔记清单（仅笔记）' })).toBeDisabled()
    expect(screen.getByRole('option', { name: '收集箱' })).not.toBeDisabled()
  })

  it('disables task-only destinations for a note', () => {
    render(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} />)
    expect(screen.getByRole('option', { name: '任务清单（仅任务）' })).toBeDisabled()
    expect(screen.getByRole('option', { name: '收集箱' })).not.toBeDisabled()
  })

  it('enforces completed and deleted task action matrices', () => {
    const { rerender } = render(<DetailPanel open task={{ ...task, status: 'completed' }} note={null} lists={lists} tags={[]} {...callbacks} />)
    expect(screen.getByLabelText('任务标题')).toBeDisabled()
    expect(screen.queryByLabelText('新子任务标题')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '恢复任务' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '移至回收站' })).toBeInTheDocument()
    rerender(<DetailPanel open task={{ ...task, status: 'deleted' }} note={null} lists={lists} tags={[]} {...callbacks} />)
    expect(screen.getAllByRole('button', { name: '恢复任务' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: '移至回收站' })).not.toBeInTheDocument()
  })

  it('synchronizes a refreshed note revision and title', async () => {
    const onUpdateNote = vi.fn(async (_id, _patch, revision) => ({ ...note, title: '外部标题', revision: revision + 1 }))
    const { rerender } = render(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} onUpdateNote={onUpdateNote} />)
    rerender(<DetailPanel open task={null} note={{ ...note, title: '外部标题', revision: 2 }} lists={lists} tags={[]} {...callbacks} onUpdateNote={onUpdateNote} />)
    expect(screen.getByLabelText('笔记标题')).toHaveValue('外部标题')
    fireEvent.change(screen.getByLabelText('笔记标题'), { target: { value: '继续编辑' } })
    fireEvent.blur(screen.getByLabelText('笔记标题'))
    await waitFor(() => expect(onUpdateNote).toHaveBeenCalledWith('note', { title: '继续编辑' }, 2))
  })

  it('queues complete local tag snapshots without dropping rapid choices', async () => {
    const onUpdateTask = vi.fn(async (_id, _patch, revision) => ({ ...task, revision: revision + 1 }))
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000' }, { id: 'b', name: '标签 B', color: '#00AA00' }]
    render(<DetailPanel open task={task} note={null} lists={lists} tags={tags} {...callbacks} onUpdateTask={onUpdateTask} />)
    fireEvent.click(screen.getByLabelText('标签 A'))
    fireEvent.click(screen.getByLabelText('标签 B'))
    await waitFor(() => expect(onUpdateTask).toHaveBeenLastCalledWith('task', { tags: ['a', 'b'] }, 2))
  })

  it('rolls task title, tags, subtasks and reminders back after a failed save', async () => {
    const onUpdateTask = vi.fn().mockRejectedValue(new Error('冲突'))
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000' }]
    const editableTask: TaskDTO = { ...task, subtasks: [{ id: 'subtask', taskId: 'task', title: '检查版本', completed: false, position: 1 }], reminders: [] }
    render(<DetailPanel open task={editableTask} note={null} lists={lists} tags={tags} {...callbacks} onUpdateTask={onUpdateTask} />)

    const title = screen.getByLabelText('任务标题')
    fireEvent.change(title, { target: { value: '未保存标题' } })
    fireEvent.blur(title)
    await waitFor(() => expect(title).toHaveValue('任务'))

    const tag = screen.getByLabelText('标签 A')
    fireEvent.click(tag)
    await waitFor(() => expect(tag).not.toBeChecked())

    const subtask = screen.getByLabelText('检查版本')
    fireEvent.click(subtask)
    await waitFor(() => expect(subtask).not.toBeChecked())

    fireEvent.click(screen.getByText('提醒'))
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    await waitFor(() => expect(screen.queryByLabelText('移除提前 10 分钟提醒')).not.toBeInTheDocument())
  })

  it('rolls note title and tags back after a failed save', async () => {
    const onUpdateNote = vi.fn().mockRejectedValue(new Error('冲突'))
    const taggedNote: NoteDTO = { ...note, tags: [] }
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000' }]
    render(<DetailPanel open task={null} note={taggedNote} lists={lists} tags={tags} {...callbacks} onUpdateNote={onUpdateNote} />)

    const title = screen.getByLabelText('笔记标题')
    fireEvent.change(title, { target: { value: '未保存笔记' } })
    fireEvent.blur(title)
    await waitFor(() => expect(title).toHaveValue('笔记'))
    const tag = screen.getByLabelText('标签 A')
    fireEvent.click(tag)
    await waitFor(() => expect(tag).not.toBeChecked())
  })
})
