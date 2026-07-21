import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CreateListInput, FolderDTO, ListDTO, UpdateListInput } from '../../shared/types'
import ListSettingsDialog from './ListSettingsDialog'

const mixedList: ListDTO = {
  id: 'legacy', folderId: null, name: '旧清单', color: '#3974F6', icon: 'list', system: false,
  position: 1, itemCount: 2, viewType: 'list', contentType: 'mixed', smartVisibility: 'all'
}

describe('ListSettingsDialog', () => {
  it('starts with task/list/all defaults and applies note constraints', () => {
    render(<ListSettingsDialog open mode="create" list={null} folders={[]} saving={false} error={null} onClose={vi.fn()} onSubmit={vi.fn()} />)
    expect(screen.getByRole('dialog', { name: '添加清单' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '选择清单图标：普通清单' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByRole('button', { name: /^选择颜色 / })).toHaveLength(7)
    expect(screen.getByLabelText('自定义清单颜色')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('combobox', { name: '类型' }))
    const typePicker = screen.getByRole('listbox', { name: '类型选项' })
    expect(typePicker).toHaveClass('floating-menu', 'settings-select-menu')
    expect(typePicker.closest('.list-settings-dialog')).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: '笔记清单' }))
    expect(screen.getByRole('button', { name: '看板视图' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '时间线视图' })).toBeDisabled()
    expect(screen.queryByLabelText('在智能清单中显示')).not.toBeInTheDocument()
  })

  it('submits and restores a semantic list icon', async () => {
    const onSubmit = vi.fn(async (_input: CreateListInput | UpdateListInput) => undefined)
    render(<ListSettingsDialog open mode="create" list={null} folders={[]} saving={false} error={null} onClose={vi.fn()} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('清单名称'), { target: { value: '工作任务' } })
    fireEvent.click(screen.getByRole('button', { name: '选择清单图标：普通清单' }))
    const picker = screen.getByRole('dialog', { name: '清单图标' })
    expect(picker).toHaveClass('floating-menu', 'list-icon-picker')
    expect(picker.closest('.list-name-control')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '工作' }))
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ icon: 'work' })))
  })

  it('searches the extended emoji catalog and persists the selected semantic icon', async () => {
    const onSubmit = vi.fn(async (_input: CreateListInput | UpdateListInput) => undefined)
    render(<ListSettingsDialog open mode="create" list={null} folders={[]} saving={false} error={null} onClose={vi.fn()} onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText('清单名称'), { target: { value: '乐队排练' } })
    fireEvent.click(screen.getByRole('button', { name: '选择清单图标：普通清单' }))
    fireEvent.change(screen.getByLabelText('搜索清单图标'), { target: { value: '吉他' } })
    expect(screen.getByRole('button', { name: '吉他' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '吉他' }))
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ icon: 'guitar' })))
  })

  it('shows expanded categories and supports compact grid keyboard navigation', async () => {
    render(<ListSettingsDialog open mode="create" list={null} folders={[]} saving={false} error={null} onClose={vi.fn()} onSubmit={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: '选择清单图标：普通清单' })
    fireEvent.click(trigger)
    const picker = screen.getByRole('dialog', { name: '清单图标' })
    const search = screen.getByLabelText('搜索清单图标')
    await waitFor(() => expect(search).toHaveFocus())
    expect(picker.querySelectorAll('.list-icon-category-row > button')).toHaveLength(12)
    expect(picker.querySelectorAll('.list-icon-grid > button').length).toBeGreaterThan(100)

    const flagCategory = screen.getByRole('button', { name: '图标分类：旗帜' })
    fireEvent.click(flagCategory)
    expect(picker).toHaveTextContent('旗帜')
    flagCategory.focus()
    fireEvent.keyDown(flagCategory.closest('.list-icon-category-row') as HTMLDivElement, { key: 'ArrowLeft' })
    expect(screen.getByRole('button', { name: '图标分类：符号' })).toHaveFocus()
    expect(screen.getByRole('button', { name: '图标分类：符号' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(flagCategory)
    const grid = picker.querySelector('.list-icon-grid') as HTMLDivElement
    const buttons = [...grid.querySelectorAll<HTMLButtonElement>('button')]
    expect(buttons.length).toBeGreaterThan(250)
    buttons[0].focus()
    fireEvent.keyDown(grid, { key: 'ArrowRight' })
    expect(buttons[1]).toHaveFocus()
    fireEvent.keyDown(grid, { key: 'ArrowDown' })
    expect(buttons[10]).toHaveFocus()
    fireEvent.keyDown(grid, { key: 'End' })
    expect(buttons.at(-1)).toHaveFocus()

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '清单图标' })).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('creates a folder from the folder picker and selects it for the list', async () => {
    const onSubmit = vi.fn(async (_input: CreateListInput | UpdateListInput) => undefined)
    const createdFolder: FolderDTO = { id: 'new-folder', name: '新文件夹', position: 4 }
    const onCreateFolder = vi.fn(async () => createdFolder)
    render(<ListSettingsDialog open mode="create" list={null} folders={[]} saving={false} error={null} onClose={vi.fn()} onSubmit={onSubmit} onCreateFolder={onCreateFolder} />)

    fireEvent.click(screen.getByRole('combobox', { name: '文件夹' }))
    fireEvent.click(screen.getByRole('option', { name: '添加文件夹' }))
    fireEvent.change(screen.getByLabelText('文件夹名称'), { target: { value: '新文件夹' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(onCreateFolder).toHaveBeenCalledWith('新文件夹'))
    expect(screen.getByRole('combobox', { name: '文件夹' })).toHaveTextContent('新文件夹')
    fireEvent.change(screen.getByLabelText('清单名称'), { target: { value: '归档项目' } })
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ folderId: 'new-folder' })))
  })

  it('keeps mixed compatibility without submitting contentType', async () => {
    const onSubmit = vi.fn(async (_input: CreateListInput | UpdateListInput) => undefined)
    render(<ListSettingsDialog open mode="edit" list={mixedList} folders={[]} saving={false} error={null} onClose={vi.fn()} onSubmit={onSubmit} />)
    expect(screen.getByLabelText('清单名称')).toHaveValue('旧清单')
    fireEvent.change(screen.getByLabelText('清单名称'), { target: { value: '整理后的清单' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('contentType')
  })

  it('keeps form values visible when a save error is shown', () => {
    render(<ListSettingsDialog open mode="create" list={null} folders={[]} saving={false} error="清单保存失败" onClose={vi.fn()} onSubmit={vi.fn()} />)
    fireEvent.change(screen.getByLabelText('清单名称'), { target: { value: '工作清单' } })
    expect(screen.getByRole('alert')).toHaveTextContent('清单保存失败')
    expect(screen.getByLabelText('清单名称')).toHaveValue('工作清单')
  })
})
