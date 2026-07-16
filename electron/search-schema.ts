import { z } from 'zod'
import type { SearchQuery } from '../src/shared/types'

const idSchema = z.string().min(1).max(128)

const searchQuerySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('task'),
    text: z.string().trim().max(500).optional(),
    listId: idSchema.optional(),
    tagId: idSchema.optional(),
    date: z.enum(['overdue', 'today', 'tomorrow', 'next7', 'no-date']).optional(),
    priority: z.enum(['none', 'low', 'medium', 'high']).optional(),
    status: z.enum(['active', 'completed', 'abandoned', 'all']).optional()
  }),
  z.object({ kind: z.literal('list'), text: z.string().trim().min(1).max(500) })
]).superRefine((query, context) => {
  if (query.kind !== 'task') return
  const hasCriteria = Boolean(query.text || query.listId || query.tagId || query.date || query.priority !== undefined || query.status)
  if (!hasCriteria) context.addIssue({ code: 'custom', message: '请输入关键词或选择筛选条件' })
})

export function parseSearchQuery(value: unknown): SearchQuery {
  return searchQuerySchema.parse(value) as SearchQuery
}
