import { describe, expect, it } from 'vitest'
import { PRIORITY_META, PRIORITY_ORDER, priorityClass } from './priority'

describe('priority metadata', () => {
  it('defines the four priorities in display order', () => {
    expect(PRIORITY_ORDER).toEqual(['high', 'medium', 'low', 'none'])
    expect(PRIORITY_ORDER.map((priority) => PRIORITY_META[priority].rank)).toEqual([0, 1, 2, 3])
    expect(PRIORITY_ORDER.map(priorityClass)).toEqual(['priority-high', 'priority-medium', 'priority-low', 'priority-none'])
  })
})
