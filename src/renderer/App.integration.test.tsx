import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { useAppStore } from './store'
import { createDefaultQuadrantRules } from '../shared/quadrant'
import type { ViewPreferenceDTO } from '../shared/types'

const appTestState = vi.hoisted(() => ({
  lists: [] as any[],
  tasks: [{
    id: 'task', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '任务', description: { type: 'doc', content: [{ type: 'paragraph' }] }, descriptionText: '', status: 'active', priority: 'none', pinned: false,
    startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
    createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null as string | null, deletedAt: null, tags: [], checkItems: [], reminders: []
  }],
  tags: [{ id: 'tag-low', name: '低重要', color: '#4699F5', parentTagId: null, position: 0, pinned: false }],
  detailSections: [] as Array<{ id: string; listId: string; name: string; position: number }>,
  habits: [] as any[],
  habitCheckIns: [] as any[],
  habitsEnabled: true,
  features: { quadrant: true, calendar: true, focus: true, habits: true, search: true, order: ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] },
  appearance: undefined as any,
  databaseHealthy: true,
  databaseHealthError: false,
  entityChangedListener: null as null | ((event: { entity: string; id: string }) => void),
  openSettingsListener: null as null | (() => void),
  preference: { scope: { kind: 'smart', view: 'today' }, layout: 'list', timelineScale: 'day', groupMode: 'none', sortMode: 'manual', sortDirection: 'asc', showCompleted: true, showDetails: true, showCheckItems: true, dateDisplayMode: 'task-time' } as ViewPreferenceDTO,
  updateViewPreference: vi.fn(async (_scope: unknown, patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>) => ({ ok: true as const, data: { ...appTestState.preference, ...patch } })),
  filterUpdate: vi.fn(),
  settingsUpdate: vi.fn(),
  invalidateQueries: vi.fn(async () => undefined),
  setQueryData: vi.fn((key: any[], value: any) => {
    if (key[0] === 'view-preference' && typeof value === 'object' && value !== null) appTestState.preference = value as typeof appTestState.preference
  })
}))

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    const key = queryKey[0]
    const data = key === 'lists' ? { folders: [], lists: appTestState.lists, smartCounts: { inbox: 0, today: 0, tomorrow: 0, next7: 0, all: 0, completed: 0, abandoned: 0, trash: 0 } }
      : key === 'tags' ? appTestState.tags
        : key === 'filters' ? []
          : key === 'sections' ? queryKey[1] === 'detail' ? appTestState.detailSections : []
        : key === 'samples' ? { available: true, installed: false, promptPending: false }
          : key === 'view-preference' ? appTestState.preference
        : key === 'settings' ? { theme: 'light', globalShortcut: 'Ctrl+Shift+A', launchAtLogin: false, notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1, quadrantRules: createDefaultQuadrantRules(), features: appTestState.features, appearance: appTestState.appearance }
          : key === 'database-health' ? appTestState.databaseHealthy
            : key === 'tasks' ? appTestState.tasks
              : key === 'habits' ? appTestState.habits
                : key === 'habit-checkins' ? appTestState.habitCheckIns
              : key === 'notes' ? []
                : key === 'search' ? { tasks: [], lists: [] }
                  : key === 'task-detail' ? appTestState.tasks[0] : undefined
    return { data, isLoading: false, isFetching: false, isError: key === 'database-health' && appTestState.databaseHealthError, refetch: vi.fn(async () => ({ isError: false })) }
  },
  useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  useQueryClient: () => ({
    invalidateQueries: appTestState.invalidateQueries,
    fetchQuery: vi.fn(),
    getQueryData: vi.fn((key: unknown[]) => key[0] === 'view-preference' ? appTestState.preference : key[0] === 'settings' ? { theme: 'light', globalShortcut: 'Ctrl+Shift+A', launchAtLogin: false, notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1, features: appTestState.features } : undefined),
    setQueryData: appTestState.setQueryData
  })
}))

vi.mock('./components/TitleBar', () => ({ default: ({ onSearch, showNavigationToggle, navigationOpen, navigationButtonRef, onToggleNavigation }: any) => <div data-testid="titlebar"><button onClick={onSearch}>顶栏搜索</button>{showNavigationToggle && <button ref={navigationButtonRef} aria-label={navigationOpen ? '收起任务导航' : '展开任务导航'} onClick={onToggleNavigation}>导航</button>}</div> }))
vi.mock('./components/ActivityRail', () => ({ default: ({ onTasks, onQuadrant, onCalendar, onSettings, onOrderChange, sortingDisabled }: any) => <nav><button onClick={onTasks}>任务模块</button><button onClick={onQuadrant}>四象限模块</button><button onClick={onCalendar}>日历模块</button><button onClick={onSettings}>设置入口</button><button disabled={sortingDisabled} onClick={() => void onOrderChange(['habits', 'tasks', 'quadrant', 'focus', 'calendar', 'search'])}>调整功能排序</button></nav> }))
vi.mock('./components/Sidebar', () => ({ default: ({ onAddList, onCreateFilter, onEditFilter, onToggleFilterPinned, onNavigate, onNavigateScope, smartCounts }: any) => <aside className="sidebar"><button aria-current="page" onClick={() => onNavigate('today')}>今天导航</button><button onClick={() => onNavigateScope({ kind: 'tag', tagId: 'tag-low' })}>低重要导航</button><span>今天计数：{smartCounts?.today ?? 0}</span><button onClick={onAddList}>添加清单</button><button onClick={onCreateFilter}>新建过滤器</button><button onClick={() => onEditFilter({ id: 'filter-one', name: '本周重点', expression: { kind: 'condition', field: 'keyword', operator: 'contains', value: '重点' }, position: 0, pinned: false, createdAt: '', updatedAt: '' })}>编辑过滤器</button><button onClick={() => void onToggleFilterPinned({ id: 'filter-one', name: '本周重点', expression: { kind: 'condition', field: 'keyword', operator: 'contains', value: '重点' }, position: 0, pinned: false, createdAt: '', updatedAt: '' }, true)}>置顶过滤器</button></aside> }))
vi.mock('./components/ListPane', () => ({ default: ({ tasks, habitEntries = [], onSelect, onToggleCompletion, onCreateTask }: any) => <div>列表视图<button onClick={() => void onCreateTask({ title: '标签中新建任务' })}>标签页新增任务</button>{tasks.map((task: any) => <span key={task.id}><button onClick={() => onSelect({ kind: 'task', id: task.id })}>{task.title}</button><button aria-label={`切换完成：${task.title}`} onClick={() => onToggleCompletion(task)}>切换</button></span>)}{habitEntries.map((entry: any) => <span key={entry.id}>智能习惯：{entry.habit.name}</span>)}</div> }))
vi.mock('./components/DetailPanel', () => ({ default: ({ open, presentation, sections = [] }: { open: boolean; presentation?: string; sections?: Array<{ id: string; name: string }> }) => open ? <div role="dialog" aria-label="任务详情" data-presentation={presentation}>详情{sections.map((section) => <span key={section.id}>{section.name}</span>)}</div> : null }))
vi.mock('./components/CalendarView', () => ({ default: ({ onModalOpenChange }: { onModalOpenChange: (open: boolean) => void }) => <><aside aria-label="日历导航">日历筛选</aside><button onClick={() => onModalOpenChange(true)}>打开日历模态</button></> }))
vi.mock('./components/SearchDialog', () => ({ default: ({ open, commands = [] }: { open: boolean; commands?: Array<{ id: string; label: string; run: () => void }> }) => open ? <div role="dialog" aria-label="搜索">搜索{commands.map((command) => <button key={command.id} onClick={command.run}>{command.label}</button>)}</div> : null }))
vi.mock('./components/SettingsDialog', () => ({ default: ({ open, initialTab }: { open: boolean; initialTab?: string }) => open ? <div role="dialog" aria-label="设置">设置<span>{initialTab}</span></div> : null }))
vi.mock('./components/ListSettingsDialog', () => ({ default: ({ open }: { open: boolean }) => open ? <div role="dialog" aria-label="清单设置">清单设置</div> : null }))
vi.mock('./components/FilterCreateDialog', () => ({ default: ({ filter, onClose }: { filter?: { name: string } | null; onClose: () => void }) => <div role="dialog" aria-label={filter ? '编辑过滤器' : '添加过滤器'}>{filter?.name}<button onClick={onClose}>关闭过滤器</button></div> }))
vi.mock('./components/QuadrantView', () => ({ default: ({ onSelect }: { onSelect: (id: string) => void }) => <div>四象限视图<button onClick={() => onSelect('task')}>四象限任务</button></div> }))
vi.mock('./components/QuadrantRulesDialog', () => ({ default: () => null }))
vi.mock('./components/SearchResultsView', () => ({ default: () => <div>搜索结果</div> }))
vi.mock('./components/BoardView', () => ({ default: ({ listId }: { listId?: string | null }) => <div>看板<span data-testid="board-list-id">{listId ?? ''}</span></div> }))
vi.mock('./components/TimelineView', () => ({ default: ({ scope, onTimelineScaleChange }: any) => <div>时间线<span data-testid="timeline-scope">{JSON.stringify(scope)}</span><button onClick={() => void onTimelineScaleChange('week')}>切换时间线密度</button><button>时间线今天</button></div> }))
vi.mock('./components/Toast', () => ({ default: () => null }))
vi.mock('./components/RecoveryScreen', () => ({ default: () => <div>恢复</div> }))

beforeEach(() => {
  appTestState.lists = []
  appTestState.tasks = [{
    id: 'task', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '任务', description: { type: 'doc', content: [{ type: 'paragraph' }] }, descriptionText: '', status: 'active', priority: 'none', pinned: false,
    startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
    createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
  }]
  appTestState.tags = [{ id: 'tag-low', name: '低重要', color: '#4699F5', parentTagId: null, position: 0, pinned: false }]
  appTestState.detailSections = []
  appTestState.habits = []
  appTestState.habitCheckIns = []
  appTestState.habitsEnabled = true
  appTestState.features = { quadrant: true, calendar: true, focus: true, habits: true, search: true, order: ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] }
  appTestState.appearance = undefined
  delete document.documentElement.dataset.colorTheme
  appTestState.entityChangedListener = null
  appTestState.openSettingsListener = null
  appTestState.databaseHealthy = true
  appTestState.databaseHealthError = false
  appTestState.preference = { scope: { kind: 'smart', view: 'today' }, layout: 'list', timelineScale: 'day', groupMode: 'none', sortMode: 'manual', sortDirection: 'asc', showCompleted: true, showDetails: true, showCheckItems: true, dateDisplayMode: 'task-time' }
  appTestState.invalidateQueries.mockClear()
  appTestState.updateViewPreference.mockReset()
  appTestState.updateViewPreference.mockResolvedValue({ ok: true, data: appTestState.preference })
  appTestState.filterUpdate.mockReset()
  appTestState.filterUpdate.mockResolvedValue({ ok: true, data: { id: 'filter-one', name: '本周重点', expression: { kind: 'condition', field: 'keyword', operator: 'contains', value: '重点' }, position: 0, pinned: true, createdAt: '', updatedAt: '' } })
  appTestState.settingsUpdate.mockReset()
  appTestState.settingsUpdate.mockImplementation(async (patch: any) => ({ ok: true, data: { theme: 'light', globalShortcut: 'Ctrl+Shift+A', launchAtLogin: false, notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1, features: { ...appTestState.features, ...patch.features } } }))
  appTestState.setQueryData.mockReset()
  appTestState.setQueryData.mockImplementation((key: any[], value: any) => {
    if (key[0] === 'view-preference' && typeof value === 'object' && value !== null) appTestState.preference = value as typeof appTestState.preference
  })
  useAppStore.setState({ view: 'today', listId: null, scope: { kind: 'smart', view: 'today' }, selection: null, detailOpen: false, searchOpen: false, settingsOpen: false, searchQuery: { kind: 'task', text: '' }, toast: null })
  setViewport(1280)
  Object.defineProperty(window, 'doit', { configurable: true, value: { tasks: {
    list: vi.fn(async () => ({ ok: true, data: appTestState.tasks })),
    create: vi.fn(async (input: { title: string, tags?: string[] }) => ({ ok: true, data: { ...appTestState.tasks[0], id: 'created-task', title: input.title, tags: (input.tags ?? []).map((id) => appTestState.tags.find((tag) => tag.id === id)).filter(Boolean) } })),
    complete: vi.fn(async () => ({ ok: true, data: { ...appTestState.tasks[0], status: 'completed', completedAt: '2026-07-14T12:00:00.000Z', revision: 2 } })),
    restore: vi.fn(async () => ({ ok: true, data: { ...appTestState.tasks[0], status: 'active', completedAt: null, revision: 2 } }))
  }, activities: { list: vi.fn(async () => ({ ok: true, data: { items: [], nextCursor: null } })) }, viewPreferences: {
    get: vi.fn(async () => ({ ok: true, data: appTestState.preference })),
    update: appTestState.updateViewPreference
  }, filters: { update: appTestState.filterUpdate }, settings: { update: appTestState.settingsUpdate }, events: {
    rendererReady: vi.fn(), onEntityChanged: vi.fn((listener: (event: { entity: string; id: string }) => void) => { appTestState.entityChangedListener = listener; return vi.fn() }), onQuickAdd: vi.fn(() => vi.fn()), onOpenTask: vi.fn(() => vi.fn()),
    onOpenSettings: vi.fn((listener: () => void) => { appTestState.openSettingsListener = listener; return vi.fn() })
  } } })
})

function setViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn(() => ({ matches: width <= 959, addEventListener: vi.fn(), removeEventListener: vi.fn() })) })
}

describe('App overlay coordination', () => {
  it('lets the task navigation divider resize and persist the shared navigation width', () => {
    window.localStorage.removeItem('doit.navigation-pane-width')
    const { unmount } = render(<App />)
    const divider = screen.getByRole('separator', { name: '调整导航栏宽度' })

    fireEvent.pointerDown(divider, { button: 0, clientX: 294 })
    fireEvent.pointerMove(document, { clientX: 358 })
    fireEvent.pointerUp(document)

    expect(document.documentElement.style.getPropertyValue('--sidebar-width')).toBe('308px')
    expect(window.localStorage.getItem('doit.navigation-pane-width')).toBe('308')
    fireEvent.keyDown(divider, { key: 'ArrowLeft' })
    expect(document.documentElement.style.getPropertyValue('--sidebar-width')).toBe('296px')
    unmount()
    window.localStorage.removeItem('doit.navigation-pane-width')
  })

  it('captures the pointer on task-workspace dividers so a drag can cross into the adjacent pane', () => {
    const { unmount } = render(<App />)
    const navigationDivider = screen.getByRole('separator', { name: '调整导航栏宽度' })
    const taskDivider = screen.getByRole('separator', { name: '调整任务列表宽度' })
    const captureNavigationPointer = vi.fn()
    const captureTaskPointer = vi.fn()
    Object.defineProperty(navigationDivider, 'setPointerCapture', { configurable: true, value: captureNavigationPointer })
    Object.defineProperty(taskDivider, 'setPointerCapture', { configurable: true, value: captureTaskPointer })

    fireEvent.pointerDown(navigationDivider, { button: 0, clientX: 294, pointerId: 11 })
    fireEvent.pointerUp(document)
    fireEvent.pointerDown(taskDivider, { button: 0, clientX: 504, pointerId: 12 })
    fireEvent.pointerUp(document)

    expect(captureNavigationPointer).toHaveBeenCalledWith(11)
    expect(captureTaskPointer).toHaveBeenCalledWith(12)
    unmount()
  })

  it('lets the task list pane grow from its divider and restores the chosen width', () => {
    window.localStorage.removeItem('doit.task-pane-width')
    const { container, unmount } = render(<App />)
    const main = container.querySelector('#main-content') as HTMLElement
    const divider = screen.getByRole('separator', { name: '调整任务列表宽度' })

    Object.defineProperty(main, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ width: 1280, left: 0, right: 1280, top: 0, bottom: 720, height: 720, x: 0, y: 0, toJSON: () => ({}) })
    })

    fireEvent.pointerDown(divider, { button: 0, clientX: 504 })
    fireEvent.pointerMove(document, { clientX: 760 })
    fireEvent.pointerUp(document)

    expect(main.style.getPropertyValue('--task-pane-width')).toBe('760px')
    expect(window.localStorage.getItem('doit.task-pane-width')).toBe('760')

    fireEvent.keyDown(divider, { key: 'ArrowLeft' })
    expect(main.style.getPropertyValue('--task-pane-width')).toBe('748px')

    unmount()
    const restored = render(<App />).container.querySelector('#main-content') as HTMLElement
    expect(restored.style.getPropertyValue('--task-pane-width')).toBe('748px')
    window.localStorage.removeItem('doit.task-pane-width')
  })

  it('keeps a visible workspace remainder when a task-pane divider is adjusted with the keyboard', () => {
    window.localStorage.removeItem('doit.task-pane-width')
    const { container, unmount } = render(<App />)
    const main = container.querySelector('#main-content') as HTMLElement
    const divider = screen.getByRole('separator', { name: '调整任务列表宽度' })

    Object.defineProperty(main, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ width: 580, left: 0, right: 580, top: 0, bottom: 720, height: 720, x: 0, y: 0, toJSON: () => ({}) })
    })

    fireEvent.keyDown(divider, { key: 'End' })
    expect(main.style.getPropertyValue('--task-pane-width')).toBe('380px')
    expect(window.localStorage.getItem('doit.task-pane-width')).toBe('380')

    unmount()
    window.localStorage.removeItem('doit.task-pane-width')
  })

  it('keeps sidebar task details inside the workspace so the active view is resized instead of covered', () => {
    const { container } = render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '任务' }))

    const workspace = container.querySelector('.workspace')
    expect(workspace?.querySelector(':scope > [role="dialog"]')).toBe(screen.getByRole('dialog', { name: '任务详情' }))
  })

  it('opens task details from the quadrant as a centered modal', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '四象限模块' }))
    fireEvent.click(screen.getByRole('button', { name: '四象限任务' }))

    expect(screen.getByRole('dialog', { name: '任务详情' })).toHaveAttribute('data-presentation', 'modal')
  })

  it('opens filter configuration directly from the sidebar', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '新建过滤器' }))

    expect(screen.getByRole('dialog', { name: '添加过滤器' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: '设置' })).not.toBeInTheDocument()
  })

  it('opens an existing filter in edit mode from the sidebar', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '编辑过滤器' }))

    expect(screen.getByRole('dialog', { name: '编辑过滤器' })).toHaveTextContent('本周重点')
  })

  it('persists sidebar filter pinning and reports failures without changing local state', async () => {
    const { unmount } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '置顶过滤器' }))
    await waitFor(() => expect(appTestState.filterUpdate).toHaveBeenCalledWith('filter-one', { pinned: true }))
    expect(appTestState.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['filters'] })
    unmount()

    appTestState.filterUpdate.mockResolvedValueOnce({ ok: false, error: { code: 'DATABASE_ERROR', message: '写入失败' } })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '置顶过滤器' }))
    await waitFor(() => expect(useAppStore.getState().toast?.message).toBe('过滤器置顶更新失败：写入失败'))
  })

  it('passes the current tag to a task created after navigating into a tag view', async () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '低重要导航' }))
    fireEvent.click(screen.getByRole('button', { name: '标签页新增任务' }))

    await waitFor(() => expect(window.doit.tasks.create).toHaveBeenCalledWith(expect.objectContaining({
      title: '标签中新建任务',
      tags: ['tag-low']
    })))
  })

  it('shows only the recovery screen when the database health check fails', () => {
    appTestState.databaseHealthy = false
    render(<App />)
    expect(screen.getByText('恢复')).toBeInTheDocument()
    expect(screen.queryByText('列表视图')).not.toBeInTheDocument()
  })

  it('shows the recovery screen when the health check cannot complete', () => {
    appTestState.databaseHealthError = true
    render(<App />)
    expect(screen.getByText('恢复')).toBeInTheDocument()
  })

  it('replaces list settings with search and marks the shell inert', () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '添加清单' }))
    expect(screen.getByRole('dialog', { name: '清单设置' })).toBeInTheDocument()
    expect(container.querySelector('.app-shell-background')).toHaveAttribute('inert')
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.queryByRole('dialog', { name: '清单设置' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '搜索' })).toBeInTheDocument()
  })

  it('closes list settings before handling an external settings event', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '添加清单' }))
    act(() => appTestState.openSettingsListener?.())
    expect(screen.queryByRole('dialog', { name: '清单设置' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '设置' })).toBeInTheDocument()
  })

  it('opens settings with Ctrl+comma', () => {
    render(<App />)
    fireEvent.keyDown(window, { key: ',', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: '设置' })).toBeInTheDocument()
  })

  it('opens personal information directly from the activity avatar entry', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '设置入口' }))
    expect(screen.getByRole('dialog', { name: '设置' })).toHaveTextContent('profile')
  })

  it('optimistically applies and persists a custom activity rail order', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '调整功能排序' }))

    expect(appTestState.setQueryData).toHaveBeenCalledWith(['settings'], expect.objectContaining({
      features: expect.objectContaining({ order: ['habits', 'tasks', 'quadrant', 'focus', 'calendar', 'search'] })
    }))
    await waitFor(() => expect(appTestState.settingsUpdate).toHaveBeenCalledWith({ features: { order: ['habits', 'tasks', 'quadrant', 'focus', 'calendar', 'search'] } }))
  })

  it('rolls back the optimistic activity order when persistence fails', async () => {
    appTestState.settingsUpdate.mockResolvedValueOnce({ ok: false, error: { code: 'DATABASE_ERROR', message: '无法保存' } })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '调整功能排序' }))

    await waitFor(() => expect(appTestState.setQueryData).toHaveBeenLastCalledWith(['settings'], expect.objectContaining({
      features: expect.objectContaining({ order: ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] })
    })))
    expect(useAppStore.getState().toast?.message).toBe('功能排序保存失败：无法保存')
  })

  it('blocks another reorder while the first activity order is saving', async () => {
    let finishSave!: (value: unknown) => void
    appTestState.settingsUpdate.mockImplementationOnce(() => new Promise((resolve) => { finishSave = resolve }))
    render(<App />)
    const reorder = screen.getByRole('button', { name: '调整功能排序' })

    fireEvent.click(reorder)
    fireEvent.click(reorder)
    expect(appTestState.settingsUpdate).toHaveBeenCalledOnce()
    expect(reorder).toBeDisabled()

    await act(async () => finishSave({ ok: true, data: { theme: 'light', globalShortcut: 'Ctrl+Shift+A', launchAtLogin: false, notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1, features: appTestState.features } }))
    await waitFor(() => expect(reorder).toBeEnabled())
  })

  it('turns a rejected global shortcut into a direct shortcut-settings recovery action', () => {
    render(<App />)

    act(() => appTestState.entityChangedListener?.({ entity: 'settings', id: 'shortcut-unavailable' }))

    const toast = useAppStore.getState().toast
    expect(toast).toMatchObject({
      message: '全局快捷键无效或被其他应用占用，请在设置中更换。',
      actionLabel: '打开设置'
    })
    expect(toast?.action).toBeTypeOf('function')
    act(() => toast?.action?.())
    expect(useAppStore.getState().settingsOpen).toBe(true)
  })

  it('eagerly refetches calendar data after a task entity change', () => {
    render(<App />)

    act(() => appTestState.entityChangedListener?.({ entity: 'task', id: 'task' }))

    expect(appTestState.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['calendar'], refetchType: 'all' })
  })

  it('keeps the fixed title bar outside the inert application shell while settings are open', () => {
    const { container } = render(<App />)
    fireEvent.keyDown(window, { key: ',', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: '设置' })).toBeInTheDocument()
    expect(screen.getByTestId('titlebar').closest('.app-shell-background')).toBeNull()
    expect(container.querySelector('.app-shell-background')).toHaveAttribute('inert')
  })

  it('exposes the selected appearance palette to the application shell', async () => {
    appTestState.appearance = { colorTheme: 'rose', accentColor: '#E88491', interfaceStyle: 'classic', density: 'comfortable', completedTaskStyle: 'line-through' }
    render(<App />)
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-color-theme', 'rose'))
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe('#E88491')
    expect(document.documentElement.style.getPropertyValue('--primary-hover')).toBe('color-mix(in srgb, #E88491 86%, #000)')
    expect(document.documentElement.style.getPropertyValue('--primary-ink')).toBe('color-mix(in srgb, #E88491 78%, var(--text))')
    expect(document.documentElement.style.getPropertyValue('--activity-rail-background')).toBe('#E88491')
    expect(document.documentElement.style.getPropertyValue('--sidebar-background')).toBe('color-mix(in srgb, #E88491 14%, var(--surface))')
    expect(document.documentElement.style.getPropertyValue('--sidebar-active-background')).toBe('color-mix(in srgb, #E88491 27%, var(--surface))')
    expect(document.documentElement.style.getPropertyValue('--color-content-surface')).toBe('color-mix(in srgb, color-mix(in srgb, #E88491 6%, var(--surface)) 90%, transparent)')
    expect(document.documentElement.style.getPropertyValue('--color-detail-surface')).toBe('color-mix(in srgb, color-mix(in srgb, #E88491 6%, var(--surface)) 90%, transparent)')
  })

  it('uses a pale activity rail and pure-white task surfaces for the default white colour theme', async () => {
    appTestState.appearance = { colorTheme: 'blue', accentColor: '#3974F6', interfaceStyle: 'classic', density: 'comfortable', completedTaskStyle: 'line-through' }
    render(<App />)

    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-color-theme', 'blue'))
    expect(document.documentElement.style.getPropertyValue('--activity-rail-background')).toBe('#F9F9F9')
    expect(document.documentElement.style.getPropertyValue('--activity-rail-border')).toBe('var(--border)')
    expect(document.documentElement.style.getPropertyValue('--sidebar-background')).toBe('#FFFFFF')
    expect(document.documentElement.style.getPropertyValue('--sidebar-footer-background')).toBe('#FFFFFF')
    expect(document.documentElement.style.getPropertyValue('--color-content-surface')).toBe('#FFFFFF')
    expect(document.documentElement.style.getPropertyValue('--color-detail-surface')).toBe('#FFFFFF')
    expect(document.documentElement.style.getPropertyValue('--sidebar-active-color')).toBe('var(--text)')
  })

  it('uses image theme contrast tokens while preserving the saved task accent', async () => {
    appTestState.appearance = { colorTheme: 'mint', accentColor: '#36C5AA', interfaceStyle: 'classic', density: 'comfortable', completedTaskStyle: 'line-through', themeSource: 'image', backgroundPreset: 'city-tokyo' }
    render(<App />)

    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme-source', 'image'))
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-background', 'custom'))
      expect(document.documentElement).toHaveAttribute('data-background-preset', 'city-tokyo')
      expect(document.documentElement.style.getPropertyValue('--primary')).toBe('#36C5AA')
      expect(document.documentElement).toHaveAttribute('data-sidebar-tone', 'dark')
      expect(document.documentElement.style.getPropertyValue('--image-content-surface')).toBe('color-mix(in srgb, #FFF9FB 89%, transparent)')
      expect(document.documentElement.style.getPropertyValue('--image-detail-surface')).toBe('color-mix(in srgb, #FFF9FB 90%, transparent)')
      expect(document.documentElement.style.getPropertyValue('--image-sidebar-scrim')).toBe('rgb(8 18 22 / 54%)')
      expect(document.documentElement.style.getPropertyValue('--image-sidebar-blur')).toBe('8px')
      expect(document.documentElement.style.getPropertyValue('--image-content-blur')).toBe('3px')
      expect(document.documentElement.style.getPropertyValue('--image-content-text')).toBe('#342A31')
      expect(document.documentElement.style.getPropertyValue('--app-background-image')).toContain('city-tokyo.webp')
  })

  it('uses a dark-text, bright glass navigation layer for light image presets', async () => {
    appTestState.appearance = { colorTheme: 'mint', accentColor: '#36C5AA', interfaceStyle: 'classic', density: 'comfortable', completedTaskStyle: 'line-through', themeSource: 'image', backgroundPreset: 'city-newyork' }
    render(<App />)

    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-background-preset', 'city-newyork'))
    expect(document.documentElement).toHaveAttribute('data-sidebar-tone', 'light')
    expect(document.documentElement.style.getPropertyValue('--image-sidebar-scrim')).toBe('color-mix(in srgb, #FFFAF7 72%, transparent)')
    expect(document.documentElement.style.getPropertyValue('--image-sidebar-text')).toBe('#382B25')
    expect(document.documentElement.style.getPropertyValue('--image-sidebar-blur')).toBe('16px')
    expect(document.documentElement.style.getPropertyValue('--image-content-blur')).toBe('4px')
  })

  it('wires Ctrl+K commands to application navigation and settings', () => {
    render(<App />)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    fireEvent.click(screen.getByRole('button', { name: '打开设置' }))
    expect(screen.queryByRole('dialog', { name: '搜索' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '设置' })).toBeInTheDocument()
  })

  it('feeds habits enabled for today into the smart task list', () => {
    appTestState.habits = [{
      id: 'read', name: '阅读', encouragement: '', icon: '📖', color: '#5B8FF9', section: 'evening',
      frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2000-01-01', endDate: null }, checkInMode: 'complete', targetAmount: 1, unit: '次',
      reminderTimes: [], showInToday: true, showInNext7: true, logsEnabled: true, checkedStyle: 'check', position: 1, archivedAt: null, createdAt: '', updatedAt: ''
    }]
    render(<App />)
    expect(screen.getByText('智能习惯：阅读')).toBeInTheDocument()
    expect(screen.getByText('今天计数：1')).toBeInTheDocument()
  })

  it('removes smart-list habit entries and counts when the habit feature is disabled', () => {
    appTestState.habits = [{
      id: 'read', name: '阅读', encouragement: '', icon: '📖', color: '#5B8FF9', section: 'evening',
      frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2000-01-01', endDate: null }, checkInMode: 'complete', targetAmount: 1, unit: '次',
      reminderTimes: [], showInToday: true, showInNext7: true, logsEnabled: true, checkedStyle: 'check', position: 1, archivedAt: null, createdAt: '', updatedAt: ''
    }]
    appTestState.habitsEnabled = false
    appTestState.features = { ...appTestState.features, habits: false }
    render(<App />)
    expect(screen.queryByText('智能习惯：阅读')).not.toBeInTheDocument()
    expect(screen.getByText('今天计数：0')).toBeInTheDocument()
  })

  it('leaves a workspace immediately when that feature is disabled in settings', async () => {
    appTestState.features = { ...appTestState.features, calendar: false }
    useAppStore.setState({ view: 'calendar', scope: { kind: 'smart', view: 'calendar' } })

    render(<App />)

    await waitFor(() => expect(screen.getByText('列表视图')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: '打开日历模态' })).not.toBeInTheDocument()
  })

  it('blocks global search while a calendar-owned modal is active', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '日历模块' }))
    fireEvent.click(screen.getByRole('button', { name: '打开日历模态' }))
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.queryByRole('dialog', { name: '搜索' })).not.toBeInTheDocument()
  })

  it('replaces task navigation with TickTick calendar navigation', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '日历模块' }))

    expect(screen.getByRole('complementary', { name: '日历导航' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '今天导航' })).not.toBeInTheDocument()
  })

  it('loads the selected task list sections for a detail opened from a smart list', async () => {
    appTestState.detailSections = [{ id: 'inbox-section', listId: 'inbox', name: '收集箱分组', position: 1 }]
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '任务' }))

    await waitFor(() => expect(screen.getByRole('dialog', { name: '任务详情' })).toHaveTextContent('收集箱分组'))
  })

  it('closes the drawer when its selected entity disappears', async () => {
    const { rerender } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '任务' }))
    expect(screen.getByRole('dialog', { name: '任务详情' })).toBeInTheDocument()
    appTestState.tasks = []
    rerender(<App />)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '任务详情' })).not.toBeInTheDocument())
  })

  it('keeps the task drawer open when a child popover consumes Escape', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '任务' }))
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    escape.preventDefault()
    window.dispatchEvent(escape)
    expect(screen.getByRole('dialog', { name: '任务详情' })).toBeInTheDocument()
  })

  it.each([760, 959])('uses overlay navigation with focus return at %ipx', async (width) => {
    setViewport(width)
    render(<App />)
    const toggle = screen.getByRole('button', { name: '展开任务导航' })
    expect(screen.queryByRole('button', { name: '今天导航' })).not.toBeInTheDocument()
    fireEvent.click(toggle)
    const today = screen.getByRole('button', { name: '今天导航' })
    await waitFor(() => expect(today).toHaveFocus())
    fireEvent.click(today)
    await waitFor(() => expect(toggle).toHaveFocus())
  })

  it('keeps task navigation persistent at 960px', () => {
    setViewport(960)
    render(<App />)
    expect(screen.getByRole('button', { name: '今天导航' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '展开任务导航' })).not.toBeInTheDocument()
  })

  it('switches the workspace layout immediately while the preference write is pending', async () => {
    let resolveWrite: ((value: { ok: true; data: typeof appTestState.preference }) => void) | undefined
    appTestState.updateViewPreference.mockImplementation(() => new Promise((resolve) => { resolveWrite = resolve }))
    const { rerender } = render(<App />)

    const more = screen.getByLabelText('更多操作')
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: '看板视图' }))

    rerender(<App />)
    expect(screen.getByText('看板')).toBeInTheDocument()

    await act(async () => resolveWrite?.({ ok: true, data: { ...appTestState.preference, layout: 'board' } }))
  })

  it('exposes an explicit expanded state when opening the layout switcher', () => {
    render(<App />)

    const more = screen.getByLabelText('更多操作')
    expect(more).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(more)

    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: '视图布局' })).toBeInTheDocument()
  })

  it('opens the layout switcher from the pointer press used by the frameless desktop shell', () => {
    render(<App />)

    const more = screen.getByLabelText('更多操作')
    fireEvent.pointerDown(more)

    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: '视图布局' })).toBeInTheDocument()
  })

  it('opens the layout switcher from a mouse press when pointer events are unavailable', () => {
    render(<App />)

    const more = screen.getByLabelText('更多操作')
    fireEvent.mouseDown(more)

    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: '视图布局' })).toBeInTheDocument()
  })

  it('does not close the layout switcher when a pointer press is followed by an accessibility click', () => {
    render(<App />)

    const more = screen.getByLabelText('更多操作')
    fireEvent.pointerDown(more)
    fireEvent.click(more, { detail: 0 })

    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('group', { name: '视图布局' })).toBeInTheDocument()
  })

  it('opens grouping and sorting choices in nested menus instead of browser selects', () => {
    render(<App />)

    fireEvent.click(screen.getByLabelText('分组与排序'))

    expect(screen.queryByRole('combobox', { name: '分组方式' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: '排序方式' })).not.toBeInTheDocument()
    const group = screen.getByRole('button', { name: '分组：无' })
    fireEvent.click(group)
    expect(screen.getByRole('menu', { name: '分组方式' })).toBeVisible()
    expect(screen.getByRole('menuitemradio', { name: '无' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(screen.getByRole('button', { name: '排序：自定义' }))
    expect(screen.getByRole('menu', { name: '排序方式' })).toBeVisible()
    expect(screen.getByRole('menuitemradio', { name: '自定义' })).toHaveAttribute('aria-checked', 'true')
  })

  it('keeps sharing out of the more menu and opens display settings as a dialog', () => {
    render(<App />)
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.queryByRole('button', { name: '共享' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '显示设置' }))
    expect(screen.getByRole('dialog', { name: '显示设置' })).toBeVisible()
  })

  it('shows list activity only for inbox and opens the right-side activity panel', async () => {
    const { unmount } = render(<App />)
    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.queryByRole('button', { name: '清单动态' })).not.toBeInTheDocument()
    unmount()

    useAppStore.setState({ view: 'inbox', scope: { kind: 'smart', view: 'inbox' } })
    render(<App />)
    fireEvent.click(screen.getByLabelText('更多操作'))
    fireEvent.click(screen.getByRole('button', { name: '清单动态' }))
    expect(await screen.findByRole('heading', { name: '清单动态' })).toBeVisible()
  })

  it('keeps workspace menu rows out of the list-settings view-option layout', () => {
    render(<App />)
    fireEvent.click(screen.getByLabelText('更多操作'))

    const completed = screen.getByRole('button', { name: '隐藏已完成' })
    expect(completed.closest('.view-options')).toBeNull()
    expect(completed.closest('.view-preference-options')).not.toBeNull()
  })

  it('opens the system print flow from the task display menu', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    render(<App />)
    fireEvent.click(screen.getByLabelText('更多操作'))
    fireEvent.click(screen.getByRole('button', { name: '打印' }))
    expect(print).toHaveBeenCalledOnce()
    print.mockRestore()
  })

  it('closes the layout switcher after choosing a workspace layout', () => {
    render(<App />)
    const more = screen.getByLabelText('更多操作')
    fireEvent.click(more)

    fireEvent.click(screen.getByRole('button', { name: '看板视图' }))

    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('group', { name: '视图布局' })).not.toBeInTheDocument()
  })

  it('offers the timeline layout in the mixed inbox scope', () => {
    appTestState.preference = { ...appTestState.preference, scope: { kind: 'smart', view: 'inbox' } }
    useAppStore.setState({ view: 'inbox', scope: { kind: 'smart', view: 'inbox' } })
    render(<App />)

    fireEvent.click(screen.getByLabelText('更多操作'))

    expect(screen.getByRole('button', { name: '时间线视图' })).toBeEnabled()
  })

  it('offers editable board sections for inbox but not for other smart views', () => {
    appTestState.preference = { ...appTestState.preference, layout: 'board', scope: { kind: 'smart', view: 'today' } }
    const { unmount } = render(<App />)

    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.queryByRole('button', { name: '添加分组' })).not.toBeInTheDocument()
    expect(screen.getByTestId('board-list-id')).toHaveTextContent('')
    unmount()

    appTestState.preference = { ...appTestState.preference, scope: { kind: 'smart', view: 'inbox' } }
    useAppStore.setState({ view: 'inbox', scope: { kind: 'smart', view: 'inbox' } })
    render(<App />)

    fireEvent.click(screen.getByLabelText('更多操作'))
    expect(screen.getByRole('button', { name: '添加分组' })).toBeVisible()
    expect(screen.getByTestId('board-list-id')).toHaveTextContent('inbox')
  })

  it('switches sidebar today to the today task scope', () => {
    useAppStore.setState({ view: 'all', scope: { kind: 'tag', tagId: 'tag-low' } })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '今天导航' }))

    expect(useAppStore.getState()).toMatchObject({ view: 'today', listId: null, scope: { kind: 'smart', view: 'today' }, selection: null, detailOpen: false })
  })

  it('keeps the current scope when using timeline today and persists density through view preferences', () => {
    const tagScope = { kind: 'tag' as const, tagId: 'tag-low' }
    appTestState.preference = { ...appTestState.preference, scope: tagScope, layout: 'timeline' }
    useAppStore.setState({ view: 'all', scope: tagScope })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '时间线今天' }))
    expect(useAppStore.getState().scope).toEqual(tagScope)
    fireEvent.click(screen.getByRole('button', { name: '切换时间线密度' }))
    expect(appTestState.updateViewPreference).toHaveBeenCalledWith(tagScope, expect.objectContaining({ timelineScale: 'week' }))
  })

  it('keeps the TickTick-unavailable timeline layout disabled in recent seven days', () => {
    appTestState.preference = { ...appTestState.preference, scope: { kind: 'smart', view: 'next7' }, layout: 'timeline' }
    useAppStore.setState({ view: 'next7', scope: { kind: 'smart', view: 'next7' } })

    render(<App />)
    fireEvent.click(screen.getByLabelText('更多操作'))

    expect(screen.getByRole('button', { name: '时间线视图' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '列表视图' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('列表视图')).toBeInTheDocument()
  })

  it('falls back to list for a note list without overwriting its stored layout', () => {
    appTestState.lists = [{
      id: 'notes', folderId: null, name: '笔记', color: '#6b7280', icon: 'notebook', system: false,
      position: 1, itemCount: 0, viewType: 'list', contentType: 'note', smartVisibility: 'all'
    }]
    appTestState.preference = { ...appTestState.preference, scope: { kind: 'list', listId: 'notes' }, layout: 'timeline' }
    useAppStore.setState({ view: 'all', listId: 'notes', scope: { kind: 'list', listId: 'notes' } })

    render(<App />)

    expect(screen.getByText('列表视图')).toBeInTheDocument()
    expect(screen.queryByText('时间线')).not.toBeInTheDocument()
    expect(appTestState.updateViewPreference).not.toHaveBeenCalled()
  })

  it('updates the completed section cache immediately after completing a task', async () => {
    useAppStore.setState({ view: 'all', scope: { kind: 'smart', view: 'all' } })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '切换完成：任务' }))
    await waitFor(() => expect(appTestState.setQueryData).toHaveBeenCalled())
    const updater = appTestState.setQueryData.mock.calls.at(-1)?.[1]
    expect(updater(appTestState.tasks)[0]).toMatchObject({ status: 'completed', revision: 2 })
  })

  it('updates the completed section cache immediately after restoring a task', async () => {
    appTestState.tasks = [{ ...appTestState.tasks[0], status: 'completed', completedAt: '2026-07-14T12:00:00.000Z' }]
    useAppStore.setState({ view: 'all', scope: { kind: 'smart', view: 'all' } })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '切换完成：任务' }))
    await waitFor(() => expect(appTestState.setQueryData).toHaveBeenCalled())
    const updater = appTestState.setQueryData.mock.calls.at(-1)?.[1]
    expect(updater(appTestState.tasks)[0]).toMatchObject({ status: 'active', completedAt: null, revision: 2 })
  })
})
