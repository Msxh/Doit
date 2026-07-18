import type { CreateTaskInput, ListDTO, TaskScope } from '../shared/types'

export function defaultTaskListIdForScope(scope: TaskScope, lists: ListDTO[]): string | undefined {
  if (scope.kind === 'list') return scope.listId
  if (scope.kind !== 'folder') return undefined
  return lists.find((list) => list.folderId === scope.folderId && list.contentType !== 'note')?.id
}

export function resolveTaskCreationListId(scope: TaskScope, lists: ListDTO[], requestedListId?: string | null): string | undefined {
  if (requestedListId) return requestedListId
  const scopedListId = defaultTaskListIdForScope(scope, lists)
  if (scope.kind === 'folder' && !scopedListId) {
    throw new Error('这个文件夹还没有任务清单，请先创建任务清单')
  }
  return scopedListId
}

export function resolveTaskCreationInput(scope: TaskScope, lists: ListDTO[], input: Pick<CreateTaskInput, 'listId' | 'tags'>): Pick<CreateTaskInput, 'listId' | 'tags'> {
  const tags = scope.kind === 'tag'
    ? [...new Set([...(input.tags ?? []), scope.tagId])]
    : input.tags
  return {
    listId: resolveTaskCreationListId(scope, lists, input.listId),
    ...(tags ? { tags } : {})
  }
}
