import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SettingsSelect, { SettingsMultiSelect } from './SettingsSelect'

describe('SettingsSelect', () => {
  it('uses a TickTick-style listbox instead of the browser select menu', () => {
    const onChange = vi.fn()
    render(<SettingsSelect ariaLabel="通知内容" value="full" options={[{ value: 'full', label: '标题与详情' }, { value: 'title-only', label: '仅标题' }, { value: 'private', label: '隐藏任务内容' }]} onChange={onChange} />)

    const trigger = screen.getByRole('combobox', { name: '通知内容' })
    expect(trigger).toHaveTextContent('标题与详情')
    fireEvent.click(trigger)
    const listbox = screen.getByRole('listbox', { name: '通知内容选项' })
    expect(listbox).toBeInTheDocument()
    expect(listbox).toHaveClass('floating-menu', 'settings-select-menu')
    expect(listbox.closest('.settings-select')).toBeNull()
    expect(screen.getByRole('option', { name: '标题与详情' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('option', { name: '隐藏任务内容' }))
    expect(onChange).toHaveBeenCalledWith('private')
  })

  it('keeps multi-select choices in the same top-layer listbox', () => {
    const onChange = vi.fn()
    render(<SettingsMultiSelect ariaLabel="显示清单" values={['inbox']} options={[{ value: 'inbox', label: '收集箱' }, { value: 'work', label: '工作任务' }]} onChange={onChange} />)

    fireEvent.click(screen.getByRole('combobox', { name: '显示清单' }))
    const listbox = screen.getByRole('listbox', { name: '显示清单选项' })
    expect(listbox).toHaveClass('floating-menu', 'settings-select-menu')
    expect(listbox.closest('.settings-select')).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: '工作任务' }))
    expect(onChange).toHaveBeenCalledWith(['inbox', 'work'])
  })
})
