import type { EntityKind, ID, TaskStatus } from '../shared/types'

export interface EntityRoute {
  view: 'inbox' | 'all' | 'completed' | 'trash'
  listId: ID | null
}

export function resolveEntityRoute(kind: EntityKind, entity: { status: TaskStatus; listId: ID }): EntityRoute {
  if (kind === 'task' && entity.status === 'completed') return { view: 'completed', listId: null }
  if (entity.status === 'deleted') return { view: 'trash', listId: null }
  if (entity.listId === 'inbox') return { view: 'inbox', listId: null }
  return { view: 'all', listId: entity.listId }
}
