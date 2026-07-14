import type { Priority } from './types'

export const PRIORITY_ORDER: Priority[] = ['high', 'medium', 'low', 'none']

export const PRIORITY_META: Record<Priority, { label: string; token: string; rank: number }> = {
  high: { label: '高优先级', token: 'var(--priority-high)', rank: 0 },
  medium: { label: '中优先级', token: 'var(--priority-medium)', rank: 1 },
  low: { label: '低优先级', token: 'var(--priority-low)', rank: 2 },
  none: { label: '无优先级', token: 'var(--text-muted)', rank: 3 }
}

export function priorityClass(priority: Priority): string {
  return `priority-${priority}`
}
