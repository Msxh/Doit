import { describe, expect, it } from 'vitest'
import type { ListDTO, TaskScope } from '../shared/types'
import { defaultTaskListIdForScope, resolveTaskCreationListId } from './taskCreationScope'

const folderScope: TaskScope = { kind: 'folder', folderId: 'folder-a' }
const taskList = makeList({ id: 'tasks', folderId: 'folder-a', contentType: 'task' })
const noteList = makeList({ id: 'notes', folderId: 'folder-a', contentType: 'note' })

describe('task creation scope', () => {
  it('uses the first task-compatible list inside a folder', () => {
    expect(defaultTaskListIdForScope(folderScope, [noteList, taskList])).toBe('tasks')
    expect(resolveTaskCreationListId(folderScope, [noteList, taskList])).toBe('tasks')
  })

  it('rejects an empty or note-only folder instead of falling back to the inbox', () => {
    expect(() => resolveTaskCreationListId(folderScope, [noteList])).toThrow('这个文件夹还没有任务清单')
    expect(() => resolveTaskCreationListId(folderScope, [])).toThrow('这个文件夹还没有任务清单')
  })

  it('keeps an explicitly selected destination list', () => {
    expect(resolveTaskCreationListId(folderScope, [], 'chosen-list')).toBe('chosen-list')
  })

  it('leaves smart-list creation unset so the configured default still applies', () => {
    expect(resolveTaskCreationListId({ kind: 'smart', view: 'today' }, [])).toBeUndefined()
  })
})

function makeList(overrides: Partial<ListDTO>): ListDTO {
  return {
    id: 'list',
    name: '清单',
    folderId: null,
    color: '#3974F6',
    icon: 'list',
    viewType: 'list',
    contentType: 'task',
    smartVisibility: 'all',
    position: 0,
    system: false,
    itemCount: 0,
    ...overrides
  }
}
