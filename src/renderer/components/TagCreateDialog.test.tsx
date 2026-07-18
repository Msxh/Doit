import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TagCreateDialog from './TagCreateDialog'

describe('TagCreateDialog', () => {
  it('persists a selected semantic icon and exposes the complete color palette', async () => {
    const onCreate = vi.fn(async () => undefined)
    render(<TagCreateDialog tags={[]} onCreate={onCreate} onClose={vi.fn()} />)

    fireEvent.change(screen.getByRole('textbox', { name: '标签名称' }), { target: { value: '艾米' } })
    fireEvent.click(screen.getByRole('button', { name: '选择标签图标' }))
    fireEvent.click(screen.getByRole('button', { name: '叶子' }))
    fireEvent.click(screen.getByRole('button', { name: '标签颜色' }))
    expect(screen.getByRole('dialog', { name: '标签颜色色系' })).toHaveTextContent('马卡龙色系')
    fireEvent.click(screen.getByRole('button', { name: '选择颜色 #54C9A2' }))
    fireEvent.click(screen.getByRole('button', { name: '保存标签' }))

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith({ name: '艾米', color: '#54C9A2', icon: 'leaf', parentTagId: null }))
  })
})
