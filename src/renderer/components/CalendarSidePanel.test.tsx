import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, TagDTO } from '../../shared/types'
import CalendarSidePanel from './CalendarSidePanel'

const lists: ListDTO[] = [
  { id: 'inbox', folderId: null, name: '收集箱', color: '#4f7df3', icon: 'inbox', system: true, position: 0, itemCount: 1, viewType: 'list', contentType: 'task', smartVisibility: 'all' },
  { id: 'work', folderId: null, name: '工作任务', color: '#8b5e3c', icon: 'work', system: false, position: 1, itemCount: 2, viewType: 'list', contentType: 'task', smartVisibility: 'all' }
]

const tags: TagDTO[] = [{ id: 'computer', name: '电脑前', color: '#4f7df3', parentTagId: null, position: 0, pinned: false }]

describe('CalendarSidePanel', () => {
  it('shows TickTick calendar filters and forwards date and list selections', () => {
    const onAnchorDateChange = vi.fn()
    const onToggleList = vi.fn()
    const onShowAllLists = vi.fn()
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={tags} hiddenListIds={new Set(['work'])} onAnchorDateChange={onAnchorDateChange} onToggleList={onToggleList} onShowAllLists={onShowAllLists} />)

    expect(screen.getByRole('heading', { name: '2026年7月' })).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: '2026年7月迷你日历' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '显示全部日历' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '工作任务' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '收集箱' })).toBeChecked()
    expect(screen.getByText('电脑前')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '上个月' }))
    expect(onAnchorDateChange).toHaveBeenCalledWith(new Date(2026, 5, 18))
    fireEvent.click(screen.getByRole('checkbox', { name: '工作任务' }))
    expect(onToggleList).toHaveBeenCalledWith('work')
    fireEvent.click(screen.getByRole('radio', { name: '显示全部日历' }))
    expect(onShowAllLists).toHaveBeenCalledTimes(1)

    fireEvent.wheel(screen.getByRole('grid', { name: '2026年7月迷你日历' }), { deltaY: 120 })
    expect(onAnchorDateChange).toHaveBeenLastCalledWith(new Date(2026, 7, 18))
  })

  it('marks the all-calendar radio when no lists are hidden', () => {
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} hiddenListIds={new Set()} onAnchorDateChange={vi.fn()} onToggleList={vi.fn()} onShowAllLists={vi.fn()} />)
    expect(screen.getByRole('radio', { name: '显示全部日历' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: '收集箱' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: '工作任务' })).toBeChecked()
  })
})
