// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createListSchema, updateListSchema } from './listSchemas'

const base = {
  name: '工作任务',
  folderId: null,
  color: '#3974F6',
  icon: 'work' as const,
  viewType: 'list' as const,
  contentType: 'task' as const,
  smartVisibility: 'all' as const
}

describe('list schemas', () => {
  it('accepts a complete task list configuration', () => {
    expect(createListSchema.parse(base)).toEqual(base)
  })

  it('rejects note lists with task-only presentation settings', () => {
    expect(() => createListSchema.parse({ ...base, contentType: 'note', viewType: 'board' })).toThrow()
    expect(() => createListSchema.parse({ ...base, contentType: 'note', smartVisibility: 'list-only' })).toThrow()
  })

  it('rejects an invalid partial update when the conflict is present in the patch', () => {
    expect(() => updateListSchema.parse({ contentType: 'note', smartVisibility: 'list-only' })).toThrow()
  })

  it('rejects unknown and system-only custom icons', () => {
    expect(() => createListSchema.parse({ ...base, icon: 'unknown' })).toThrow()
    expect(() => createListSchema.parse({ ...base, icon: 'inbox' })).toThrow()
    expect(updateListSchema.parse({ icon: 'personal' })).toEqual({ icon: 'personal' })
  })
})
