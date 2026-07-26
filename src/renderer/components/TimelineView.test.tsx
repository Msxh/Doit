import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import TimelineView, { timelineVisibleColumns } from './TimelineView'

function task(id: string, title: string, overrides: Partial<TaskDTO> = {}): TaskDTO {
  return {
    id, listId: 'work', parentTaskId: null, sectionId: null, parentPath: [], title, description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none',
    pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai',
    repeatRule: null, position: 1, revision: 1, createdAt: '2026-07-14T00:00:00.000Z',
    updatedAt: '2026-07-14T00:00:00.000Z', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [], ...overrides
  }
}

function renderTimeline(tasks: TaskDTO[], overrides: Partial<React.ComponentProps<typeof TimelineView>> = {}) {
  return render(<TimelineView
    title="发布计划"
    scope={{ kind: 'list', listId: 'work' }}
    tasks={tasks}
    timelineScale="day"
    loading={false}
    onTimelineScaleChange={vi.fn(async () => undefined)}
    onSelect={vi.fn()}
    timeZone="Asia/Shanghai"
    {...overrides}
  />)
}

describe('TimelineView', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-21T04:00:00.000Z'))
  })

  afterEach(() => vi.useRealTimers())

  it('renders scheduled entries, omits unscheduled tasks, and opens details', () => {
    const onSelect = vi.fn()
    renderTimeline([
      task('invalid', '异常范围', { startAt: '2026-07-20T10:00:00.000Z', dueAt: '2026-07-18T10:00:00.000Z' }),
      task('repeat', '每日复盘', { localDate: '2026-07-19', repeatRule: { rrule: 'FREQ=DAILY', mode: 'scheduled' } }),
      task('none', '稍后安排')
    ], { onSelect })

    expect(screen.getByTitle('开始时间晚于截止时间，请打开详情修正')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '稍后安排' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '每日复盘' }))
    expect(onSelect).toHaveBeenCalledWith('repeat')
  })

  it('opens the shared task actions menu with Shift+F10', () => {
    renderTimeline([task('menu', '时间线菜单任务', { localDate: '2026-07-21' })], { onDuplicateTask: vi.fn() })

    fireEvent.keyDown(screen.getByRole('button', { name: '时间线菜单任务' }), { key: 'F10', shiftKey: true })

    expect(screen.getByRole('menu', { name: '任务操作：时间线菜单任务' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: '创建副本' })).toBeInTheDocument()
  })

  it('positions today as the second column and pages by the visible range', () => {
    const { container } = renderTimeline([task('future', '月底任务', { localDate: '2026-07-30' })])
    const dateLabels = () => [...container.querySelectorAll('.timeline-date-strip > span')].map((node) => node.textContent)
    expect(dateLabels()[0]).toBe('28')
    expect(dateLabels()).toHaveLength(9)

    fireEvent.click(screen.getByRole('button', { name: '今天' }))
    expect(dateLabels().slice(0, 3)).toEqual(['20', '21', '22'])

    fireEvent.click(screen.getByRole('button', { name: '下一组日期' }))
    expect(dateLabels()[0]).toBe('29')
    fireEvent.click(screen.getByRole('button', { name: '上一组日期' }))
    expect(dateLabels()[0]).toBe('20')
  })

  it('uses a readable day density instead of sharing the compressed week geometry', () => {
    expect(timelineVisibleColumns('day', 828)).toBe(9)
    expect(timelineVisibleColumns('week', 828)).toBe(18)
    expect(timelineVisibleColumns('day', 0)).toBe(9)
  })

  it('persists day and week density through the supplied preference callback', () => {
    const onTimelineScaleChange = vi.fn(async () => undefined)
    renderTimeline([task('dated', '任务', { localDate: '2026-07-21' })], { onTimelineScaleChange })

    fireEvent.click(screen.getByLabelText('时间线密度'))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '周' }))

    expect(onTimelineScaleChange).toHaveBeenCalledWith('week')
  })

  it('exposes the active density for pixel-specific task spacing', () => {
    const { container } = renderTimeline([task('dated', '表盘制作', { localDate: '2026-07-21' })], { timelineScale: 'week' })

    expect(container.querySelector('.ticktick-timeline')).toHaveAttribute('data-timeline-scale', 'week')
  })

  it('renders cross-month labels and collapses existing task groups', () => {
    renderTimeline([
      task('july', '七月任务', { localDate: '2026-07-31', sectionId: 'section-work' }),
      task('august', '八月任务', { localDate: '2026-08-01', sectionId: 'section-work' })
    ], {
      groupMode: 'custom',
      sections: [{ id: 'section-work', listId: 'work', name: '工作', position: 1 }]
    })

    expect(screen.getByText('7月')).toBeInTheDocument()
    expect(screen.getByText('8月')).toBeInTheDocument()
    const group = screen.getByRole('button', { name: '工作' })
    expect(group).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(group)
    expect(group).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: '七月任务' })).not.toBeInTheDocument()
  })

  it('keeps the navigation glyph before a concrete list identity', () => {
    const { container } = renderTimeline([], {
      activeList: {
        id: 'work', folderId: null, name: '工作任务', color: '#8b5e3c', icon: 'briefcase', system: false,
        position: 1, itemCount: 0, viewType: 'list', contentType: 'task', smartVisibility: 'all'
      }
    })

    const headerCopy = container.querySelector('.timeline-list-header .list-header-copy')
    expect(headerCopy?.querySelector('[data-ticktick-workspace-glyph="timeline"]')).toBeInTheDocument()
    expect(headerCopy?.querySelector('.timeline-list-header-identity')).toBeInTheDocument()
    expect(headerCopy?.lastElementChild).toHaveTextContent('发布计划')
  })

  it('does not repeat the inbox glyph in the inbox timeline header', () => {
    const { container } = renderTimeline([], {
      title: '收集箱',
      scope: { kind: 'smart', view: 'inbox' },
      activeList: {
        id: 'inbox', folderId: null, name: '收集箱', color: '#4F7DF3', icon: 'inbox', system: true,
        position: 0, itemCount: 0, viewType: 'list', contentType: 'mixed', smartVisibility: 'all'
      }
    })

    const headerCopy = container.querySelector('.timeline-list-header .list-header-copy')
    expect(headerCopy?.querySelector('[data-ticktick-workspace-glyph="timeline"]')).toBeInTheDocument()
    expect(headerCopy?.querySelector('.timeline-list-header-identity')).toBeNull()
    expect(headerCopy?.lastElementChild).toHaveTextContent('收集箱')
  })
})
