import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Sidebar from './Sidebar'

describe('Sidebar', () => {
  const baseProps = {
    view: 'today' as const,
    listId: null,
    folders: [],
    lists: [{ id: 'inbox', folderId: null, name: '收集箱', color: '#2563EB', icon: 'inbox' as const, system: true, position: 0, itemCount: 3, viewType: 'list' as const, contentType: 'mixed' as const, smartVisibility: 'all' as const }],
    onNavigate: vi.fn(),
    onSettings: vi.fn(),
    onAddList: vi.fn(),
    onEditList: vi.fn(),
    onRemoveList: vi.fn(),
    onCreateFolder: vi.fn(async () => undefined)
  }

  it('uses the compact TickTick calendar glyphs for Today and Next 7 Days', () => {
    render(<Sidebar {...baseProps} />)

    const today = screen.getByRole('button', { name: '今天' }).querySelector('[data-ticktick-smart-glyph="today"]')
    const next7 = screen.getByRole('button', { name: '最近7天' }).querySelector('[data-ticktick-smart-glyph="next7"]')

    expect(today).toBeInTheDocument()
    expect(today).toHaveAttribute('width', '18')
    expect(today).toHaveAttribute('height', '18')
    expect(next7).toBeInTheDocument()
    expect(next7).toHaveAttribute('width', '18')
    expect(next7).toHaveAttribute('height', '18')
    expect(today).toHaveTextContent(String(new Date().getDate()))
    expect(next7).toHaveTextContent(new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(new Date()).slice(0, 2))
  })

  it('announces and highlights the active navigation item', () => {
    render(<Sidebar {...baseProps} />)
    expect(screen.getByRole('button', { name: '今天' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: '最近7天' })).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('keeps completed and archived navigation in the sidebar scroll flow', () => {
    const { container } = render(<Sidebar {...baseProps} />)

    const scroll = container.querySelector('.sidebar-scroll')
    const archive = screen.getByRole('group', { name: '任务归档' })

    expect(scroll).toContainElement(archive)
    expect(container.querySelector('.sidebar > .sidebar-footer')).toBeNull()
  })

  it('opens list creation directly from the List add button', () => {
    const onAddList = vi.fn()
    render(<Sidebar {...baseProps} onAddList={onAddList} />)

    const addButton = screen.getByRole('button', { name: '添加清单' })
    expect(addButton).not.toHaveAttribute('aria-expanded')

    fireEvent.click(addButton)

    expect(onAddList).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu', { name: '添加到清单' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: '新建清单' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: '新建文件夹' })).not.toBeInTheDocument()
  })

  it('defaults the task navigation to TickTick’s three primary smart lists', () => {
    render(<Sidebar {...baseProps} />)
    expect(screen.getByRole('button', { name: '今天' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '最近7天' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^收集箱/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '任务' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '明天' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '四象限' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '日历' })).not.toBeInTheDocument()
  })

  it('uses tri-state smart-list visibility and keeps the active nonempty route reachable', () => {
    const smartLists = { inbox: 'show', today: 'show', tomorrow: 'hide', next7: 'show', all: 'show', completed: 'show', abandoned: 'nonempty', trash: 'show' } as const
    const smartCounts = { inbox: 3, today: 1, tomorrow: 0, next7: 2, all: 4, completed: 0, abandoned: 0, trash: 0 }
    const { rerender } = render(<Sidebar {...baseProps} smartLists={smartLists} smartCounts={smartCounts} />)
    expect(screen.queryByRole('button', { name: '明天' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '不会做' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^今天/ })).toHaveTextContent('1')
    rerender(<Sidebar {...baseProps} view="abandoned" smartLists={smartLists} smartCounts={smartCounts} />)
    expect(screen.getByRole('button', { name: '不会做' })).toHaveAttribute('aria-current', 'page')
  })

  it('independently hides tag and filter sections from the task navigation', () => {
    const tags = [{ id: 'tag', name: '重点', color: '#EF4444', parentTagId: null, position: 0, pinned: false }]
    const filters = [{ id: 'filter', name: '本周重点', expression: { kind: 'condition' as const, field: 'tag' as const, operator: 'any' as const, value: ['tag'] }, position: 0, pinned: false, createdAt: '', updatedAt: '' }]
    const { rerender } = render(<Sidebar {...baseProps} tags={tags} filters={filters} showTags={false} showFilters={false} />)
    expect(screen.queryByRole('button', { name: '重点' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '本周重点' })).not.toBeInTheDocument()

    rerender(<Sidebar {...baseProps} tags={tags} filters={filters} showTags showFilters />)
    const tagButton = screen.getByRole('button', { name: '重点' })
    expect(tagButton).toBeInTheDocument()
    expect(tagButton.querySelector('.sidebar-tag-icon')).toBeInTheDocument()
    expect(tagButton.querySelector('.sidebar-tag-dot')).toHaveStyle({ backgroundColor: '#EF4444' })
    expect(screen.getByRole('button', { name: '本周重点' })).toBeInTheDocument()
  })

  it('keeps each child tag directly below its parent even when data arrives out of order', () => {
    const tags = [
      { id: 'urgent', name: '紧急', color: '#EF4444', parentTagId: 'work', position: 0, pinned: false },
      { id: 'general', name: '一般', color: '#F59E0B', parentTagId: null, position: 1, pinned: false },
      { id: 'work', name: '工作', color: '#3974F6', parentTagId: null, position: 0, pinned: false }
    ]
    render(<Sidebar {...baseProps} tags={tags} />)

    expect([...document.querySelectorAll('.tag-nav-row .nav-label')].map((node) => node.textContent)).toEqual(['工作', '紧急', '一般'])
    expect(screen.getByRole('button', { name: '紧急' }).closest('.tag-nav-row')).toHaveClass('inset')
  })

  it('reveals TickTick-style tag and filter toolbars on hover', async () => {
    const tags = [{ id: 'tag', name: '重点', color: '#EF4444', parentTagId: null, position: 0, pinned: false }]
    const filters = [{ id: 'filter', name: '本周重点', expression: { kind: 'condition' as const, field: 'tag' as const, operator: 'any' as const, value: ['tag'] }, position: 0, pinned: false, createdAt: '', updatedAt: '' }]
    const onCreateTag = vi.fn(async () => undefined)
    const onCreateFilter = vi.fn()
    render(<Sidebar {...baseProps} tags={tags} filters={filters} onCreateTag={onCreateTag} onCreateFilter={onCreateFilter} />)

    const tagHeading = screen.getByRole('group', { name: '标签' })
    expect(tagHeading).not.toHaveAttribute('data-hovered', 'true')
    fireEvent.pointerEnter(tagHeading)
    expect(tagHeading).toHaveAttribute('data-hovered', 'true')
    fireEvent.click(screen.getByRole('button', { name: '新建标签' }))
    expect(screen.getByRole('dialog', { name: '添加标签' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('combobox', { name: '上级标签' }))
    const parentPicker = screen.getByRole('listbox', { name: '上级标签选项' })
    expect(parentPicker).toHaveClass('floating-menu', 'settings-select-menu')
    expect(parentPicker.closest('.tag-create-dialog')).toBeNull()
    fireEvent.click(screen.getByRole('option', { name: '无' }))
    const tagName = screen.getByRole('textbox', { name: '标签名称' })
    fireEvent.change(tagName, { target: { value: '电脑前' } })
    fireEvent.click(screen.getByRole('radio', { name: '颜色：珊瑚红' }))
    fireEvent.click(screen.getByRole('button', { name: '保存标签' }))
    await waitFor(() => expect(onCreateTag).toHaveBeenCalledWith({ name: '电脑前', color: '#FF6368', icon: null, parentTagId: null }))

    const filterHeading = screen.getByRole('group', { name: '过滤器' })
    fireEvent.pointerEnter(filterHeading)
    expect(filterHeading).toHaveAttribute('data-hovered', 'true')
    fireEvent.click(screen.getByRole('button', { name: '新建过滤器' }))
    expect(onCreateFilter).toHaveBeenCalledTimes(1)
  })

  it('reveals a tag-row menu on hover and saves edits through the existing tag dialog', async () => {
    const tag = { id: 'tag', name: '重点', color: '#EF4444', parentTagId: null, position: 0, pinned: false }
    const onUpdateTag = vi.fn(async () => undefined)
    const onToggleTagPinned = vi.fn(async () => undefined)
    render(<Sidebar {...baseProps} tags={[tag]} onUpdateTag={onUpdateTag} onToggleTagPinned={onToggleTagPinned} />)

    const row = screen.getByRole('button', { name: '重点' }).closest('.tag-nav-row')!
    expect(row).not.toHaveAttribute('data-hovered', 'true')
    fireEvent.pointerEnter(row)
    expect(row).toHaveAttribute('data-hovered', 'true')
    fireEvent.contextMenu(row, { clientX: 240, clientY: 150 })
    expect(screen.getByRole('menu', { name: '标签菜单：重点' })).toHaveStyle({ top: '155px' })
    fireEvent.click(screen.getByRole('menuitem', { name: '置顶' }))
    await waitFor(() => expect(onToggleTagPinned).toHaveBeenCalledWith(tag, true))

    fireEvent.click(screen.getByRole('button', { name: '管理标签：重点' }))
    const menu = screen.getByRole('menu', { name: '标签菜单：重点' })
    expect(menu).toBeInTheDocument()
    expect(menu).toHaveClass('floating-menu', 'tag-menu')
    expect(menu).toHaveAttribute('data-floating-tree', 'sidebar-tag:tag')
    expect(menu.closest('.sidebar')).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: '编辑' }))

    expect(screen.getByRole('dialog', { name: '编辑标签' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '标签名称' })).toHaveValue('重点')
    fireEvent.change(screen.getByRole('textbox', { name: '标签名称' }), { target: { value: '重要' } })
    fireEvent.click(screen.getByRole('radio', { name: '颜色：橙色' }))
    fireEvent.click(screen.getByRole('button', { name: '保存标签' }))

    await waitFor(() => expect(onUpdateTag).toHaveBeenCalledWith(tag, { name: '重要', color: '#FFA62F', icon: null, parentTagId: null }))
  })

  it('opens the saved-filter menu so existing filters remain editable and removable', async () => {
    const filter = { id: 'filter', name: '本周重点', expression: { kind: 'condition' as const, field: 'tag' as const, operator: 'any' as const, value: ['tag'] }, position: 0, pinned: false, createdAt: '', updatedAt: '' }
    const onEditFilter = vi.fn()
    const onToggleFilterPinned = vi.fn(async () => undefined)
    const onDuplicateFilter = vi.fn(async () => undefined)
    const onOpenFilterWindow = vi.fn(async () => undefined)
    render(<Sidebar {...baseProps} filters={[filter]} onEditFilter={onEditFilter} onToggleFilterPinned={onToggleFilterPinned} onDuplicateFilter={onDuplicateFilter} onOpenFilterWindow={onOpenFilterWindow} onRemoveFilter={vi.fn(async () => undefined)} />)

    const row = screen.getByRole('button', { name: '本周重点' }).closest('.filter-nav-row')!
    fireEvent.contextMenu(row, { clientX: 230, clientY: 170 })

    const menu = screen.getByRole('menu', { name: '过滤器菜单：本周重点' })
    expect(menu).toHaveClass('floating-menu', 'tag-menu', 'list-context-menu')
    expect(menu).toHaveStyle({ top: '175px' })
    for (const name of ['编辑', '置顶', '复制', '打开新窗口', '删除']) {
      expect(within(menu).getByRole('menuitem', { name })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('menuitem', { name: '置顶' }))
    await waitFor(() => expect(onToggleFilterPinned).toHaveBeenCalledWith(filter, true))

    fireEvent.pointerEnter(row)
    fireEvent.click(screen.getByRole('button', { name: '管理过滤器：本周重点' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '复制' }))
    await waitFor(() => expect(onDuplicateFilter).toHaveBeenCalledWith(filter))

    fireEvent.click(screen.getByRole('button', { name: '管理过滤器：本周重点' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '打开新窗口' }))
    await waitFor(() => expect(onOpenFilterWindow).toHaveBeenCalledWith(filter))

    fireEvent.click(screen.getByRole('button', { name: '管理过滤器：本周重点' }))
    expect(screen.getByRole('menuitem', { name: '删除' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: '编辑' }))

    expect(onEditFilter).toHaveBeenCalledWith(filter)
  })

  it('renders ordered pinned shortcuts while retaining their source rows and exposes only unpin from a shortcut', async () => {
    const list = { id: 'work', folderId: null, name: '工作任务', color: '#FF5D5D', icon: 'work' as const, system: false, position: 1, itemCount: 0, viewType: 'list' as const, contentType: 'task' as const, smartVisibility: 'all' as const, pinned: true, archivedAt: null }
    const tag = { id: 'tag', name: '重点标签', color: '#EF4444', parentTagId: null, position: 0, pinned: true }
    const filter = { id: 'filter', name: '本周重点', expression: { kind: 'condition' as const, field: 'tag' as const, operator: 'any' as const, value: ['tag'] }, position: 0, pinned: true, createdAt: '', updatedAt: '' }
    const onNavigateScope = vi.fn()
    const onPinList = vi.fn(async () => undefined)
    const onToggleTagPinned = vi.fn(async () => undefined)
    const onToggleFilterPinned = vi.fn(async () => undefined)
    render(<Sidebar {...baseProps} scope={{ kind: 'filter', filterId: filter.id }} lists={[...baseProps.lists, list]} tags={[tag]} filters={[filter]} onNavigateScope={onNavigateScope} onPinList={onPinList} onToggleTagPinned={onToggleTagPinned} onToggleFilterPinned={onToggleFilterPinned} />)

    const shortcuts = screen.getByRole('group', { name: '置顶快捷入口' })
    expect([...shortcuts.querySelectorAll('.pinned-shortcut-label')].map((item) => item.textContent)).toEqual(['工作任务', '重点标签', '本周重点'])
    expect(screen.getAllByRole('button', { name: '工作任务' })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: '重点标签' })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: '本周重点' })).toHaveLength(2)

    const shortcutButtons = within(shortcuts)
    const filterShortcut = shortcutButtons.getByRole('button', { name: '本周重点' })
    expect(filterShortcut).toHaveAttribute('aria-current', 'page')
    fireEvent.click(filterShortcut)
    expect(onNavigateScope).toHaveBeenCalledWith({ kind: 'filter', filterId: filter.id })

    const tagShortcut = shortcutButtons.getByRole('button', { name: '重点标签' })
    fireEvent.contextMenu(tagShortcut, { clientX: 120, clientY: 60 })
    const shortcutMenu = screen.getByRole('menu', { name: '置顶项菜单：重点标签' })
    expect(within(shortcutMenu).getAllByRole('menuitem')).toHaveLength(1)
    expect(within(shortcutMenu).queryByRole('menuitem', { name: '编辑' })).not.toBeInTheDocument()
    fireEvent.click(within(shortcutMenu).getByRole('menuitem', { name: '取消置顶' }))
    await waitFor(() => expect(onToggleTagPinned).toHaveBeenCalledWith(tag, false))

    fireEvent.keyDown(filterShortcut, { key: 'F10', shiftKey: true })
    const keyboardMenu = screen.getByRole('menu', { name: '置顶项菜单：本周重点' })
    await waitFor(() => expect(within(keyboardMenu).getByRole('menuitem', { name: '取消置顶' })).toHaveFocus())
    fireEvent.keyDown(keyboardMenu, { key: 'Escape' })
    await waitFor(() => expect(filterShortcut).toHaveFocus())
  })

  it('keeps pinned tag and filter shortcuts visible when their source sections are hidden', () => {
    const tag = { id: 'tag', name: '重点标签', color: '#EF4444', parentTagId: null, position: 0, pinned: true }
    const filter = { id: 'filter', name: '本周重点', expression: { kind: 'condition' as const, field: 'tag' as const, operator: 'any' as const, value: ['tag'] }, position: 0, pinned: true, createdAt: '', updatedAt: '' }
    render(<Sidebar {...baseProps} tags={[tag]} filters={[filter]} showTags={false} showFilters={false} onToggleTagPinned={vi.fn(async () => undefined)} onToggleFilterPinned={vi.fn(async () => undefined)} />)

    const shortcuts = within(screen.getByRole('group', { name: '置顶快捷入口' }))
    expect(shortcuts.getByRole('button', { name: '重点标签' })).toBeInTheDocument()
    expect(shortcuts.getByRole('button', { name: '本周重点' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '标签' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '过滤器' })).not.toBeInTheDocument()
  })

  it('selects a destination before merging a tag from its sidebar menu', async () => {
    const source = { id: 'source', name: '待合并', color: '#EF4444', parentTagId: null, position: 0, pinned: false }
    const target = { id: 'target', name: '目标标签', color: '#3974F6', parentTagId: null, position: 1, pinned: false }
    const onMergeTag = vi.fn(async () => undefined)
    render(<Sidebar {...baseProps} tags={[source, target]} onMergeTag={onMergeTag} />)

    const row = screen.getByRole('button', { name: '待合并' }).closest('.tag-nav-row')!
    fireEvent.pointerEnter(row)
    fireEvent.click(screen.getByRole('button', { name: '管理标签：待合并' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '合并标签到...' }))
    expect(screen.getByRole('dialog', { name: '合并标签' })).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: '合并目标标签' }), { target: { value: 'target' } })
    fireEvent.click(screen.getByRole('button', { name: '合并标签' }))
    await waitFor(() => expect(onMergeTag).toHaveBeenCalledWith(source, target))
  })

  it('can exclude note counts without hiding task counts', () => {
    const mixedInbox = { ...baseProps.lists[0], itemCount: 3, taskCount: 1, noteCount: 2 }
    const noteList = { id: 'notes', folderId: null, name: '笔记清单', color: '#16A085', icon: 'list' as const, system: false, position: 1, itemCount: 4, taskCount: 0, noteCount: 4, viewType: 'list' as const, contentType: 'note' as const, smartVisibility: 'all' as const }
    render(<Sidebar {...baseProps} lists={[mixedInbox, noteList]} countMode="tasks" />)
    expect(screen.getByRole('button', { name: /^收集箱/ })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: '笔记清单' })).not.toHaveTextContent('4')
  })

  it('can hide custom list colors without removing list icons', () => {
    const custom = { id: 'work', folderId: null, name: '工作任务', color: '#FF5D5D', icon: 'work' as const, system: false, position: 1, itemCount: 0, viewType: 'list' as const, contentType: 'task' as const, smartVisibility: 'all' as const }
    const { rerender } = render(<Sidebar {...baseProps} lists={[...baseProps.lists, custom]} showListColors={false} />)
    const icon = screen.getByRole('button', { name: '工作任务' }).querySelector('.list-semantic-icon')
    expect(icon).toHaveClass('list-color-hidden')
    expect(icon).not.toHaveAttribute('style')

    rerender(<Sidebar {...baseProps} lists={[...baseProps.lists, custom]} showListColors />)
    expect(screen.getByRole('button', { name: '工作任务' }).querySelector('.list-semantic-icon')).toHaveStyle({ color: '#FF5D5D' })
  })

  it('opens the full list menu from both the row context menu and the visible more button', async () => {
    const custom = { id: 'work', folderId: null, name: '工作任务', color: '#FF5D5D', icon: 'work' as const, system: false, position: 1, itemCount: 4, viewType: 'board' as const, contentType: 'task' as const, smartVisibility: 'all' as const }
    const onEditList = vi.fn()
    render(<Sidebar {...baseProps} view="all" listId="work" lists={[...baseProps.lists, custom]} smartLists={{ inbox: 'show', today: 'show', tomorrow: 'hide', next7: 'show', all: 'show', completed: 'show', abandoned: 'nonempty', trash: 'show' }} onEditList={onEditList} />)
    expect(screen.getByText('工作任务').closest('button')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: '任务' })).not.toHaveAttribute('aria-current')

    const row = screen.getByRole('button', { name: /^工作任务/ }).closest('.list-nav-row')!
    fireEvent.contextMenu(row, { clientX: 280, clientY: 120 })

    const contextMenu = screen.getByRole('menu', { name: '清单菜单：工作任务' })
    expect(contextMenu).toHaveClass('floating-menu', 'sidebar-list-menu')
    expect(contextMenu).toHaveStyle({ top: '125px' })
    for (const name of ['编辑', '置顶', '复制', '共享', '打开新窗口', '归档', '删除']) {
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument()
    }
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '编辑' })).toHaveFocus())
    fireEvent.pointerDown(document.body)
    await waitFor(() => expect(screen.queryByRole('menu', { name: '清单菜单：工作任务' })).not.toBeInTheDocument())

    const trigger = screen.getByRole('button', { name: '管理清单：工作任务' })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu', { name: '清单菜单：工作任务' })
    expect(menu).toHaveClass('floating-menu', 'sidebar-list-menu')
    expect(menu.closest('.sidebar')).toBeNull()
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '编辑' })).toHaveFocus())
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('enables persistent list actions and exposes archived lists for recovery', async () => {
    const active = { id: 'work', folderId: null, name: '工作任务', color: '#FF5D5D', icon: 'work' as const, system: false, position: 1, itemCount: 0, viewType: 'list' as const, contentType: 'task' as const, smartVisibility: 'all' as const, pinned: true, archivedAt: null }
    const archived = { ...active, id: 'archive', name: '旧项目', pinned: true, archivedAt: '2026-07-19T10:00:00.000Z' }
    const onPinList = vi.fn(async () => undefined)
    const onDuplicateList = vi.fn(async () => undefined)
    const onArchiveList = vi.fn(async () => undefined)
    const onRestoreList = vi.fn(async () => undefined)
    render(<Sidebar {...baseProps} lists={[...baseProps.lists, active]} archivedLists={[archived]} onPinList={onPinList} onDuplicateList={onDuplicateList} onArchiveList={onArchiveList} onRestoreList={onRestoreList} />)

    expect(screen.queryByRole('button', { name: '旧项目' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '管理清单：工作任务' }))
    expect(screen.getByRole('menuitem', { name: '取消置顶' })).toBeEnabled()
    expect(screen.getByRole('menuitem', { name: '复制' })).toBeEnabled()
    expect(screen.getByRole('menuitem', { name: '归档' })).toBeEnabled()
    fireEvent.click(screen.getByRole('menuitem', { name: '取消置顶' }))
    await waitFor(() => expect(onPinList).toHaveBeenCalledWith(active, false))

    fireEvent.click(screen.getByRole('button', { name: '管理清单：工作任务' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '复制' }))
    await waitFor(() => expect(onDuplicateList).toHaveBeenCalledWith(active))

    fireEvent.click(screen.getByRole('button', { name: '管理清单：工作任务' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '归档' }))
    await waitFor(() => expect(onArchiveList).toHaveBeenCalledWith(active))

    expect(screen.getByRole('button', { name: '已归档清单（1）' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '已归档清单（1）' }))
    fireEvent.click(screen.getByRole('button', { name: '管理清单：旧项目' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '恢复' }))
    await waitFor(() => expect(onRestoreList).toHaveBeenCalledWith(archived))
  })

  it('renames folders inline and keeps failed names available for retry', async () => {
    const folder = { id: 'folder-1', name: '旧文件夹', position: 0 }
    const onUpdateFolder = vi.fn().mockRejectedValueOnce(new Error('写入失败')).mockResolvedValueOnce(undefined)
    render(<Sidebar {...baseProps} folders={[folder]} onUpdateFolder={onUpdateFolder} />)

    fireEvent.click(screen.getByRole('button', { name: '管理文件夹：旧文件夹' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '重命名' }))
    const input = screen.getByRole('textbox', { name: '文件夹名称：旧文件夹' })
    fireEvent.change(input, { target: { value: '新文件夹' } })
    fireEvent.blur(input)

    expect(await screen.findByRole('alert')).toHaveTextContent('重命名文件夹失败，请重试')
    expect(screen.getByRole('textbox', { name: '文件夹名称：旧文件夹' })).toHaveValue('新文件夹')
    fireEvent.keyDown(screen.getByRole('textbox', { name: '文件夹名称：旧文件夹' }), { key: 'Enter' })
    await waitFor(() => expect(screen.queryByRole('textbox', { name: '文件夹名称：旧文件夹' })).not.toBeInTheDocument())
    expect(onUpdateFolder).toHaveBeenNthCalledWith(1, expect.objectContaining(folder), '新文件夹')
    expect(onUpdateFolder).toHaveBeenNthCalledWith(2, expect.objectContaining(folder), '新文件夹')
  })

  it('names a folder inside the app after two ungrouped lists are dropped together', async () => {
    const first = { id: 'first', folderId: null, name: '清单一', color: '#2563EB', icon: 'list' as const, system: false, position: 1, itemCount: 0, viewType: 'list' as const, contentType: 'task' as const, smartVisibility: 'all' as const }
    const second = { ...first, id: 'second', name: '清单二', position: 2 }
    const onCreateFolderFromLists = vi.fn().mockRejectedValueOnce(new Error('写入失败')).mockResolvedValueOnce(undefined)
    render(<Sidebar {...baseProps} lists={[...baseProps.lists, first, second]} onCreateFolderFromLists={onCreateFolderFromLists} />)
    const values = new Map<string, string>()
    const dataTransfer = {
      effectAllowed: 'move',
      setData: (type: string, value: string) => values.set(type, value),
      getData: (type: string) => values.get(type) ?? ''
    }

    fireEvent.dragStart(screen.getByRole('button', { name: '清单一' }).closest('.list-nav-row')!, { dataTransfer })
    fireEvent.drop(screen.getByRole('button', { name: '清单二' }).closest('.list-nav-row')!, { dataTransfer })
    const input = screen.getByRole('textbox', { name: '为“清单一”和“清单二”创建文件夹' })
    fireEvent.change(input, { target: { value: '联合项目' } })
    fireEvent.click(screen.getByRole('button', { name: '创建文件夹' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('创建文件夹失败，请重试')
    expect(input).toHaveValue('联合项目')
    fireEvent.click(screen.getByRole('button', { name: '创建文件夹' }))
    await waitFor(() => expect(screen.queryByRole('textbox', { name: '为“清单一”和“清单二”创建文件夹' })).not.toBeInTheDocument())
    expect(onCreateFolderFromLists).toHaveBeenNthCalledWith(1, first, second, '联合项目')
    expect(onCreateFolderFromLists).toHaveBeenNthCalledWith(2, first, second, '联合项目')
  })
})
