import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SettingsSelect from './SettingsSelect'

describe('SettingsSelect', () => {
  it('uses a TickTick-style listbox instead of the browser select menu', () => {
    const onChange = vi.fn()
    render(<SettingsSelect ariaLabel="通知内容" value="full" options={[{ value: 'full', label: '标题与详情' }, { value: 'title-only', label: '仅标题' }, { value: 'private', label: '隐藏任务内容' }]} onChange={onChange} />)

    const trigger = screen.getByRole('combobox', { name: '通知内容' })
    expect(trigger).toHaveTextContent('标题与详情')
    fireEvent.click(trigger)
    expect(screen.getByRole('listbox', { name: '通知内容选项' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '标题与详情' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('option', { name: '隐藏任务内容' }))
    expect(onChange).toHaveBeenCalledWith('private')
  })
})
