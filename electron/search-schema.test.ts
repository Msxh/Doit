// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parseSearchQuery } from './search-schema'

describe('parseSearchQuery', () => {
  it('accepts task keywords and functional filters', () => {
    expect(parseSearchQuery({ kind: 'task', text: ' 发布 ', priority: 'high', status: 'all' })).toEqual({
      kind: 'task', text: '发布', priority: 'high', status: 'all'
    })
    expect(parseSearchQuery({ kind: 'task', status: 'abandoned' })).toEqual({ kind: 'task', status: 'abandoned' })
  })

  it('requires a keyword or task filter', () => {
    expect(() => parseSearchQuery({ kind: 'task', text: '   ' })).toThrow('请输入关键词或选择筛选条件')
    expect(() => parseSearchQuery({ kind: 'list', text: '' })).toThrow()
  })

  it('rejects malformed filter values', () => {
    expect(() => parseSearchQuery({ kind: 'task', priority: 'urgent' })).toThrow()
    expect(() => parseSearchQuery({ kind: 'task', date: 'someday' })).toThrow()
  })
})
