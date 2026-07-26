import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ListDTO, NoteDTO, TaskDTO } from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import DetailPanel from './DetailPanel'

vi.mock('./RichTextEditor', () => ({ default: ({ label }: { label: string }) => <div aria-label={label} /> }))

const lists: ListDTO[] = [
  { id: 'inbox', folderId: null, name: '收集箱', color: '#3974F6', icon: 'inbox', system: true, position: 0, itemCount: 0, viewType: 'list', contentType: 'mixed', smartVisibility: 'all' },
  { id: 'tasks', folderId: null, name: '任务清单', color: '#3974F6', icon: 'list', system: false, position: 1, itemCount: 0, viewType: 'list', contentType: 'task', smartVisibility: 'all' },
  { id: 'notes', folderId: null, name: '笔记清单', color: '#35C97A', icon: 'list', system: false, position: 2, itemCount: 0, viewType: 'list', contentType: 'note', smartVisibility: 'all' }
]

const task: TaskDTO = {
  id: 'task', listId: 'inbox', parentTaskId: null, sectionId: null, parentPath: [], title: '任务', description: EMPTY_DOCUMENT, descriptionText: '', status: 'active', priority: 'none', pinned: false,
  startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai', repeatRule: null, position: 1, revision: 1,
  createdAt: '2026-07-14', updatedAt: '2026-07-14', completedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: []
}

const note: NoteDTO = {
  id: 'note', listId: 'inbox', sectionId: null, title: '笔记', content: EMPTY_DOCUMENT, contentText: '', pinned: false, status: 'active', position: 1,
  revision: 1, createdAt: '2026-07-14', updatedAt: '2026-07-14', deletedAt: null, tags: []
}

const callbacks = {
  onClose: vi.fn(), onUpdateTask: vi.fn(), onUpdateNote: vi.fn(), onRemoveTask: vi.fn(), onRemoveNote: vi.fn(), onRestoreTask: vi.fn(), onRestoreNote: vi.fn()
}

function openTaskProperties() {
  fireEvent.click(screen.getByRole('button', { name: '切换内容预览' }))
  fireEvent.click(screen.getByRole('menuitemradio', { name: '编辑属性' }))
}

describe('DetailPanel list compatibility', () => {
  it('resizes the sidebar detail pane from its left divider and keeps the choice', () => {
    window.localStorage.removeItem('doit.detail-pane-width')
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)

    const divider = screen.getByRole('separator', { name: '调整详情面板宽度' })
    fireEvent.pointerDown(divider, { button: 0, clientX: 900 })
    fireEvent.pointerMove(document, { clientX: 800 })
    fireEvent.pointerUp(document)

    expect(screen.getByRole('dialog', { name: '任务详情' })).toHaveStyle({ '--detail-width': '600px' })
    expect(window.localStorage.getItem('doit.detail-pane-width')).toBe('600')
    fireEvent.keyDown(divider, { key: 'ArrowRight' })
    expect(screen.getByRole('dialog', { name: '任务详情' })).toHaveStyle({ '--detail-width': '588px' })
    window.localStorage.removeItem('doit.detail-pane-width')
  })

  it('uses the TickTick-width detail drawer', () => {
    window.localStorage.removeItem('doit.detail-pane-width')
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.getByRole('dialog', { name: '任务详情' })).toHaveStyle({ '--detail-width': '500px' })
    window.localStorage.removeItem('doit.detail-pane-width')
  })

  it('keeps task-list space available when the desktop detail divider is adjusted with the keyboard', () => {
    window.localStorage.removeItem('doit.detail-pane-width')
    const previousViewport = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
    const { container } = render(<div className="workspace"><main id="main-content" /><DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} /></div>)
    const workspace = container.querySelector('.workspace') as HTMLElement
    const main = container.querySelector('#main-content') as HTMLElement
    const divider = screen.getByRole('separator', { name: '调整详情面板宽度' })

    Object.defineProperty(workspace, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ width: 1180, left: 0, right: 1180, top: 0, bottom: 720, height: 720, x: 0, y: 0, toJSON: () => ({}) })
    })
    Object.defineProperty(main, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ width: 390, left: 470, right: 860, top: 0, bottom: 720, height: 720, x: 470, y: 0, toJSON: () => ({}) })
    })

    fireEvent.keyDown(divider, { key: 'End' })
    expect(screen.getByRole('dialog', { name: '任务详情' })).toHaveStyle({ '--detail-width': '390px' })
    expect(window.localStorage.getItem('doit.detail-pane-width')).toBe('390')
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: previousViewport })
    window.localStorage.removeItem('doit.detail-pane-width')
  })

  it('opens on TickTick’s task preview instead of reviving an old saved content view', () => {
    window.localStorage.setItem('doit.task-detail-content-view:task', 'properties')
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)

    const dialog = screen.getByRole('dialog', { name: '任务详情' })
    expect(dialog).toHaveClass('detail-panel--ticktick')
    expect(screen.getByRole('toolbar', { name: '任务详情操作' })).toContainElement(screen.getByRole('button', { name: '优先级：无优先级' }))
    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('任务描述')).toBeInTheDocument()
    const footer = screen.getByRole('contentinfo', { name: '任务操作' })
    expect(footer).toContainElement(screen.getByRole('button', { name: '所属清单：收集箱' }))
    expect(footer).toContainElement(screen.getByRole('button', { name: '评论' }))
    expect(within(footer).queryByRole('button', { name: '开始专注' })).not.toBeInTheDocument()
    expect(within(footer).queryByRole('button', { name: '移至回收站' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '添加子任务' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '保存模板' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '不会做' })).not.toBeInTheDocument()
    window.localStorage.removeItem('doit.task-detail-content-view:task')
  })

  it('switches between description preview, checklist preview, and the property editor without changing task data', () => {
    window.localStorage.removeItem('doit.task-detail-content-view:task')
    const contentTask = { ...task, descriptionText: '第一条说明' }
    render(<DetailPanel open task={contentTask} note={null} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('任务描述')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '切换内容预览' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '编辑属性' }))
    expect(screen.getByRole('group', { name: '任务属性' })).toBeInTheDocument()
    expect(screen.getByLabelText('任务描述')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '切换内容预览' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '清单预览' }))
    expect(screen.getByText('描述')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '切换内容预览' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '描述预览' }))
    expect(screen.getByLabelText('任务描述')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()

    const descriptionFormatToggle = screen.getByRole('button', { name: '编辑描述格式' })
    fireEvent.click(descriptionFormatToggle)
    expect(descriptionFormatToggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()
    window.localStorage.removeItem('doit.task-detail-content-view:task')
  })

  it('opens the header date picker directly without switching the content view', () => {
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)

    fireEvent.click(screen.getByRole('button', { name: '打开任务日程' }))

    expect(screen.getByRole('dialog', { name: '日期与时间' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('任务描述')).toBeInTheDocument()
  })

  it('keeps task detail in preview and leaves child-task creation in the task list', () => {
    render(<DetailPanel open initialFocus="subtask" task={task} note={null} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.queryByRole('group', { name: '任务属性' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('任务描述')).toBeInTheDocument()
    expect(screen.queryByLabelText('新子任务标题')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '添加子任务' })).not.toBeInTheDocument()
  })

  it('reuses the detail content in a centered modal presentation', () => {
    render(<DetailPanel open presentation="modal" task={task} note={null} lists={lists} tags={[]} {...callbacks} />)
    const dialog = screen.getByRole('dialog', { name: '任务详情' })
    expect(dialog).toHaveClass('detail-modal')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('button', { name: '点击空白处关闭详情' })).toHaveClass('detail-modal-scrim')
  })

  it('keeps the right side of the task header to the priority control only', () => {
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)

    const toolbar = screen.getByRole('toolbar', { name: '任务详情操作' })
    expect(toolbar).toContainElement(screen.getByRole('button', { name: '优先级：无优先级' }))
    expect(within(toolbar).queryByRole('button', { name: '更多任务操作' })).not.toBeInTheDocument()
    expect(within(toolbar).queryByRole('button', { name: '关闭详情' })).not.toBeInTheDocument()
    expect(screen.getByRole('contentinfo', { name: '任务操作' })).toContainElement(screen.getByRole('button', { name: '更多任务操作' }))
  })

  it('closes the detail drawer when its transparent scrim is clicked', () => {
    const onClose = vi.fn()
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: '点击空白处关闭详情' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('opens the complete task action menu from the detail header', async () => {
    const onDuplicateTask = vi.fn(async () => undefined)
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onStartFocus={async () => undefined} onDuplicateTask={onDuplicateTask} onCopyTaskLink={async () => undefined} onOpenTaskStickyNote={async () => undefined} onConvertTaskToNote={async () => undefined} />)

    fireEvent.click(screen.getByRole('button', { name: '更多任务操作' }))

    expect(screen.getByRole('menu', { name: '任务操作：任务' })).toBeInTheDocument()
    for (const name of ['移动到', '标签', '开始专注', '创建副本', '复制链接', '打开便签', '转换为笔记', '删除']) {
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('menuitem', { name: '创建副本' }))
    await waitFor(() => expect(onDuplicateTask).toHaveBeenCalledWith(task))
  })

  it('keeps the detail action menu open and reports an error when an update is rejected', async () => {
    const onError = vi.fn()
    const onUpdateTask = vi.fn().mockRejectedValue(new Error('版本冲突'))
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onUpdateTask={onUpdateTask} onError={onError} />)

    fireEvent.click(screen.getByRole('button', { name: '更多任务操作' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '高优先级' }))

    await waitFor(() => expect(onError).toHaveBeenCalledWith('更新任务失败：版本冲突'))
    expect(screen.getByRole('menu', { name: '任务操作：任务' })).toBeInTheDocument()
  })

  it('disables note-only destinations for a task', () => {
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)
    openTaskProperties()
    fireEvent.click(within(screen.getByRole('group', { name: '任务属性' })).getByRole('button', { name: '所属清单：收集箱' }))
    expect(screen.getByRole('menuitem', { name: '笔记清单（仅笔记）' })).toBeDisabled()
    expect(screen.getByRole('menuitem', { name: '收集箱' })).not.toBeDisabled()
  })

  it('disables task-only destinations for a note', () => {
    render(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} />)
    fireEvent.click(screen.getByRole('button', { name: '所属清单：收集箱' }))
    expect(screen.getByRole('menuitem', { name: '任务清单（仅任务）' })).toBeDisabled()
    expect(screen.getByRole('menuitem', { name: '收集箱' })).not.toBeDisabled()
  })

  it('uses flag buttons for priority choices', async () => {
    const onUpdateTask = vi.fn(async (_id, patch, revision) => ({ ...task, ...patch, revision: revision + 1 }))
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onUpdateTask={onUpdateTask} />)
    openTaskProperties()
    fireEvent.click(screen.getByRole('button', { name: '优先级：无' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '高优先级' }))
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('task', { priority: 'high' }, 1))
  })

  it('keeps child task rows and creation controls out of the right-side detail', () => {
    const childTasks: TaskDTO[] = [
      { ...task, id: 'active-child', parentTaskId: 'task', parentPath: [{ id: 'task', title: '任务' }], title: '进行中的子任务', priority: 'high', position: 1 },
      { ...task, id: 'completed-child', parentTaskId: 'task', parentPath: [{ id: 'task', title: '任务' }], title: '完成的子任务', status: 'completed', completedAt: '2026-07-17T01:00:00.000Z', position: 2 },
      { ...task, id: 'abandoned-child', parentTaskId: 'task', parentPath: [{ id: 'task', title: '任务' }], title: '不会做的子任务', status: 'abandoned', abandonedAt: '2026-07-17T02:00:00.000Z', position: 3 }
    ]
    render(<DetailPanel open task={task} note={null} childTasks={childTasks} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.queryByRole('region', { name: /子任务/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: '完成子任务：进行中的子任务' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '打开子任务：进行中的子任务' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '添加子任务' })).not.toBeInTheDocument()
  })

  it('updates the task pin state from the detail properties', async () => {
    const onUpdateTask = vi.fn(async (_id, patch, revision) => ({ ...task, ...patch, revision: revision + 1 }))
    const { rerender } = render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onUpdateTask={onUpdateTask} />)
    openTaskProperties()
    const toggle = screen.getByRole('switch', { name: '置顶任务' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('task', { pinned: true }, 1))
    rerender(<DetailPanel open task={{ ...task, pinned: true, revision: 2 }} note={null} lists={lists} tags={[]} {...callbacks} onUpdateTask={onUpdateTask} />)
    expect(screen.getByRole('switch', { name: '置顶任务' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('已置顶')).toBeInTheDocument()
  })

  it('toggles task completion from the dedicated detail header checkbox', async () => {
    const onToggleTask = vi.fn(async () => undefined)
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onToggleTask={onToggleTask} />)

    fireEvent.click(screen.getByRole('button', { name: '完成任务' }))
    await waitFor(() => expect(onToggleTask).toHaveBeenCalledWith(task))

    fireEvent.click(screen.getByRole('button', { name: '更多任务操作' }))
    expect(screen.queryByRole('menuitem', { name: '完成' })).not.toBeInTheDocument()
  })

  it('creates and attaches a tag from the detail property menu', async () => {
    const created = { id: 'tag-new', name: '待跟进', color: '#3974F6', parentTagId: null, position: 0, pinned: false }
    const onCreateTag = vi.fn(async () => created)
    const onUpdateTask = vi.fn(async (_id, patch, revision) => ({ ...task, ...patch, revision: revision + 1 }))
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onCreateTag={onCreateTag} onUpdateTask={onUpdateTask} />)
    openTaskProperties()

    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))
    fireEvent.change(screen.getByRole('textbox', { name: '新建标签名称' }), { target: { value: '待跟进' } })
    fireEvent.click(screen.getByRole('button', { name: '新建' }))

    await waitFor(() => expect(onCreateTag).toHaveBeenCalledWith('待跟进'))
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('task', { tags: ['tag-new'] }, 1))
    expect(screen.getByRole('menuitemcheckbox', { name: '待跟进' })).toHaveAttribute('aria-checked', 'true')
  })

  it('keeps child tags visually nested in the detail property menu', () => {
    const tags = [
      { id: 'parent', name: '工作', color: '#3974F6', parentTagId: null, position: 0, pinned: false },
      { id: 'child', name: '紧急', color: '#F97316', parentTagId: 'parent', position: 0, pinned: false }
    ]
    render(<DetailPanel open task={task} note={null} lists={lists} tags={tags} {...callbacks} />)
    openTaskProperties()

    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))

    expect(screen.getByRole('menuitemcheckbox', { name: '工作' })).not.toHaveStyle({ paddingLeft: '24px' })
    expect(screen.getByRole('menuitemcheckbox', { name: '紧急' })).toHaveStyle({ paddingLeft: '24px' })
  })

  it('creates and attaches a tag from a note detail', async () => {
    const created = { id: 'tag-note', name: '资料', color: '#3974F6', parentTagId: null, position: 0, pinned: false }
    const onCreateTag = vi.fn(async () => created)
    const onUpdateNote = vi.fn(async (_id, patch, revision) => ({ ...note, ...patch, revision: revision + 1 }))
    render(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} onCreateTag={onCreateTag} onUpdateNote={onUpdateNote} />)

    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))
    fireEvent.change(screen.getByRole('textbox', { name: '新建标签名称' }), { target: { value: '资料' } })
    fireEvent.click(screen.getByRole('button', { name: '新建' }))

    await waitFor(() => expect(onCreateTag).toHaveBeenCalledWith('资料'))
    await waitFor(() => expect(onUpdateNote).toHaveBeenCalledWith('note', { tags: ['tag-note'] }, 1))
  })

  it('enforces completed and deleted task action matrices', () => {
    const { rerender } = render(<DetailPanel open task={{ ...task, status: 'completed' }} note={null} lists={lists} tags={[]} {...callbacks} />)
    expect(screen.getByLabelText('任务标题')).toBeDisabled()
    expect(screen.queryByLabelText('新子任务标题')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '恢复任务' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '更多任务操作' }))
    expect(screen.getByRole('menuitem', { name: '删除' })).toBeInTheDocument()
    rerender(<DetailPanel open task={{ ...task, status: 'deleted' }} note={null} lists={lists} tags={[]} {...callbacks} />)
    expect(screen.getAllByRole('button', { name: '恢复任务' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: '移至回收站' })).not.toBeInTheDocument()
  })

  it('moves individual tasks and notes to trash without a native confirmation dialog', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const onRemoveTask = vi.fn(async () => undefined)
    const onRemoveNote = vi.fn(async () => undefined)
    const { rerender } = render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onRemoveTask={onRemoveTask} onRemoveNote={onRemoveNote} />)

    fireEvent.click(screen.getByRole('button', { name: '更多任务操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '删除' }))
    await waitFor(() => expect(onRemoveTask).toHaveBeenCalledWith('task'))
    rerender(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} onRemoveTask={onRemoveTask} onRemoveNote={onRemoveNote} />)
    fireEvent.click(screen.getByRole('button', { name: '移至回收站' }))
    await waitFor(() => expect(onRemoveNote).toHaveBeenCalledWith('note'))
    expect(confirm).not.toHaveBeenCalled()
  })

  it('synchronizes a refreshed note revision and title', async () => {
    const onUpdateNote = vi.fn(async (_id, _patch, revision) => ({ ...note, title: '外部标题', revision: revision + 1 }))
    const { rerender } = render(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} onUpdateNote={onUpdateNote} />)
    rerender(<DetailPanel open task={null} note={{ ...note, title: '外部标题', revision: 2 }} lists={lists} tags={[]} {...callbacks} onUpdateNote={onUpdateNote} />)
    expect(screen.getByLabelText('笔记标题')).toHaveValue('外部标题')
    fireEvent.change(screen.getByLabelText('笔记标题'), { target: { value: '继续编辑' } })
    fireEvent.blur(screen.getByLabelText('笔记标题'))
    await waitFor(() => expect(onUpdateNote).toHaveBeenCalledWith('note', { title: '继续编辑' }, 2))
  })

  it('queues complete local tag snapshots without dropping rapid choices', async () => {
    const onUpdateTask = vi.fn(async (_id, _patch, revision) => ({ ...task, revision: revision + 1 }))
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000', parentTagId: null, position: 0, pinned: false }, { id: 'b', name: '标签 B', color: '#00AA00', parentTagId: null, position: 1, pinned: false }]
    render(<DetailPanel open task={task} note={null} lists={lists} tags={tags} {...callbacks} onUpdateTask={onUpdateTask} />)
    openTaskProperties()
    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '标签 A' }))
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '标签 B' }))
    await waitFor(() => expect(onUpdateTask).toHaveBeenLastCalledWith('task', { tags: ['a', 'b'] }, 2))
  })

  it('keeps the atomic schedule and tag popovers mounted across task revision refreshes', async () => {
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000', parentTagId: null, position: 0, pinned: false }]
    const scheduled = { ...task, allDay: true, localDate: '2026-07-16', dueAt: '2026-07-16T15:59:59.999Z' }
    const { rerender } = render(<DetailPanel open task={scheduled} note={null} lists={lists} tags={tags} {...callbacks} />)
    openTaskProperties()
    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    expect(screen.getByLabelText('日期与时间')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '重复' }))
    fireEvent.click(screen.getByRole('button', { name: '每天' }))
    expect(screen.getByText('重复方式')).toBeInTheDocument()
    rerender(<DetailPanel open task={{ ...scheduled, revision: 2 }} note={null} lists={lists} tags={tags} {...callbacks} />)
    expect(screen.getByLabelText('日期与时间')).toBeInTheDocument()
    expect(screen.getByText('重复方式')).toBeInTheDocument()
    fireEvent.keyDown(screen.getByLabelText('日期与时间'), { key: 'Escape' })

    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))
    expect(screen.getByLabelText('设置标签')).toBeInTheDocument()
    rerender(<DetailPanel open task={{ ...scheduled, revision: 3 }} note={null} lists={lists} tags={tags} {...callbacks} />)
    expect(screen.getByLabelText('设置标签')).toBeInTheDocument()
    fireEvent.keyDown(screen.getByLabelText('设置标签'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByLabelText('设置标签')).not.toBeInTheDocument())
  })

  it('keeps the task description editor mounted when a task refreshes', () => {
    const { rerender } = render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)
    const editor = screen.getByLabelText('任务描述')

    rerender(<DetailPanel open task={{ ...task, revision: 2 }} note={null} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.getByLabelText('任务描述')).toBe(editor)
  })

  it('keeps the note editor mounted when a note refreshes', () => {
    const { rerender } = render(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} />)
    const editor = screen.getByLabelText('笔记正文')

    rerender(<DetailPanel open task={null} note={{ ...note, revision: 2 }} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.getByLabelText('笔记正文')).toBe(editor)
  })

  it('keeps the current detail visible while a task refresh temporarily has no entity', () => {
    const { rerender } = render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)
    const drawer = screen.getByRole('dialog', { name: '任务详情' })

    rerender(<DetailPanel open task={null} note={null} lists={lists} tags={[]} {...callbacks} />)

    expect(screen.getByRole('dialog', { name: '任务详情' })).toBe(drawer)
    expect(screen.getByLabelText('任务标题')).toHaveValue('任务')
    expect(screen.queryByText('选择一项查看详情')).not.toBeInTheDocument()
  })

  it('rolls task title, tags, check items and reminders back after a failed save', async () => {
    const onUpdateTask = vi.fn().mockRejectedValue(new Error('冲突'))
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000', parentTagId: null, position: 0, pinned: false }]
    const editableTask: TaskDTO = { ...task, allDay: true, localDate: '2026-07-16', dueAt: '2026-07-16T15:59:59.999Z', checkItems: [{ id: 'subtask', taskId: 'task', title: '检查版本', completed: false, position: 1 }], reminders: [] }
    window.localStorage.removeItem('doit.task-detail-content-view:task')
    render(<DetailPanel open task={editableTask} note={null} lists={lists} tags={tags} {...callbacks} onUpdateTask={onUpdateTask} />)
    openTaskProperties()

    const title = screen.getByLabelText('任务标题')
    fireEvent.change(title, { target: { value: '未保存标题' } })
    fireEvent.blur(title)
    await waitFor(() => expect(title).toHaveValue('任务'))

    const estimatedFocus = screen.getByLabelText('预计专注分钟')
    fireEvent.change(estimatedFocus, { target: { value: '45' } })
    fireEvent.blur(estimatedFocus)
    await waitFor(() => expect(estimatedFocus).toHaveValue(null))

    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))
    const tag = screen.getByRole('menuitemcheckbox', { name: '标签 A' })
    fireEvent.click(tag)
    await waitFor(() => expect(tag).toHaveAttribute('aria-checked', 'false'))

    const subtask = screen.getByLabelText('检查版本')
    fireEvent.click(subtask)
    await waitFor(() => expect(subtask).not.toBeChecked())

    fireEvent.click(screen.getByRole('button', { name: /日期与时间/ }))
    fireEvent.click(screen.getByRole('button', { name: '提醒' }))
    fireEvent.click(screen.getByRole('button', { name: '提前 10 分钟' }))
    fireEvent.click(screen.getByRole('button', { name: '确定' }))
    await waitFor(() => expect(onUpdateTask).toHaveBeenCalledWith('task', expect.objectContaining({ reminders: [{ offsetMinutes: -10, triggerAt: null }] }), expect.any(Number)))
    window.localStorage.removeItem('doit.task-detail-content-view:task')
  })

  it('rolls note title and tags back after a failed save', async () => {
    const onUpdateNote = vi.fn().mockRejectedValue(new Error('冲突'))
    const taggedNote: NoteDTO = { ...note, tags: [] }
    const tags = [{ id: 'a', name: '标签 A', color: '#FF0000', parentTagId: null, position: 0, pinned: false }]
    render(<DetailPanel open task={null} note={taggedNote} lists={lists} tags={tags} {...callbacks} onUpdateNote={onUpdateNote} />)

    const title = screen.getByLabelText('笔记标题')
    fireEvent.change(title, { target: { value: '未保存笔记' } })
    fireEvent.blur(title)
    await waitFor(() => expect(title).toHaveValue('笔记'))
    fireEvent.click(screen.getByRole('button', { name: '标签：无' }))
    const tag = screen.getByRole('menuitemcheckbox', { name: '标签 A' })
    fireEvent.click(tag)
    await waitFor(() => expect(tag).toHaveAttribute('aria-checked', 'false'))
  })

  it('restores empty task and note titles without sending invalid updates', () => {
    const { rerender } = render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} />)
    const taskTitle = screen.getByLabelText('任务标题')
    fireEvent.change(taskTitle, { target: { value: '   ' } })
    fireEvent.blur(taskTitle)
    expect(taskTitle).toHaveValue('任务')

    rerender(<DetailPanel open task={null} note={note} lists={lists} tags={[]} {...callbacks} />)
    const noteTitle = screen.getByLabelText('笔记标题')
    fireEvent.change(noteTitle, { target: { value: '' } })
    fireEvent.blur(noteTitle)
    expect(noteTitle).toHaveValue('笔记')
  })

  it('renames check items inline and cancels without closing the detail panel', async () => {
    const checkItem = { id: 'check', taskId: 'task', title: '核对版本', completed: false, position: 0 }
    const update = vi.fn().mockResolvedValue({ ok: true, data: { ...checkItem, title: '核对发布版本' } })
    Object.defineProperty(window, 'doit', { configurable: true, value: { checkItems: { update } } })
    const onRelationsChanged = vi.fn(async () => undefined)
    const onClose = vi.fn()
    render(<DetailPanel open task={{ ...task, checkItems: [checkItem] }} note={null} lists={lists} tags={[]} {...callbacks} onClose={onClose} onRelationsChanged={onRelationsChanged} />)
    openTaskProperties()

    fireEvent.click(screen.getByRole('button', { name: '核对版本' }))
    const editor = screen.getByLabelText('编辑检查事项：核对版本')
    fireEvent.change(editor, { target: { value: ' 核对发布版本 ' } })
    fireEvent.keyDown(editor, { key: 'Enter' })
    await waitFor(() => expect(update).toHaveBeenCalledWith('check', { title: '核对发布版本' }))
    expect(await screen.findByRole('button', { name: '核对发布版本' })).toBeInTheDocument()
    expect(onRelationsChanged).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: '核对发布版本' }))
    const cancelEditor = screen.getByLabelText('编辑检查事项：核对发布版本')
    fireEvent.change(cancelEditor, { target: { value: '不应保存' } })
    fireEvent.keyDown(cancelEditor, { key: 'Escape' })
    expect(screen.getByRole('button', { name: '核对发布版本' })).toBeInTheDocument()
    expect(update).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('keeps checklist rows to TickTick-style completion and text controls', () => {
    const checkItem = { id: 'check-scheduled', taskId: 'task', title: '核对版本', completed: false, position: 0, dueAt: '2026-07-20T09:00:00.000Z', reminderAt: '2026-07-20T08:30:00.000Z' }
    render(<DetailPanel open task={{ ...task, checkItems: [checkItem] }} note={null} lists={lists} tags={[]} {...callbacks} />)
    openTaskProperties()

    expect(screen.getByRole('checkbox', { name: '核对版本' })).toBeInTheDocument()
    expect(screen.queryByLabelText('检查事项日期：核对版本')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('检查事项提醒：核对版本')).not.toBeInTheDocument()
  })

  it('rolls an inline check-item rename back after a service failure', async () => {
    const checkItem = { id: 'check-failed', taskId: 'task', title: '保留原标题', completed: false, position: 0 }
    const update = vi.fn().mockResolvedValue({ ok: false, error: { code: 'DATABASE_ERROR', message: '写入失败' } })
    Object.defineProperty(window, 'doit', { configurable: true, value: { checkItems: { update } } })
    const onError = vi.fn()
    render(<DetailPanel open task={{ ...task, checkItems: [checkItem] }} note={null} lists={lists} tags={[]} {...callbacks} onError={onError} />)
    openTaskProperties()

    fireEvent.click(screen.getByRole('button', { name: '保留原标题' }))
    const editor = screen.getByLabelText('编辑检查事项：保留原标题')
    fireEvent.change(editor, { target: { value: '失败的新标题' } })
    fireEvent.keyDown(editor, { key: 'Enter' })
    await waitFor(() => expect(screen.getByRole('button', { name: '保留原标题' })).toBeInTheDocument())
    expect(onError).toHaveBeenCalledWith('重命名检查事项失败：写入失败')
  })

  it('reports direct relation failures instead of leaving an unhandled rejection', async () => {
    const onError = vi.fn()
    Object.defineProperty(window, 'doit', { configurable: true, value: { checkItems: {
      create: vi.fn().mockResolvedValue({ ok: false, error: { code: 'DATABASE_ERROR', message: '写入失败' } })
    } } })
    render(<DetailPanel open task={task} note={null} lists={lists} tags={[]} {...callbacks} onError={onError} />)
    openTaskProperties()
    fireEvent.change(screen.getByLabelText('新检查事项标题'), { target: { value: '待检查' } })
    fireEvent.keyDown(screen.getByLabelText('新检查事项标题'), { key: 'Enter' })
    await waitFor(() => expect(onError).toHaveBeenCalledWith('添加检查事项失败：写入失败'))
  })

  it('skips the current repeating occurrence from task details', async () => {
    const repeatingTask: TaskDTO = {
      ...task,
      allDay: true,
      localDate: '2026-03-08',
      dueAt: '2026-03-09T03:59:59.999Z',
      timezone: 'America/New_York',
      repeatRule: { rrule: 'FREQ=DAILY;INTERVAL=1', mode: 'scheduled' }
    }
    const onSkipTaskOccurrence = vi.fn(async () => undefined)
    render(<DetailPanel open task={repeatingTask} note={null} lists={lists} tags={[]} {...callbacks} onSkipTaskOccurrence={onSkipTaskOccurrence} />)

    fireEvent.click(screen.getByRole('button', { name: '更多任务操作' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '跳过本次' }))

    await waitFor(() => expect(onSkipTaskOccurrence).toHaveBeenCalledWith(repeatingTask, '2026-03-08T05:00:00.000Z'))
  })
})
