import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilterDTO, FilterExpression, ListDTO, TaskDTO } from '../../shared/types'
import FilterCreateDialog from './FilterCreateDialog'

const preview = vi.fn()

beforeEach(() => {
  preview.mockReset()
  preview.mockResolvedValue({ ok: true, data: [] })
  Object.defineProperty(window, 'doit', { configurable: true, value: { filters: { preview } } })
})

describe('FilterCreateDialog', () => {
  it('renders in a standalone modal layer and closes from its backdrop', () => {
    const onClose = vi.fn()
    renderDialog({ onClose })

    const dialog = screen.getByRole('dialog', { name: '添加过滤器' })
    const layer = dialog.parentElement
    expect(layer).toHaveClass('filter-create-layer')
    expect(layer?.parentElement).toBe(document.body)

    fireEvent.mouseDown(layer!)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('keeps invalid preview local and returns to the editor without calling IPC', async () => {
    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    expect(screen.getByRole('dialog', { name: '过滤器预览' })).toHaveTextContent('请补全所有条件')
    expect(preview).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.getByRole('dialog', { name: '添加过滤器' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: '预览' })).toHaveFocus())
  })

  it('builds a compact condition chain with staged condition editing and immediate connectors', async () => {
    renderDialog()
    fireEvent.click(screen.getByRole('tab', { name: '高级' }))

    expect(screen.getByRole('dialog', { name: '添加过滤器' })).toHaveClass('filter-create-dialog-advanced')
    expect(screen.getByRole('button', { name: '条件 1：筛选条件' })).toBeVisible()
    expect(screen.getByRole('button', { name: '条件 2：筛选条件' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: '条件 1 与条件 2 的逻辑' })).toHaveTextContent('且')

    fireEvent.click(screen.getByRole('button', { name: '条件 1：筛选条件' }))
    fireEvent.change(screen.getByRole('textbox', { name: '条件关键词' }), { target: { value: '暂存值' } })
    fireEvent.click(screen.getByRole('button', { name: '取消编辑条件' }))
    expect(screen.getByRole('button', { name: '条件 1：筛选条件' })).toBeVisible()

    await setKeywordCondition(1, '发布')
    await setKeywordCondition(2, '重点')
    expect(screen.getByRole('button', { name: '条件 1：关键词 包含 发布' })).toBeVisible()

    fireEvent.click(screen.getByRole('combobox', { name: '条件 1 与条件 2 的逻辑' }))
    fireEvent.click(screen.getByRole('option', { name: '或' }))
    expect(screen.getByRole('combobox', { name: '条件 1 与条件 2 的逻辑' })).toHaveTextContent('或')

    fireEvent.click(screen.getByRole('button', { name: '更多条件' }))
    expect(screen.getByRole('button', { name: '条件 3：筛选条件' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: '条件 2 与条件 3 的逻辑' })).toHaveTextContent('且')
  })

  it('keeps ordinary and advanced drafts separate until Save is clicked', async () => {
    const onCreate = vi.fn().mockResolvedValue(undefined)
    renderDialog({ onCreate })
    fireEvent.change(screen.getByRole('textbox', { name: '过滤器名称' }), { target: { value: '发布规则' } })
    fireEvent.click(screen.getByRole('tab', { name: '高级' }))
    await setKeywordCondition(1, '高级一')
    await setKeywordCondition(2, '高级二')

    fireEvent.click(screen.getByRole('tab', { name: '普通' }))
    fireEvent.change(screen.getByRole('textbox', { name: '筛选关键词' }), { target: { value: '普通草稿' } })
    fireEvent.click(screen.getByRole('tab', { name: '高级' }))
    expect(screen.getByRole('button', { name: '条件 1：关键词 包含 高级一' })).toBeVisible()
    expect(onCreate).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith('发布规则', {
      kind: 'group', operator: 'and', children: [keyword('高级一'), keyword('高级二')]
    }))
  })

  it('supports multi-value conditions and caps the chain at 30 conditions', () => {
    renderDialog()
    fireEvent.click(screen.getByRole('tab', { name: '高级' }))
    fireEvent.click(screen.getByRole('button', { name: '条件 1：筛选条件' }))
    fireEvent.click(screen.getByRole('combobox', { name: '筛选字段' }))
    fireEvent.click(screen.getByRole('option', { name: '优先级' }))
    const priorities = screen.getByRole('group', { name: '选择优先级' })
    fireEvent.click(within(priorities).getByRole('button', { name: '高' }))
    fireEvent.click(within(priorities).getByRole('button', { name: '低' }))
    fireEvent.click(screen.getByRole('button', { name: '确认编辑条件' }))
    expect(screen.getByRole('button', { name: '条件 1：优先级 任一 高、低' })).toBeVisible()

    const more = screen.getByRole('button', { name: '更多条件' })
    for (let index = 2; index < 30; index += 1) fireEvent.click(more)
    expect(screen.getByRole('button', { name: '条件 30：筛选条件' })).toBeVisible()
    expect(more).toBeDisabled()
  })

  it('discards staged condition edits on Escape and outside click', async () => {
    renderDialog()
    fireEvent.click(screen.getByRole('tab', { name: '高级' }))
    const first = screen.getByRole('button', { name: '条件 1：筛选条件' })
    fireEvent.click(first)
    fireEvent.change(screen.getByRole('textbox', { name: '条件关键词' }), { target: { value: 'Esc 丢弃' } })
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑条件 1' })).not.toBeInTheDocument())
    expect(first).toHaveFocus()

    fireEvent.click(first)
    fireEvent.change(screen.getByRole('textbox', { name: '条件关键词' }), { target: { value: '外点丢弃' } })
    fireEvent.pointerDown(document.body)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑条件 1' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: '条件 1：筛选条件' })).toBeVisible()
  })

  it('loads preview only after opening, groups real tasks, and warns at the 50-row limit', async () => {
    const expression: FilterExpression = { kind: 'group', operator: 'or', children: [keyword('发布'), keyword('重点')] }
    const list = makeList('work', '工作任务')
    preview.mockResolvedValue({ ok: true, data: Array.from({ length: 50 }, (_, index) => makeTask(`task-${index}`, `任务 ${index}`, list.id)) })
    renderDialog({ filter: makeFilter(expression), lists: [list] })

    expect(preview).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    await waitFor(() => expect(preview).toHaveBeenCalledWith(expression, 50))
    expect(await screen.findByRole('heading', { name: /工作任务/ })).toHaveTextContent('50')
    expect(screen.getByText('任务 0')).toBeVisible()
    expect(screen.getByText('仅显示前 50 条，可能还有更多')).toBeVisible()
  })

  it('allows saving a valid rule after preview failure and keeps the preview open on save failure', async () => {
    const expression: FilterExpression = { kind: 'group', operator: 'or', children: [keyword('发布'), keyword('重点')] }
    const filter = makeFilter(expression)
    const onUpdate = vi.fn().mockRejectedValue(new Error('保存失败'))
    preview.mockResolvedValue({ ok: false, error: { code: 'INTERNAL', message: '预览失败' } })
    renderDialog({ filter, onUpdate })

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    expect(await screen.findByText('预览加载失败，请返回编辑后重试')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(filter, { name: filter.name, expression }))
    expect(await screen.findByRole('alert')).toHaveTextContent('保存过滤器失败，请重试')
    expect(screen.getByRole('dialog', { name: '过滤器预览' })).toBeVisible()
  })

  it('preserves an unsupported legacy expression when only its name is edited', async () => {
    const expression: FilterExpression = { kind: 'group', operator: 'and', children: [
      { kind: 'group', operator: 'or', children: [keyword('A'), keyword('B')] },
      { kind: 'group', operator: 'or', children: [keyword('C'), keyword('D')] },
      { kind: 'group', operator: 'or', children: [keyword('E'), keyword('F')] }
    ] }
    const filter = makeFilter(expression)
    const onUpdate = vi.fn().mockResolvedValue(undefined)
    renderDialog({ filter, onUpdate })

    expect(screen.getByText('此过滤器使用旧版复杂分组')).toBeVisible()
    fireEvent.change(screen.getByRole('textbox', { name: '过滤器名称' }), { target: { value: '只改名称' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(filter, { name: '只改名称', expression }))
  })

  it('keeps a losslessly representable two-group CNF rule editable in legacy mode', async () => {
    const expression: FilterExpression = { kind: 'group', operator: 'and', children: [
      { kind: 'group', operator: 'or', children: [keyword('A'), keyword('B')] },
      { kind: 'group', operator: 'or', children: [keyword('C'), keyword('D')] }
    ] }
    const filter = makeFilter(expression)
    const onUpdate = vi.fn().mockResolvedValue(undefined)
    renderDialog({ filter, onUpdate })

    expect(screen.getByText('此过滤器使用旧版 A/B 分组；编辑时会保持原有逻辑结构。')).toBeVisible()
    fireEvent.change(screen.getByRole('textbox', { name: '过滤器名称' }), { target: { value: '保留分组' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(filter, { name: '保留分组', expression }))
  })
})

async function setKeywordCondition(index: number, value: string) {
  fireEvent.click(screen.getByRole('button', { name: `条件 ${index}：筛选条件` }))
  fireEvent.change(screen.getByRole('textbox', { name: '条件关键词' }), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: '确认编辑条件' }))
  await waitFor(() => expect(screen.getByRole('button', { name: `条件 ${index}：关键词 包含 ${value}` })).toBeVisible())
}

function renderDialog(props: Partial<React.ComponentProps<typeof FilterCreateDialog>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={queryClient}><FilterCreateDialog lists={[]} tags={[]} onClose={vi.fn()} {...props} /></QueryClientProvider>)
}

function keyword(value: string) { return { kind: 'condition', field: 'keyword', operator: 'contains', value } as const }
function makeFilter(expression: FilterExpression): FilterDTO { return { id: 'filter', name: '规则', expression, position: 0, pinned: false, createdAt: '', updatedAt: '' } }
function makeList(id: string, name: string): ListDTO { return { id, name, color: '#3974f6', icon: 'list', folderId: null, system: false, position: 0, archivedAt: null, itemCount: 0, contentType: 'task', viewType: 'list', smartVisibility: 'all' } }
function makeTask(id: string, title: string, listId: string): TaskDTO { return { id, title, listId, status: 'active', priority: 'none', createdAt: '', updatedAt: '' } as TaskDTO }
