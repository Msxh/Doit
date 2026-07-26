import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListContentType, ViewPreferenceDTO } from '../../shared/types'
import TaskViewControls from './TaskViewControls'

const basePreference: ViewPreferenceDTO = {
  scope: { kind: 'list', listId: 'work' },
  layout: 'list',
  timelineScale: 'day',
  groupMode: 'none',
  sortMode: 'manual',
  sortDirection: 'asc',
  showCompleted: true,
  showDetails: true,
  showCheckItems: true,
  dateDisplayMode: 'task-time'
}

function renderControls(preference: ViewPreferenceDTO, options: { contentType?: ListContentType; canAddSection?: boolean; onAddSection?: () => void; onChange?: (patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>) => Promise<void> } = {}) {
  return render(<TaskViewControls preference={preference} scope={preference.scope} contentType={options.contentType ?? 'task'} showActivity={false} canAddSection={options.canAddSection} onChange={options.onChange ?? vi.fn(async () => undefined)} onAddSection={options.onAddSection} onOpenDisplaySettings={vi.fn()} onOpenActivity={vi.fn()} />)
}

describe('TaskViewControls section entry', () => {
  it('offers workspace layouts for the mixed inbox but not for note lists', () => {
    const inbox = renderControls({ ...basePreference, scope: { kind: 'smart', view: 'inbox' } }, { contentType: 'mixed' })
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.getByRole('button', { name: '时间线视图' })).toBeEnabled()
    inbox.unmount()

    const notes = renderControls({ ...basePreference, layout: 'timeline' }, { contentType: 'note' })
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.queryByRole('group', { name: '视图布局' })).not.toBeInTheDocument()
    expect(notes.container.firstElementChild).not.toHaveClass('timeline-layout-controls')
    expect(notes.container.firstElementChild).toHaveClass('list-layout-controls')
  })

  it.each(['today', 'next7'] as const)('disables the timeline layout for the smart %s view without writing a preference', (view) => {
    const onChange = vi.fn(async () => undefined)
    renderControls({ ...basePreference, scope: { kind: 'smart', view }, layout: 'timeline' }, { onChange })
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.getByRole('button', { name: '时间线视图' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '列表视图' })).toHaveAttribute('aria-pressed', 'true')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows add section only in the second view and opens the section composer', () => {
    const listView = renderControls(basePreference, { canAddSection: true, onAddSection: vi.fn() })
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.queryByRole('button', { name: '添加分组' })).not.toBeInTheDocument()
    listView.unmount()

    const onChange = vi.fn(async () => undefined)
    const onAddSection = vi.fn()
    renderControls({ ...basePreference, layout: 'board' }, { canAddSection: true, onChange, onAddSection })
    fireEvent.click(screen.getByLabelText('更多操作'))
    fireEvent.click(screen.getByRole('button', { name: '添加分组' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(onAddSection).toHaveBeenCalledOnce()
  })

  it('does not expose section creation for scopes without a writable list', () => {
    renderControls({ ...basePreference, layout: 'board' }, { canAddSection: false, onAddSection: vi.fn() })
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.queryByRole('button', { name: '添加分组' })).not.toBeInTheDocument()
  })

  it('uses compact title-bar positioning only when timeline is actually visible', () => {
    const timeline = renderControls({ ...basePreference, layout: 'timeline' })
    expect(timeline.container.firstElementChild).toHaveClass('timeline-layout-controls')
    timeline.unmount()

    const recent = renderControls({ ...basePreference, scope: { kind: 'smart', view: 'next7' }, layout: 'timeline' })
    expect(recent.container.firstElementChild).not.toHaveClass('timeline-layout-controls')
    expect(recent.container.firstElementChild).toHaveClass('list-layout-controls')
  })

  it('marks list and board layouts for pane-aware control positioning', () => {
    const list = renderControls({ ...basePreference, layout: 'list' })
    expect(list.container.firstElementChild).toHaveClass('list-layout-controls')
    list.unmount()

    const board = renderControls({ ...basePreference, layout: 'board' })
    expect(board.container.firstElementChild).toHaveClass('board-layout-controls')
  })

  it('keeps the secondary more-menu actions text-led instead of decorating every row with an icon', () => {
    renderControls(basePreference)
    fireEvent.click(screen.getByLabelText('更多操作'))

    const menu = screen.getByRole('menu', { name: '视图与显示选项' })
    expect(menu.querySelectorAll('.preference-menu-row > svg:not(.preference-state-indicator)')).toHaveLength(0)
  })
})
