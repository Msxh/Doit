import { describe, expect, it, vi } from 'vitest'
import type { TaskDTO, TaskQuery } from '../shared/types'
import { listTaskPages } from './taskPages'

describe('task page loading', () => {
  it('loads every page without discarding an initial offset', async () => {
    const tasks = Array.from({ length: 7 }, (_, index) => ({ id: `task-${index}` }) as TaskDTO)
    const fetchPage = vi.fn(async (query: TaskQuery) => tasks.slice(query.offset ?? 0, (query.offset ?? 0) + (query.limit ?? 2)))
    await expect(listTaskPages(fetchPage, { offset: 1 }, 2)).resolves.toEqual(tasks.slice(1))
    expect(fetchPage.mock.calls.map(([query]) => query.offset)).toEqual([1, 3, 5, 7])
  })

  it('rejects page sizes outside the IPC contract', async () => {
    await expect(listTaskPages(async () => [], {}, 10_001)).rejects.toThrow(RangeError)
  })
})
