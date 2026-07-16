import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DOCUMENT, type TaskDTO } from '../../shared/types'
import StickyTaskWindow from './StickyTaskWindow'

const source: TaskDTO = {
  id: 'task-1', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '电饭锅',
  description: EMPTY_DOCUMENT, descriptionText: '确认尺寸', status: 'active', priority: 'high', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: '2026-07-16', timezone: 'Asia/Shanghai', repeatRule: null,
  estimatedFocusMinutes: null, position: 0, revision: 1, createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z',
  completedAt: null, abandonedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [], attachments: []
}

const get = vi.fn()
const update = vi.fn()
const complete = vi.fn()
const restore = vi.fn()
const close = vi.fn()

function renderWindow() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}><StickyTaskWindow taskId="task-1" /></QueryClientProvider>)
}

describe('StickyTaskWindow', () => {
  beforeEach(() => {
    get.mockReset().mockResolvedValue({ ok: true, data: source })
    update.mockReset().mockImplementation(async (_id, patch) => ({ ok: true, data: { ...source, ...patch, revision: 2 } }))
    complete.mockReset().mockResolvedValue({ ok: true, data: { ...source, status: 'completed', revision: 2 } })
    restore.mockReset().mockResolvedValue({ ok: true, data: source })
    close.mockReset()
    Object.defineProperty(window, 'doit', { configurable: true, value: {
      tasks: { get, update, complete, restore },
      window: { minimize: vi.fn(), close },
      events: { onEntityChanged: vi.fn(() => vi.fn()) }
    } })
  })

  it('loads the task and saves title and description edits with the current revision', async () => {
    renderWindow()
    const title = await screen.findByRole('textbox', { name: '任务标题' })
    fireEvent.change(title, { target: { value: '买电饭锅' } })
    fireEvent.blur(title)
    await waitFor(() => expect(update).toHaveBeenCalledWith('task-1', { title: '买电饭锅' }, 1))

    const description = screen.getByRole('textbox', { name: '任务备注' })
    fireEvent.change(description, { target: { value: '容量 4L' } })
    fireEvent.blur(description)
    await waitFor(() => expect(update).toHaveBeenCalledWith('task-1', {
      description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '容量 4L' }] }] },
      descriptionText: '容量 4L'
    }, 2))
  })

  it('completes the task from the sticky window', async () => {
    renderWindow()
    const toggle = await screen.findByRole('button', { name: '完成任务' })
    fireEvent.click(toggle)
    await waitFor(() => expect(complete).toHaveBeenCalledWith('task-1', null, true))
    expect(await screen.findByRole('button', { name: '恢复任务' })).toHaveAttribute('aria-pressed', 'true')
  })
})
