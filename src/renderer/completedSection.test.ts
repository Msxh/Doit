import { describe, expect, it } from 'vitest'
import { shouldShowCompletedSection, taskListQueryKey } from './completedSection'

describe('shouldShowCompletedSection', () => {
  it('enables completed sections only for ordinary task list views', () => {
    expect(shouldShowCompletedSection('today', 'list', 'task')).toBe(true)
    expect(shouldShowCompletedSection('tomorrow', 'list', 'task')).toBe(true)
    expect(shouldShowCompletedSection('inbox', 'list', 'mixed')).toBe(true)
    expect(shouldShowCompletedSection('all', 'board', 'task')).toBe(false)
    expect(shouldShowCompletedSection('all', 'timeline', 'task')).toBe(false)
    expect(shouldShowCompletedSection('all', 'list', 'note')).toBe(false)
    expect(shouldShowCompletedSection('completed', 'list', 'task')).toBe(false)
    expect(shouldShowCompletedSection('trash', 'list', 'task')).toBe(false)
    expect(shouldShowCompletedSection('quadrant', 'list', 'task')).toBe(false)
  })

  it('isolates active-only and completed-inclusive task caches', () => {
    expect(taskListQueryKey('all', 'work', true)).not.toEqual(taskListQueryKey('all', 'work', false))
    expect(taskListQueryKey('all', 'work', true)).toEqual(['tasks', 'all', 'work', true])
  })
})
