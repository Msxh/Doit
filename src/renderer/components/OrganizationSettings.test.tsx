import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FilterDTO } from '../../shared/types'
import OrganizationSettings from './OrganizationSettings'

beforeEach(() => {
  Object.defineProperty(window, 'doit', { configurable: true, value: {
    tags: {
      all: vi.fn().mockResolvedValue({ ok: true, data: [] }),
      create: vi.fn(), update: vi.fn(), remove: vi.fn(), reorder: vi.fn()
    },
    lists: { all: vi.fn().mockResolvedValue({ ok: true, data: { folders: [], lists: [] } }) },
    filters: {
      list: vi.fn().mockResolvedValue({ ok: true, data: [] }),
      preview: vi.fn().mockResolvedValue({ ok: true, data: [] }),
      create: vi.fn(), update: vi.fn(), remove: vi.fn()
    },
    templates: {
      list: vi.fn().mockResolvedValue({ ok: true, data: [] }), remove: vi.fn()
    },
    samples: {
      status: vi.fn().mockResolvedValue({ ok: true, data: { available: true, installed: false, promptPending: false } }),
      addWorkspace: vi.fn(), removeWorkspace: vi.fn()
    }
  } })
})

describe('OrganizationSettings', () => {
  it('uses the TickTick-style popover to choose a parent for a new tag', async () => {
    vi.mocked(window.doit.tags.all).mockResolvedValue({ ok: true, data: [
      { id: 'tag-work', name: '工作', color: '#3974F6', parentTagId: null, pinned: false, position: 0 }
    ] })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><OrganizationSettings /></QueryClientProvider>)

    await screen.findByRole('button', { name: '工作' })
    const parent = await screen.findByRole('combobox', { name: '父标签' })
    fireEvent.click(parent)

    expect(screen.getByRole('listbox', { name: '父标签选项' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('option', { name: '工作 的子标签' }))
    expect(parent).toHaveTextContent('工作 的子标签')
  })

  it('offers abandoned tasks as a saved-filter status', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><OrganizationSettings /></QueryClientProvider>)
    const row = await screen.findByText('关键词').then((option) => option.closest('.filter-condition-row') as HTMLElement)
    const field = within(row).getByRole('combobox', { name: '过滤条件字段' })

    fireEvent.click(field)
    fireEvent.click(screen.getByRole('option', { name: '状态' }))
    fireEvent.click(within(row).getByRole('combobox', { name: '过滤条件取值' }))

    expect(screen.getByRole('option', { name: '不会做' })).toBeInTheDocument()
  })

  it('reopens multi-field simple filters without changing them into two advanced groups', async () => {
    const filter: FilterDTO = {
      id: 'filter-1', name: '跨字段过滤', position: 0, pinned: false, createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z',
      expression: {
        kind: 'group', operator: 'and', children: [
          { kind: 'condition', field: 'keyword', operator: 'contains', value: '规划' },
          { kind: 'group', operator: 'or', children: [
            { kind: 'condition', field: 'tag', operator: 'any', value: ['tag-a'] },
            { kind: 'condition', field: 'tag', operator: 'any', value: ['tag-b'] }
          ] },
          { kind: 'group', operator: 'or', children: [
            { kind: 'condition', field: 'priority', operator: 'any-of', value: ['high'] },
            { kind: 'condition', field: 'priority', operator: 'any-of', value: ['medium'] }
          ] }
        ]
      }
    }
    vi.mocked(window.doit.filters.list).mockResolvedValue({ ok: true, data: [filter] })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><OrganizationSettings /></QueryClientProvider>)

    fireEvent.click(await screen.findByRole('button', { name: '编辑' }))

    expect(screen.getByRole('checkbox', { name: '高级表达式' })).not.toBeChecked()
    expect(screen.getAllByRole('button', { name: '移除条件' })).toHaveLength(5)
  })

  it('reports failed direct organization actions instead of leaving a rejected promise', async () => {
    vi.mocked(window.doit.tags.create).mockResolvedValue({ ok: false, error: { code: 'CONFLICT', message: '标签已存在' } })
    const onError = vi.fn()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><OrganizationSettings onError={onError} /></QueryClientProvider>)

    fireEvent.change(screen.getByRole('textbox', { name: '新标签名称' }), { target: { value: '重复标签' } })
    fireEvent.click(screen.getByRole('button', { name: '新建标签' }))

    await waitFor(() => expect(onError).toHaveBeenCalledWith('新建标签失败：标签已存在'))
  })

  it('renames tags inline and preserves a failed name for retry', async () => {
    const tag = { id: 'tag-1', name: '旧标签', color: '#2563EB', parentTagId: null, pinned: false, position: 0, createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z' }
    vi.mocked(window.doit.tags.all).mockResolvedValue({ ok: true, data: [tag] })
    vi.mocked(window.doit.tags.update)
      .mockResolvedValueOnce({ ok: false, error: { code: 'DATABASE_ERROR', message: '写入失败' } })
      .mockResolvedValueOnce({ ok: true, data: { ...tag, name: '新标签' } })
    const onError = vi.fn()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><OrganizationSettings onError={onError} /></QueryClientProvider>)

    fireEvent.click(await screen.findByRole('button', { name: '旧标签' }))
    const input = screen.getByRole('textbox', { name: '标签名称：旧标签' })
    fireEvent.change(input, { target: { value: '新标签' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('alert')).toHaveTextContent('重命名标签失败：写入失败')
    expect(screen.getByRole('textbox', { name: '标签名称：旧标签' })).toHaveValue('新标签')
    expect(onError).toHaveBeenCalledWith('重命名标签失败：写入失败')
    fireEvent.keyDown(screen.getByRole('textbox', { name: '标签名称：旧标签' }), { key: 'Enter' })
    await waitFor(() => expect(screen.queryByRole('textbox', { name: '标签名称：旧标签' })).not.toBeInTheDocument())
    expect(window.doit.tags.update).toHaveBeenCalledTimes(2)
  })

  it('lists saved task templates in settings so they can be managed', async () => {
    vi.mocked(window.doit.templates.list).mockResolvedValue({ ok: true, data: [{
      id: 'template-1', name: '发布模板', snapshot: { title: '发布版本' }, createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z'
    }] })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><OrganizationSettings /></QueryClientProvider>)

    expect(await screen.findByText('发布模板')).toBeInTheDocument()
    expect(screen.getByText('发布版本')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '删除模板：发布模板' })).toBeInTheDocument()
  })
})
