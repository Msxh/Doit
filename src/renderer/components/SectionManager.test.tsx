import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SectionDTO } from '../../shared/types'
import SectionManager from './SectionManager'

const sections: SectionDTO[] = [
  { id: 'todo', listId: 'work', name: '待处理', position: 0 },
  { id: 'doing', listId: 'work', name: '进行中', position: 1 }
]

function props() {
  return {
    sections,
    onCreate: vi.fn(async () => undefined),
    onUpdate: vi.fn(async () => undefined),
    onRemove: vi.fn(async () => undefined),
    onReorder: vi.fn(async () => undefined)
  }
}

describe('SectionManager', () => {
  it('closes the column manager when clicking outside the popup', () => {
    const value = props()
    render(<SectionManager {...value} />)

    const summary = screen.getByText('管理栏目')
    const manager = summary.closest('details') as HTMLDetailsElement
    fireEvent.click(summary)
    expect(manager.open).toBe(true)

    fireEvent.pointerDown(document.body)

    expect(manager.open).toBe(false)
  })

  it('edits and creates sections inline without native prompts', async () => {
    const value = props()
    render(<SectionManager {...value} />)
    fireEvent.click(screen.getByText('管理栏目'))

    fireEvent.click(screen.getByRole('button', { name: '待处理' }))
    const rename = screen.getByLabelText('编辑栏目：待处理')
    fireEvent.change(rename, { target: { value: ' 待安排 ' } })
    fireEvent.keyDown(rename, { key: 'Enter' })
    await waitFor(() => expect(value.onUpdate).toHaveBeenCalledWith(sections[0], '待安排'))
    expect(value.onUpdate).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: '添加栏目' }))
    const create = screen.getByLabelText('新栏目名称')
    fireEvent.change(create, { target: { value: '已发布' } })
    fireEvent.blur(create)
    await waitFor(() => expect(value.onCreate).toHaveBeenCalledWith('已发布'))
    expect(value.onCreate).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: '进行中' }))
    const cancel = screen.getByLabelText('编辑栏目：进行中')
    fireEvent.change(cancel, { target: { value: '不保存' } })
    fireEvent.keyDown(cancel, { key: 'Escape' })
    expect(screen.getByRole('button', { name: '进行中' })).toBeInTheDocument()
    expect(value.onUpdate).toHaveBeenCalledOnce()
  })

  it('keeps a failed inline rename available for retry', async () => {
    const value = props()
    value.onUpdate.mockRejectedValue(new Error('failed'))
    render(<SectionManager {...value} />)
    fireEvent.click(screen.getByText('管理栏目'))
    fireEvent.click(screen.getByRole('button', { name: '待处理' }))
    const rename = screen.getByLabelText('编辑栏目：待处理')
    fireEvent.change(rename, { target: { value: '待重试' } })
    fireEvent.keyDown(rename, { key: 'Enter' })

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('重命名栏目失败'))
    expect(screen.getByLabelText('编辑栏目：待处理')).toHaveValue('待重试')
    expect(value.onUpdate).toHaveBeenCalledOnce()
  })
})
