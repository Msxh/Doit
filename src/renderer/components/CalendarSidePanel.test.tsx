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
  it('uses the all radio until an explicit list or tag source is selected', () => {
    const onAnchorDateChange = vi.fn()
    const onToggleListSelection = vi.fn()
    const onToggleTagSelection = vi.fn()
    const onShowAllSources = vi.fn()
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={tags} selectedListIds={new Set()} selectedTagIds={new Set()} onAnchorDateChange={onAnchorDateChange} onToggleListSelection={onToggleListSelection} onToggleTagSelection={onToggleTagSelection} onShowAllSources={onShowAllSources} />)

    expect(screen.getByRole('heading', { name: '2026年7月' })).toBeInTheDocument()
    expect(screen.getByRole('grid', { name: '2026年7月迷你日历' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '显示全部日历' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: '工作任务' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '收集箱' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '电脑前' })).not.toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: '上个月' }))
    expect(onAnchorDateChange).toHaveBeenCalledWith(new Date(2026, 5, 18))
    fireEvent.click(screen.getByRole('checkbox', { name: '工作任务' }))
    expect(onToggleListSelection).toHaveBeenCalledWith('work')
    fireEvent.click(screen.getByRole('checkbox', { name: '电脑前' }))
    expect(onToggleTagSelection).toHaveBeenCalledWith('computer')
    fireEvent.click(screen.getByRole('radio', { name: '显示全部日历' }))
    expect(onShowAllSources).toHaveBeenCalledTimes(1)

    const miniCalendar = screen.getByRole('grid', { name: '2026年7月迷你日历' })
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 })
    miniCalendar.dispatchEvent(wheel)
    expect(onAnchorDateChange).toHaveBeenLastCalledWith(new Date(2026, 7, 18))
  })

  it('treats a line-mode mouse wheel notch as a month navigation gesture', () => {
    const onAnchorDateChange = vi.fn()
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={tags} selectedListIds={new Set()} selectedTagIds={new Set()} onAnchorDateChange={onAnchorDateChange} onToggleListSelection={vi.fn()} onToggleTagSelection={vi.fn()} onShowAllSources={vi.fn()} />)

    const miniCalendar = screen.getByRole('grid', { name: '2026年7月迷你日历' })
    miniCalendar.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE }))

    expect(onAnchorDateChange).toHaveBeenCalledWith(new Date(2026, 7, 18))
  })

  it('marks explicit sources while clearing the all-calendar radio', () => {
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={tags} selectedListIds={new Set(['inbox'])} selectedTagIds={new Set(['computer'])} onAnchorDateChange={vi.fn()} onToggleListSelection={vi.fn()} onToggleTagSelection={vi.fn()} onShowAllSources={vi.fn()} />)
    expect(screen.getByRole('radio', { name: '显示全部日历' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '收集箱' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: '工作任务' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: '电脑前' })).toBeChecked()
  })

  it('treats hidden lists as an active source filter until all sources are restored', () => {
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={tags} hiddenListIds={new Set(['work'])} selectedListIds={new Set()} selectedTagIds={new Set()} onAnchorDateChange={vi.fn()} onToggleListSelection={vi.fn()} onToggleTagSelection={vi.fn()} onShowAllSources={vi.fn()} />)

    expect(screen.getByRole('radio', { name: '显示全部日历' })).not.toBeChecked()
  })

  it('uses the configured first day for mini-calendar headings and cells', () => {
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={tags} weekStartsOn={1} selectedListIds={new Set()} selectedTagIds={new Set()} onAnchorDateChange={vi.fn()} onToggleListSelection={vi.fn()} onToggleTagSelection={vi.fn()} onShowAllSources={vi.fn()} />)

    expect(screen.getAllByRole('columnheader').map((element) => element.textContent)).toEqual(['一', '二', '三', '四', '五', '六', '日'])
    expect(screen.getAllByRole('gridcell')[0]).toHaveAccessibleName('2026年6月29日')
  })

  it('shows child tags as nested calendar sources', () => {
    const nestedTags: TagDTO[] = [
      { id: 'work', name: '工作', color: '#3974F6', parentTagId: null, position: 0, pinned: false },
      { id: 'urgent', name: '紧急', color: '#F97316', parentTagId: 'work', position: 0, pinned: false }
    ]
    render(<CalendarSidePanel anchorDate={new Date(2026, 6, 18)} lists={lists} tags={nestedTags} selectedListIds={new Set()} selectedTagIds={new Set()} onAnchorDateChange={vi.fn()} onToggleListSelection={vi.fn()} onToggleTagSelection={vi.fn()} onShowAllSources={vi.fn()} />)

    expect(screen.getByRole('checkbox', { name: '工作' })).not.toHaveStyle({ paddingLeft: '29px' })
    expect(screen.getByRole('checkbox', { name: '紧急' })).toHaveStyle({ paddingLeft: '29px' })
  })
})
