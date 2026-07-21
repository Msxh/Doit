import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ListActivityPanel from './ListActivityPanel'

describe('ListActivityPanel', () => {
  it('groups activity by day and only links tasks that still exist', async () => {
    const occurredAt = new Date().toISOString()
    Object.defineProperty(window, 'doit', { configurable: true, value: { activities: { list: vi.fn(async () => ({ ok: true, data: { items: [
      { id: 'one', listId: 'inbox', taskId: 'task-one', taskTitle: '仍存在', taskExists: true, actorName: '我', action: 'created', occurredAt },
      { id: 'two', listId: 'inbox', taskId: 'task-two', taskTitle: '已永久删除', taskExists: false, actorName: '我', action: 'deleted', occurredAt }
    ], nextCursor: null } })) } } })
    const onOpenTask = vi.fn()
    render(<ListActivityPanel listId="inbox" timeZone="UTC" onClose={vi.fn()} onOpenTask={onOpenTask} />)

    expect(await screen.findByRole('heading', { name: '今天' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '仍存在' }))
    expect(onOpenTask).toHaveBeenCalledWith('task-one')
    expect(screen.queryByRole('button', { name: '已永久删除' })).not.toBeInTheDocument()
    expect(screen.getByText('已永久删除')).toBeVisible()
  })
})
