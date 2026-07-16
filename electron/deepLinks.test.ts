// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { taskIdFromArguments } from './deepLinks'

describe('Doit task deep links', () => {
  it('extracts the exact task identifier from Windows launch arguments', () => {
    expect(taskIdFromArguments(['Doit.exe', 'doit://task/550e8400-e29b-41d4-a716-446655440000'])).toBe('550e8400-e29b-41d4-a716-446655440000')
    expect(taskIdFromArguments(['--flag', 'DOIT://task/sample_task-1'])).toBe('sample_task-1')
  })

  it('rejects other routes, traversal, query strings, and malformed identifiers', () => {
    for (const value of ['https://task/id', 'doit://list/id', 'doit://task/../secret', 'doit://task/a/b', 'doit://task/id?edit=1', 'doit://task/%00']) {
      expect(taskIdFromArguments([value]), value).toBeNull()
    }
  })
})
