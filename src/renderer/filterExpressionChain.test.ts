import { describe, expect, it } from 'vitest'
import type { FilterCondition, FilterExpression } from '../shared/types'
import {
  appendFilterChainCondition,
  createEmptyFilterChain,
  expressionToFilterChain,
  filterChainToExpression,
  filterExpressionsEqual,
  MAX_CHAIN_CONDITIONS,
  removeFilterChainCondition
} from './filterExpressionChain'

const condition = (value: string): FilterCondition => ({ kind: 'condition', field: 'keyword', operator: 'contains', value })

describe('filterExpressionChain', () => {
  it('creates, appends, and caps a chain while preserving connector invariants', () => {
    let chain = createEmptyFilterChain()
    expect(chain).toEqual({ conditions: [null, null], connectors: ['and'] })
    for (let index = chain.conditions.length; index < MAX_CHAIN_CONDITIONS + 1; index += 1) chain = appendFilterChainCondition(chain)
    expect(chain.conditions).toHaveLength(MAX_CHAIN_CONDITIONS)
    expect(chain.connectors).toHaveLength(MAX_CHAIN_CONDITIONS - 1)
  })

  it('removes the right connector for a middle item and the left connector for the last item', () => {
    const chain = { conditions: [condition('A'), condition('B'), condition('C')], connectors: ['or', 'and'] as Array<'and' | 'or'> }
    expect(removeFilterChainCondition(chain, 1)).toEqual({ conditions: [condition('A'), condition('C')], connectors: ['or'] })
    expect(removeFilterChainCondition(chain, 2)).toEqual({ conditions: [condition('A'), condition('B')], connectors: ['or'] })
    expect(removeFilterChainCondition({ conditions: [condition('A')], connectors: [] }, 0)).toEqual({ conditions: [condition('A')], connectors: [] })
  })

  it('compiles connectors with AND precedence', () => {
    expect(filterChainToExpression({ conditions: [condition('A'), condition('B'), condition('C')], connectors: ['or', 'and'] })).toEqual({
      kind: 'group', operator: 'or', children: [condition('A'), { kind: 'group', operator: 'and', children: [condition('B'), condition('C')] }]
    })
    expect(filterChainToExpression({ conditions: [condition('A'), condition('B'), condition('C')], connectors: ['and', 'or'] })).toEqual({
      kind: 'group', operator: 'or', children: [{ kind: 'group', operator: 'and', children: [condition('A'), condition('B')] }, condition('C')]
    })
  })

  it('rejects incomplete, malformed, empty, and oversized chains', () => {
    expect(filterChainToExpression({ conditions: [condition('A'), null], connectors: ['and'] })).toBeNull()
    expect(filterChainToExpression({ conditions: [condition('A'), condition('B')], connectors: [] })).toBeNull()
    expect(filterChainToExpression({ conditions: [], connectors: [] })).toBeNull()
    expect(filterChainToExpression({ conditions: Array.from({ length: 31 }, (_, index) => condition(String(index))), connectors: Array.from({ length: 30 }, () => 'and') })).toBeNull()
  })

  it('round-trips OR-of-AND expressions while preserving multi-value and missing identifiers', () => {
    const expression: FilterExpression = { kind: 'group', operator: 'or', children: [
      { kind: 'condition', field: 'list', operator: 'any-of', value: ['list-a', 'missing-list'] },
      { kind: 'group', operator: 'and', children: [
        { kind: 'condition', field: 'tag', operator: 'all', value: ['tag-a', 'missing-tag'] },
        { kind: 'condition', field: 'priority', operator: 'any-of', value: ['high', 'low'] }
      ] }
    ] }
    const chain = expressionToFilterChain(expression)
    expect(chain?.connectors).toEqual(['or', 'and'])
    expect(chain && filterChainToExpression(chain)).toEqual(expression)
  })

  it('rejects CNF expressions that a flat AND-precedence chain cannot represent', () => {
    const expression: FilterExpression = { kind: 'group', operator: 'and', children: [
      { kind: 'group', operator: 'or', children: [condition('A'), condition('B')] },
      { kind: 'group', operator: 'or', children: [condition('C'), condition('D')] }
    ] }
    expect(expressionToFilterChain(expression)).toBeNull()
  })

  it('normalizes equivalent same-operator groupings without reordering conditions', () => {
    const flat: FilterExpression = { kind: 'group', operator: 'and', children: [condition('A'), condition('B'), condition('C')] }
    const nested = { kind: 'group', operator: 'and', children: [condition('A'), { kind: 'group', operator: 'and', children: [condition('B'), condition('C')] }] } as FilterExpression
    expect(filterExpressionsEqual(flat, nested)).toBe(true)
  })
})
