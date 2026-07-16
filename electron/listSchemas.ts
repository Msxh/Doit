import { z } from 'zod'
import { CUSTOM_LIST_ICON_KEYS } from '../src/shared/listIcons'

const idSchema = z.string().min(1).max(128)
const listViewTypeSchema = z.enum(['list', 'board', 'timeline'])
const listContentTypeSchema = z.enum(['task', 'note'])
const smartVisibilitySchema = z.enum(['all', 'list-only'])

const fields = {
  name: z.string().trim().min(1, '清单名称不能为空').max(500),
  folderId: idSchema.nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, '清单颜色格式不正确'),
  icon: z.enum(CUSTOM_LIST_ICON_KEYS),
  viewType: listViewTypeSchema,
  contentType: listContentTypeSchema,
  smartVisibility: smartVisibilitySchema
}

function validateCombination(value: { contentType?: 'task' | 'note'; viewType?: 'list' | 'board' | 'timeline'; smartVisibility?: 'all' | 'list-only' }, context: z.RefinementCtx): void {
  if (value.contentType === 'note' && value.viewType && value.viewType !== 'list') {
    context.addIssue({ code: 'custom', path: ['viewType'], message: '笔记清单只能使用列表视图' })
  }
  if (value.contentType === 'note' && value.smartVisibility === 'list-only') {
    context.addIssue({ code: 'custom', path: ['smartVisibility'], message: '笔记清单不能设置智能视图范围' })
  }
}

export const createListSchema = z.object(fields).superRefine(validateCombination)
export const updateListSchema = z.object({ ...fields, position: z.number().finite() }).partial().superRefine(validateCombination)
