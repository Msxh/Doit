import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultQuadrantRules } from '../../shared/quadrant'
import { EMPTY_DOCUMENT, type ListDTO, type QuadrantRulesDTO, type TagDTO, type TaskDTO } from '../../shared/types'
import QuadrantRulesDialog from './QuadrantRulesDialog'

const list: ListDTO = { id: 'work', folderId: null, name: '工作', color: '#4f73ff', icon: 'work', system: false, position: 0, itemCount: 1, viewType: 'list', contentType: 'task', smartVisibility: 'all' }
const tag: TagDTO = { id: 'focus', name: '专注', color: '#ff5361', parentTagId: null, position: 0, pinned: false }
const task: TaskDTO = {
  id: 'task', listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title: '准备发布', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 0, revision: 1,
  createdAt: '2026-07-14T00:00:00.000Z', updatedAt: '2026-07-14T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [tag], checkItems: [], reminders: []
}

function renderDialog(onSave = vi.fn(async (_rules: QuadrantRulesDTO) => undefined)) {
  return { onSave, ...render(<QuadrantRulesDialog open rules={createDefaultQuadrantRules()} lists={[list]} tags={[tag]} tasks={[task]} onClose={vi.fn()} onSave={onSave} />) }
}

describe('QuadrantRulesDialog', () => {
  it('edits and saves matching conditions for a quadrant', async () => {
    const { onSave } = renderDialog()
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: /高优先级/ }))
    fireEvent.change(screen.getByLabelText('日期'), { target: { value: 'today' } })
    fireEvent.click(screen.getByText('清单'))
    fireEvent.click(screen.getByRole('checkbox', { name: '工作' }))
    fireEvent.click(screen.getByRole('button', { name: '保存规则' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    const saved = onSave.mock.calls[0]![0]
    expect(saved.enabled).toBe(true)
    expect(saved.quadrants['important-urgent']).toMatchObject({ priorities: ['high'], date: 'today', listIds: ['work'] })
  })

  it('renames and reorders quadrants before saving', async () => {
    const { onSave } = renderDialog()
    fireEvent.change(screen.getByRole('textbox', { name: '象限名称' }), { target: { value: '马上做' } })
    fireEvent.click(screen.getByRole('button', { name: '下移象限' }))
    fireEvent.click(screen.getByRole('button', { name: '保存规则' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce())
    const saved = onSave.mock.calls[0]![0]
    expect(saved.names?.['important-urgent']).toBe('马上做')
    expect(saved.order).toEqual(['important-not-urgent', 'important-urgent', 'not-important-urgent', 'not-important-not-urgent'])
  })

  it('focuses close, exposes all quadrants and handles Escape', async () => {
    const onClose = vi.fn()
    render(<QuadrantRulesDialog open rules={createDefaultQuadrantRules()} lists={[]} tags={[]} tasks={[]} onClose={onClose} onSave={vi.fn(async () => undefined)} />)
    const dialog = screen.getByRole('dialog', { name: '编辑四象限规则' })
    expect(within(dialog).getByRole('button', { name: '选择象限：重要不紧急' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: '选择象限：不重要但紧急' })).toBeInTheDocument()
    const close = within(dialog).getByRole('button', { name: '关闭四象限规则' })
    await waitFor(() => expect(close).toHaveFocus())
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays unmounted while closed', () => {
    render(<QuadrantRulesDialog open={false} rules={createDefaultQuadrantRules()} lists={[]} tags={[]} tasks={[]} onClose={vi.fn()} onSave={vi.fn(async () => undefined)} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
