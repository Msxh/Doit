import type { FilterCondition, FilterExpression } from '../shared/types'

type FilterExpressionChild = Extract<FilterExpression, { kind: 'group' }>['children'][number]

export type ChainCondition = FilterCondition | null
export type LogicConnector = 'and' | 'or'

export interface FilterConditionChain {
  conditions: ChainCondition[]
  connectors: LogicConnector[]
}

export const MAX_CHAIN_CONDITIONS = 30

export function createEmptyFilterChain(count = 2): FilterConditionChain {
  const safeCount = Math.min(MAX_CHAIN_CONDITIONS, Math.max(1, count))
  return { conditions: Array.from({ length: safeCount }, () => null), connectors: Array.from({ length: safeCount - 1 }, () => 'and') }
}

export function appendFilterChainCondition(chain: FilterConditionChain): FilterConditionChain {
  if (chain.conditions.length >= MAX_CHAIN_CONDITIONS) return chain
  return { conditions: [...chain.conditions, null], connectors: [...chain.connectors, 'and'] }
}

export function removeFilterChainCondition(chain: FilterConditionChain, index: number): FilterConditionChain {
  if (chain.conditions.length <= 1 || index < 0 || index >= chain.conditions.length) return chain
  const conditions = chain.conditions.filter((_, conditionIndex) => conditionIndex !== index)
  const connectorIndex = index === chain.conditions.length - 1 ? index - 1 : index
  return { conditions, connectors: chain.connectors.filter((_, currentIndex) => currentIndex !== connectorIndex) }
}

export function filterChainToExpression(chain: FilterConditionChain): FilterExpression | null {
  if (chain.conditions.length < 1 || chain.conditions.length > MAX_CHAIN_CONDITIONS || chain.connectors.length !== chain.conditions.length - 1) return null
  if (chain.conditions.some((condition) => !condition || !isCompleteCondition(condition))) return null
  const conditions = chain.conditions as FilterCondition[]
  const segments: FilterCondition[][] = [[conditions[0]]]
  chain.connectors.forEach((connector, index) => {
    if (connector === 'or') segments.push([conditions[index + 1]])
    else segments.at(-1)!.push(conditions[index + 1])
  })
  const children: FilterExpressionChild[] = segments.map((segment) => segment.length === 1
    ? segment[0]
    : { kind: 'group', operator: 'and', children: segment })
  return children.length === 1 ? children[0] : { kind: 'group', operator: 'or', children }
}

export function expressionToFilterChain(expression: FilterExpression): FilterConditionChain | null {
  const segments = toAndSegments(expression)
  if (!segments || !segments.length) return null
  const conditions: FilterCondition[] = []
  const connectors: LogicConnector[] = []
  segments.forEach((segment, segmentIndex) => {
    segment.forEach((condition, conditionIndex) => {
      if (conditions.length) connectors.push(segmentIndex > 0 && conditionIndex === 0 ? 'or' : 'and')
      conditions.push(condition)
    })
  })
  if (conditions.length > MAX_CHAIN_CONDITIONS) return null
  return { conditions, connectors }
}

export function normalizeFilterExpression(expression: FilterExpression): FilterExpression {
  if (expression.kind === 'condition') return expression
  const children = expression.children.map((child) => normalizeFilterExpression(child as FilterExpression))
  const flattened = children.flatMap((child) => child.kind === 'group' && child.operator === expression.operator ? child.children : [child])
  if (flattened.length === 1) return flattened[0] as FilterExpression
  return { kind: 'group', operator: expression.operator, children: flattened } as FilterExpression
}

export function filterExpressionsEqual(left: FilterExpression, right: FilterExpression): boolean {
  return JSON.stringify(normalizeFilterExpression(left)) === JSON.stringify(normalizeFilterExpression(right))
}

function toAndSegments(expression: FilterExpression): FilterCondition[][] | null {
  if (expression.kind === 'condition') return [[expression]]
  if (expression.operator === 'and') {
    const segment = flattenAndConditions(expression)
    return segment ? [segment] : null
  }
  const segments: FilterCondition[][] = []
  for (const child of expression.children) {
    if (child.kind === 'condition') segments.push([child])
    else if (child.operator === 'and') {
      const segment = flattenAndConditions(child)
      if (!segment) return null
      segments.push(segment)
    } else {
      const nested = toAndSegments(child as FilterExpression)
      if (!nested) return null
      segments.push(...nested)
    }
  }
  return segments
}

function flattenAndConditions(expression: FilterExpression): FilterCondition[] | null {
  if (expression.kind === 'condition') return [expression]
  if (expression.operator !== 'and') return null
  const conditions: FilterCondition[] = []
  for (const child of expression.children) {
    const nested = flattenAndConditions(child as FilterExpression)
    if (!nested) return null
    conditions.push(...nested)
  }
  return conditions
}

function isCompleteCondition(condition: FilterCondition): boolean {
  if (condition.field === 'keyword') return Boolean(condition.value.trim())
  if (condition.field === 'date' || condition.field === 'status') return Boolean(condition.value)
  return condition.value.length > 0
}
