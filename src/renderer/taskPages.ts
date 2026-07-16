import type { TaskDTO, TaskQuery } from '../shared/types'
import { unwrap } from './api'

const MAX_PAGE_SIZE = 10_000

export async function listTaskPages(
  fetchPage: (query: TaskQuery) => Promise<TaskDTO[]>,
  query: TaskQuery,
  pageSize = MAX_PAGE_SIZE
): Promise<TaskDTO[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) throw new RangeError('Invalid task page size')
  const result: TaskDTO[] = []
  const initialOffset = query.offset ?? 0
  for (let offset = initialOffset; ; offset += pageSize) {
    const page = await fetchPage({ ...query, limit: pageSize, offset })
    result.push(...page)
    if (page.length < pageSize) return result
  }
}

export function listAllTasks(query: TaskQuery): Promise<TaskDTO[]> {
  return listTaskPages(async (pageQuery) => unwrap(await window.doit.tasks.list(pageQuery)), query)
}
