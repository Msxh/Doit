import type { ID, ListContentType, ListViewType, ViewId } from '../shared/types'

const SUPPORTED_VIEWS = new Set<ViewId>(['inbox', 'today', 'tomorrow', 'next7', 'all'])

export function shouldShowCompletedSection(view: ViewId, listView: ListViewType, contentType: ListContentType): boolean {
  return listView === 'list' && contentType !== 'note' && SUPPORTED_VIEWS.has(view)
}

export function taskListQueryKey(view: ViewId, listId: ID | null, includeCompleted: boolean) {
  return ['tasks', view, listId, includeCompleted] as const
}
