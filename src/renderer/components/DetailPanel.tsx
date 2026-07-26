import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import {
  AlignJustify, CalendarClock, CalendarX, Check, ChevronDown, FileText, Flag, FolderOpen,
  Hash, ListTodo, MessageSquare, MoreHorizontal, Paperclip, Pin, Plus, RotateCcw, SlidersHorizontal, Timer, Trash2, X
} from 'lucide-react'
import type {
  CheckItemDTO, ListDTO, NoteDTO, NotePatchInput, RelocateTaskInput, RichTextDocument,
  SectionDTO, TagDTO, TaskDetailStyle, TaskDTO, TaskPatchInput, TimeFormat
} from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import { unwrap } from '../api'
import { currentTaskOccurrenceKey } from '../taskDates'
import { trapModalKeyDown } from '../dialogFocus'
import FloatingMenu from './FloatingMenu'
import ListIcon from './ListIcon'
import RichTextEditor from './RichTextEditor'
import TaskActionsMenu from './TaskActionsMenu'
import TaskSchedulePicker from './TaskSchedulePicker'

const DETAIL_PANE_WIDTH_STORAGE_KEY = 'doit.detail-pane-width'
// Calibrated against TickTick's three-column desktop canvas: the detail column
// takes roughly 39% of a 1280px window, while still leaving the task list useful.
const DEFAULT_DETAIL_PANE_WIDTH = 500
const MIN_DETAIL_PANE_WIDTH = 320
const MAX_DETAIL_PANE_WIDTH = 720
type TaskContentView = 'preview' | 'checklist' | 'properties'

function clampDetailPaneWidth(width: number, maxWidth = MAX_DETAIL_PANE_WIDTH) {
  return Math.round(Math.min(Math.max(width, MIN_DETAIL_PANE_WIDTH), Math.max(MIN_DETAIL_PANE_WIDTH, maxWidth)))
}

function readDetailPaneWidth() {
  try {
    const saved = Number(window.localStorage.getItem(DETAIL_PANE_WIDTH_STORAGE_KEY))
    return Number.isFinite(saved) && saved > 0 ? clampDetailPaneWidth(saved) : DEFAULT_DETAIL_PANE_WIDTH
  } catch {
    return DEFAULT_DETAIL_PANE_WIDTH
  }
}

function defaultTaskContentView(): TaskContentView {
  // The current TickTick comparison window opens a lightweight task preview.
  // The complete property editor stays behind the compact view switch.
  return 'preview'
}

interface Props {
  open: boolean
  task: TaskDTO | null
  note: NoteDTO | null
  childTasks?: TaskDTO[]
  childTasksLoading?: boolean
  childTasksError?: boolean
  lists: ListDTO[]
  tags: TagDTO[]
  sections?: SectionDTO[]
  weekStartsOn?: 0 | 1
  timeFormat?: TimeFormat
  showTimeZone?: boolean
  initialFocus?: 'default' | 'subtask'
  presentation?: TaskDetailStyle
  onClose: () => void
  onUpdateTask: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onUpdateNote: (id: string, patch: NotePatchInput, revision: number) => Promise<NoteDTO>
  onRemoveTask: (id: string) => Promise<void>
  onRemoveNote: (id: string) => Promise<void>
  onRestoreTask: (id: string) => Promise<void>
  onAbandonTask?: (task: TaskDTO) => Promise<void>
  onSkipTaskOccurrence?: (task: TaskDTO, occurrenceKey: string) => Promise<void>
  onStartFocus?: (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => Promise<void>
  onDuplicateTask?: (task: TaskDTO) => Promise<void>
  onCopyTaskLink?: (task: TaskDTO) => Promise<void>
  onOpenTaskStickyNote?: (task: TaskDTO) => Promise<void>
  onConvertTaskToNote?: (task: TaskDTO) => Promise<void>
  onCreateTag?: (name: string) => Promise<TagDTO>
  focusMinutes?: number
  onRestoreNote: (id: string) => Promise<void>
  onRelocateTask?: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<void>
  onCreateChildTask?: (parent: TaskDTO, title: string) => Promise<TaskDTO>
  onToggleTask?: (task: TaskDTO) => Promise<void>
  onToggleChildTask?: (task: TaskDTO) => Promise<void>
  onRetryChildTasks?: () => void
  onOpenTask?: (id: string) => void
  onRelationsChanged?: () => Promise<void>
  onError?: (message: string) => void
}

export default function DetailPanel(props: Props) {
  const panelRef = useRef<HTMLElement>(null)
  const [retainedTask, setRetainedTask] = useState<TaskDTO | null>(props.task)
  const [retainedNote, setRetainedNote] = useState<NoteDTO | null>(props.note)
  const [detailPaneWidth, setDetailPaneWidth] = useState(readDetailPaneWidth)
  const [resizingDetailPane, setResizingDetailPane] = useState(false)
  const resizeStopRef = useRef<(() => void) | null>(null)

  const detailPaneMaximumWidth = () => {
    // On narrow windows the detail is an overlay, so it may use the normal
    // drawer maximum. Desktop detail is an adjoining column and must leave a
    // usable task-list column behind it.
    if (window.innerWidth < 1180) return MAX_DETAIL_PANE_WIDTH
    const workspace = panelRef.current?.closest<HTMLElement>('.workspace')
    const main = workspace?.querySelector<HTMLElement>('#main-content')
    if (!workspace || !main) return MAX_DETAIL_PANE_WIDTH
    const workspaceBounds = workspace.getBoundingClientRect()
    const mainBounds = main.getBoundingClientRect()
    return Math.min(MAX_DETAIL_PANE_WIDTH, Math.max(MIN_DETAIL_PANE_WIDTH, workspaceBounds.right - mainBounds.left - MIN_DETAIL_PANE_WIDTH))
  }

  const saveDetailPaneWidth = (nextWidth: number, maxWidth = MAX_DETAIL_PANE_WIDTH) => {
    const clamped = clampDetailPaneWidth(nextWidth, maxWidth)
    setDetailPaneWidth(clamped)
    try { window.localStorage.setItem(DETAIL_PANE_WIDTH_STORAGE_KEY, String(clamped)) } catch { /* Storage is optional. */ }
  }

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || props.presentation === 'modal') return
    event.preventDefault()
    resizeStopRef.current?.()
    setResizingDetailPane(true)
    // Keep receiving the drag even if the pointer crosses into the task list.
    // Electron can otherwise hand a fast drag to the adjacent webview before
    // the document-level fallback listener sees it.
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const startX = event.clientX
    const maxWidth = detailPaneMaximumWidth()
    const startWidth = clampDetailPaneWidth(detailPaneWidth, maxWidth)
    const onMove = (moveEvent: PointerEvent) => saveDetailPaneWidth(startWidth + startX - moveEvent.clientX, maxWidth)
    const stop = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', stop)
      document.removeEventListener('pointercancel', stop)
      resizeStopRef.current = null
      setResizingDetailPane(false)
    }
    resizeStopRef.current = stop
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', stop)
    document.addEventListener('pointercancel', stop)
  }

  const onResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 12
    const maxWidth = detailPaneMaximumWidth()
    if (event.key === 'ArrowLeft') { event.preventDefault(); saveDetailPaneWidth(detailPaneWidth + step, maxWidth) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); saveDetailPaneWidth(detailPaneWidth - step, maxWidth) }
    else if (event.key === 'Home') { event.preventDefault(); saveDetailPaneWidth(MIN_DETAIL_PANE_WIDTH, maxWidth) }
    else if (event.key === 'End') { event.preventDefault(); saveDetailPaneWidth(maxWidth, maxWidth) }
  }

  useEffect(() => {
    if (!props.open) {
      setRetainedTask(null)
      setRetainedNote(null)
      return
    }
    if (props.task) {
      setRetainedTask(props.task)
      setRetainedNote(null)
    } else if (props.note) {
      setRetainedNote(props.note)
      setRetainedTask(null)
    }
  }, [props.open, props.note, props.task])

  useEffect(() => () => resizeStopRef.current?.(), [])

  const task = props.task ?? (props.note ? null : retainedTask)
  const note = props.note ?? (props.task ? null : retainedNote)

  useEffect(() => {
    if (!props.open) return
    const timer = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('[data-detail-initial]')?.focus())
    return () => cancelAnimationFrame(timer)
  }, [props.open, task?.id, note?.id])

  if (!props.open) return null

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return
    if (props.presentation === 'modal') { trapModalKeyDown(event, props.onClose); return }
    if (event.key === 'Escape') { event.preventDefault(); props.onClose(); return }
  }

  return (
    <>
      <button type="button" className={`detail-scrim${props.presentation === 'modal' ? ' detail-modal-scrim' : ''}`} tabIndex={-1} aria-label="点击空白处关闭详情" onClick={props.onClose} />
      <aside ref={panelRef} className={`detail-panel detail-panel--ticktick open${props.presentation === 'modal' ? ' detail-modal' : ''}`} role="dialog" aria-modal={props.presentation === 'modal' ? true : undefined} aria-labelledby="detail-dialog-label" onKeyDown={handlePanelKeyDown} style={{ '--detail-width': `${detailPaneWidth}px` } as CSSProperties}>
        {props.presentation !== 'modal' && <div className={`detail-pane-resizer${resizingDetailPane ? ' is-resizing' : ''}`} role="separator" aria-label="调整详情面板宽度" aria-orientation="vertical" aria-valuemin={MIN_DETAIL_PANE_WIDTH} aria-valuemax={MAX_DETAIL_PANE_WIDTH} aria-valuenow={detailPaneWidth} tabIndex={0} onPointerDown={startResize} onKeyDown={onResizeKeyDown} />}
        <h2 id="detail-dialog-label" className="sr-only">{task ? '任务详情' : '笔记详情'}</h2>
        {task ? (
          <TaskDetail key={task.id} task={task} lists={props.lists} sections={props.sections ?? []} tags={props.tags} weekStartsOn={props.weekStartsOn ?? 0} timeFormat={props.timeFormat ?? 'system'} showTimeZone={props.showTimeZone ?? false} focusMinutes={props.focusMinutes} onUpdate={props.onUpdateTask} onRemove={props.onRemoveTask} onRestore={props.onRestoreTask} onAbandon={props.onAbandonTask ?? (async () => undefined)} onSkipOccurrence={props.onSkipTaskOccurrence ?? (async () => undefined)} onStartFocus={props.onStartFocus ?? (async () => undefined)} onDuplicate={props.onDuplicateTask} onCopyLink={props.onCopyTaskLink} onOpenStickyNote={props.onOpenTaskStickyNote} onConvertToNote={props.onConvertTaskToNote} onCreateTag={props.onCreateTag} onRelocate={props.onRelocateTask ?? (async () => undefined)} onToggleTask={props.onToggleTask ?? (async () => undefined)} onOpenTask={props.onOpenTask ?? (() => undefined)} onRelationsChanged={props.onRelationsChanged ?? (async () => undefined)} onError={props.onError ?? (() => undefined)} />
        ) : note ? (
          <NoteDetail key={note.id} note={note} lists={props.lists} sections={props.sections ?? []} tags={props.tags} onClose={props.onClose} onUpdate={props.onUpdateNote} onRemove={props.onRemoveNote} onRestore={props.onRestoreNote} onCreateTag={props.onCreateTag} />
        ) : (
          <div className="detail-empty"><span><FileText size={24} /></span><p>选择一项查看详情</p></div>
        )}
      </aside>
    </>
  )
}

function TaskDetail({ task, lists, sections, tags, weekStartsOn, timeFormat, showTimeZone, focusMinutes, onUpdate, onRemove, onRestore, onAbandon, onSkipOccurrence, onStartFocus, onDuplicate, onCopyLink, onOpenStickyNote, onConvertToNote, onCreateTag, onRelocate, onToggleTask, onOpenTask, onRelationsChanged, onError }: {
  task: TaskDTO; lists: ListDTO[]; sections: SectionDTO[]; tags: TagDTO[]; weekStartsOn: 0 | 1; timeFormat: TimeFormat; showTimeZone: boolean; focusMinutes?: number
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>; onRemove: (id: string) => Promise<void>; onRestore: (id: string) => Promise<void>
  onAbandon: (task: TaskDTO) => Promise<void>; onSkipOccurrence: (task: TaskDTO, occurrenceKey: string) => Promise<void>; onStartFocus: (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => Promise<void>
  onDuplicate?: (task: TaskDTO) => Promise<void>; onCopyLink?: (task: TaskDTO) => Promise<void>; onOpenStickyNote?: (task: TaskDTO) => Promise<void>; onConvertToNote?: (task: TaskDTO) => Promise<void>
  onCreateTag?: (name: string) => Promise<TagDTO>
  onRelocate: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<void>
  onToggleTask: (task: TaskDTO) => Promise<void>
  onOpenTask: (id: string) => void
  onRelationsChanged: () => Promise<void>
  onError: (message: string) => void
}) {
  const [title, setTitle] = useState(task.title)
  const [newCheckItem, setNewCheckItem] = useState('')
  const [saving, setSaving] = useState(false)
  const [checkItems, setCheckItems] = useState<CheckItemDTO[]>(task.checkItems)
  const [editingCheckItemId, setEditingCheckItemId] = useState<string | null>(null)
  const [checkItemDraft, setCheckItemDraft] = useState('')
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(task.tags.map((tag) => tag.id))
  const [estimatedFocus, setEstimatedFocus] = useState(task.estimatedFocusMinutes?.toString() ?? '')
  const [resetVersion, setResetVersion] = useState(0)
  const [contentView, setContentView] = useState<TaskContentView>(defaultTaskContentView)
  const [contentViewOpen, setContentViewOpen] = useState(false)
  const [descriptionFormatting, setDescriptionFormatting] = useState(false)
  const revision = useRef(task.revision)
  const queue = useRef(Promise.resolve())
  const editorTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const contentViewTrigger = useRef<HTMLButtonElement>(null)
  const actionsTrigger = useRef<HTMLButtonElement>(null)
  const [actionsOpen, setActionsOpen] = useState(false)
  const occurrenceKey = currentTaskOccurrenceKey(task)

  useEffect(() => {
    revision.current = task.revision
    setTitle(task.title)
    setCheckItems(task.checkItems)
    setSelectedTagIds(task.tags.map((tag) => tag.id))
    setEstimatedFocus(task.estimatedFocusMinutes?.toString() ?? '')
  }, [task.revision, task.title, task.checkItems, task.tags, task.estimatedFocusMinutes])

  const save = (patch: TaskPatchInput, options: { reportError?: boolean; rethrow?: boolean } = {}) => {
    setSaving(true)
    const attempt = queue.current.then(async () => {
      const updated = await onUpdate(task.id, patch, revision.current)
      revision.current = updated.revision
    })
    const settled = attempt.catch((error) => {
      revision.current = task.revision
      setTitle(task.title)
      setCheckItems(task.checkItems)
      setSelectedTagIds(task.tags.map((tag) => tag.id))
      setEstimatedFocus(task.estimatedFocusMinutes?.toString() ?? '')
      setResetVersion((version) => version + 1)
      if (options.reportError) onError(operationError('更新任务', error))
    })
    queue.current = settled.finally(() => setSaving(false))
    return options.rethrow ? attempt : queue.current
  }

  const saveEditor = (document: RichTextDocument, text: string) => {
    if (editorTimer.current) clearTimeout(editorTimer.current)
    editorTimer.current = setTimeout(() => save({ description: document, descriptionText: text }), 500)
  }

  const addCheckItem = async () => {
    if (!newCheckItem.trim()) return
    try {
      const item = unwrap(await window.doit.checkItems.create(task.id, newCheckItem.trim()))
      setCheckItems((current) => [...current, item])
      setNewCheckItem('')
      await onRelationsChanged()
    } catch (error) { setCheckItems(task.checkItems); onError(operationError('添加检查事项', error)) }
  }
  const toggleCheckItem = async (item: CheckItemDTO) => {
    try {
      const updated = unwrap(await window.doit.checkItems.update(item.id, { completed: !item.completed }))
      setCheckItems((current) => current.map((value) => value.id === item.id ? updated : value))
      await onRelationsChanged()
    } catch (error) { setCheckItems(task.checkItems); onError(operationError('更新检查事项', error)) }
  }
  const renameCheckItem = async (item: CheckItemDTO, draft: string) => {
    const title = draft.trim()
    setEditingCheckItemId(null)
    setCheckItemDraft('')
    if (!title || title === item.title) return
    setCheckItems((current) => current.map((value) => value.id === item.id ? { ...value, title } : value))
    try {
      const updated = unwrap(await window.doit.checkItems.update(item.id, { title }))
      setCheckItems((current) => current.map((value) => value.id === item.id ? updated : value))
      await onRelationsChanged()
    } catch (error) { setCheckItems(task.checkItems); onError(operationError('重命名检查事项', error)) }
  }
  const removeCheckItem = async (item: CheckItemDTO) => {
    try {
      unwrap(await window.doit.checkItems.remove(item.id))
      setCheckItems((current) => current.filter((value) => value.id !== item.id))
      await onRelationsChanged()
    } catch (error) { setCheckItems(task.checkItems); onError(operationError('删除检查事项', error)) }
  }
  const moveCheckItem = async (index: number, target: number) => {
    const next = [...checkItems]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setCheckItems(next)
    try {
      const reordered = unwrap(await window.doit.checkItems.reorder(task.id, next.map((value) => value.id)))
      setCheckItems(reordered)
      await onRelationsChanged()
    } catch (error) { setCheckItems(task.checkItems); onError(operationError('重排检查事项', error)) }
  }
  const importAttachment = async () => {
    try { unwrap(await window.doit.assets.importTaskAttachment(task.id)); await onRelationsChanged() }
    catch (error) { onError(operationError('添加附件', error)) }
  }
  const removeAttachment = async (id: string) => {
    try { unwrap(await window.doit.assets.removeTaskAttachment(id)); await onRelationsChanged() }
    catch (error) { onError(operationError('删除附件', error)) }
  }
  const openAttachment = async (assetId: string) => {
    try { unwrap(await window.doit.assets.open(assetId)) }
    catch (error) { onError(operationError('打开附件', error)) }
  }
  const runParentAction = async (action: () => Promise<unknown>) => {
    try { await action() } catch { /* App already owns toast feedback and rollback. */ }
  }

  const toggleTag = (id: string) => {
    const next = new Set(selectedTagIds)
    if (next.has(id)) next.delete(id); else next.add(id)
    const snapshot = [...next]
    setSelectedTagIds(snapshot)
    save({ tags: snapshot })
  }

  const selectContentView = (nextView: TaskContentView) => {
    setContentView(nextView)
    setContentViewOpen(false)
    if (nextView !== 'preview') setDescriptionFormatting(false)
  }

  const toggleDescriptionFormatting = () => {
    const nextOpen = !descriptionFormatting
    if (nextOpen && contentView !== 'preview') selectContentView('preview')
    setDescriptionFormatting(nextOpen)
  }

  const checkItemsContent = (preview = false) => (
    <section className={`subtask-section check-items-section${preview ? ' detail-primary-checklist' : ''}`} aria-labelledby="check-item-title">
      <h3 id="check-item-title">{preview ? '描述' : <>检查事项 <span>{checkItems.filter((item) => item.completed).length}/{checkItems.length}</span></>}</h3>
      {checkItems.map((item, index) => <div className="subtask-row check-item-row" key={item.id}><input type="checkbox" aria-label={item.title} disabled={task.status !== 'active'} checked={item.completed} onChange={() => void toggleCheckItem(item)} />{editingCheckItemId === item.id ? <input className="check-item-title-input" autoFocus aria-label={`编辑检查事项：${item.title}`} value={checkItemDraft} onChange={(event) => setCheckItemDraft(event.target.value)} onBlur={() => void renameCheckItem(item, checkItemDraft)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); void renameCheckItem(item, checkItemDraft) } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setEditingCheckItemId(null); setCheckItemDraft('') } }} /> : <button type="button" className="check-item-title" disabled={task.status !== 'active'} onClick={() => { setEditingCheckItemId(item.id); setCheckItemDraft(item.title) }}>{item.title}</button>}{task.status === 'active' && <span className="check-item-actions"><button disabled={index === 0} onClick={() => void moveCheckItem(index, index - 1)} aria-label={`上移检查事项：${item.title}`}>↑</button><button disabled={index === checkItems.length - 1} onClick={() => void moveCheckItem(index, index + 1)} aria-label={`下移检查事项：${item.title}`}>↓</button><button onClick={() => void removeCheckItem(item)} aria-label={`删除检查事项：${item.title}`}><X size={13} /></button></span>}</div>)}
      {task.status === 'active' && <div className="subtask-add"><Plus size={16} /><input data-check-item-focus value={newCheckItem} onChange={(event) => setNewCheckItem(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addCheckItem() }} placeholder="添加检查事项" aria-label="新检查事项标题" /></div>}
    </section>
  )

  return (
    <div className="detail-inner">
      <header className="detail-header" role="toolbar" aria-label="任务详情操作">
        <div className="detail-header-primary">
          {task.status === 'active'
            ? <button type="button" className="task-check status-active" aria-label="完成任务" onClick={() => void runParentAction(() => onToggleTask(task))}><span className="task-check-mark" /></button>
            : <Check size={15} aria-label="已完成任务" />}
          <span className="detail-header-divider" aria-hidden="true" />
          <TaskSchedulePicker
            variant="header"
            value={task}
            weekStartsOn={weekStartsOn}
            timeFormat={timeFormat}
            showTimeZone={showTimeZone}
            disabled={task.status !== 'active'}
            onApply={save}
          />
        </div>
        <div className="detail-header-actions">
          <HeaderPriority task={task} save={save} />
        </div>
      </header>
      <div className="detail-scroll">
        {task.parentPath.length > 0 && <nav className="detail-parent-path" aria-label="父任务路径">{task.parentPath.map((parent) => <button type="button" key={parent.id} onClick={() => onOpenTask(parent.id)}>{parent.title}</button>)}</nav>}
        <div className="detail-title-row">
          <textarea
            className="detail-title-input"
            value={title}
            rows={2}
            disabled={task.status !== 'active'}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => { const next = title.trim(); if (!next) setTitle(task.title); else if (next !== task.title) save({ title: next }); else if (title !== next) setTitle(next) }}
            aria-label="任务标题"
          />
          <button ref={contentViewTrigger} className={`detail-content-view-trigger is-${contentView}`} type="button" aria-label="切换内容预览" aria-haspopup="menu" aria-expanded={contentViewOpen} onClick={() => setContentViewOpen((open) => !open)}>{contentView === 'checklist' ? <ListTodo size={18} /> : contentView === 'properties' ? <SlidersHorizontal size={18} /> : <AlignJustify size={18} />}</button>
        </div>

        {contentView === 'preview' && <section className="detail-primary-content detail-description-preview" aria-label="描述预览"><RichTextEditor key={`description-${task.id}-${resetVersion}`} compact formatToolbarOpen={descriptionFormatting} content={task.description ?? EMPTY_DOCUMENT} label="任务描述" readOnly={task.status !== 'active'} onChange={saveEditor} /></section>}
        {contentView === 'checklist' && checkItemsContent(true)}
        {contentView === 'properties' && <>
          <div className="detail-properties" role="group" aria-label="任务属性">
            <DateEditor task={task} weekStartsOn={weekStartsOn} timeFormat={timeFormat} showTimeZone={showTimeZone} save={save} readOnly={task.status !== 'active'} />
            <PriorityProperty task={task} save={save} />
            <div className="property-row">
              <span className="property-label"><Pin size={17} />置顶</span>
              <button type="button" className={`property-menu-trigger${task.pinned ? ' active' : ''}`} role="switch" aria-checked={task.pinned} aria-label="置顶任务" disabled={task.status !== 'active'} onClick={() => save({ pinned: !task.pinned })}><Pin size={14} fill={task.pinned ? 'currentColor' : 'none'} aria-hidden="true" /><span>{task.pinned ? '已置顶' : '未置顶'}</span></button>
            </div>
            <PropertyMenu icon={<FolderOpen size={17} />} label="清单" ariaLabel="所属清单" valueLabel={lists.find((list) => list.id === task.listId)?.name ?? '未找到清单'} disabled={task.status === 'deleted'} options={lists.map((list) => ({ value: list.id, label: `${list.name}${list.contentType === 'note' ? '（仅笔记）' : ''}`, disabled: list.contentType === 'note', icon: <ListIcon icon={list.icon} color={list.color} decorative size={15} /> }))} selectedValue={task.listId} onSelect={(listId) => onRelocate(task, { listId, sectionId: null, parentTaskId: null })} />
            <PropertyMenu icon={<FolderOpen size={17} />} label="栏目" ariaLabel="所属栏目" valueLabel={sections.find((section) => section.id === task.sectionId)?.name ?? '未分组'} disabled={task.status === 'deleted'} options={[{ value: '', label: '未分组' }, ...sections.filter((section) => section.listId === task.listId).map((section) => ({ value: section.id, label: section.name }))]} selectedValue={task.sectionId ?? ''} onSelect={(sectionId) => onRelocate(task, { sectionId: sectionId || null })} />
            <Property icon={<Timer size={17} />} label="预计专注"><input className="property-number-input" type="number" min="0" max="10080" disabled={task.status !== 'active'} value={estimatedFocus} placeholder="分钟" aria-label="预计专注分钟" onChange={(event) => setEstimatedFocus(event.target.value)} onBlur={() => { const next = estimatedFocus ? Number(estimatedFocus) : null; if (next !== (task.estimatedFocusMinutes ?? null)) save({ estimatedFocusMinutes: next }) }} /></Property>
            <TagProperty selectedTagIds={selectedTagIds} tags={tags} disabled={task.status === 'deleted'} onToggle={toggleTag} onCreateTag={onCreateTag} />
          </div>
          {checkItemsContent()}
          <section className="description-section" aria-labelledby="description-title"><h3 id="description-title">描述</h3><RichTextEditor key={`description-${task.id}-${resetVersion}`} compact formatToolbarOpen={descriptionFormatting} content={task.description ?? EMPTY_DOCUMENT} label="任务描述" readOnly={task.status !== 'active'} onChange={saveEditor} /></section>
          <section className="attachment-section" aria-labelledby="attachment-title"><h3 id="attachment-title">附件 <span>{task.attachments?.length ?? 0}/20</span></h3><div className="attachment-list">{task.attachments?.map((attachment) => <article key={attachment.id}><Paperclip size={15} /><button className="attachment-open" type="button" onClick={() => void openAttachment(attachment.assetId)}><strong>{attachment.name}</strong><span>{formatFileSize(attachment.size)}</span></button>{task.status === 'active' && <button type="button" aria-label={`删除附件：${attachment.name}`} onClick={() => void removeAttachment(attachment.id)}><X size={14} /></button>}</article>)}</div>{task.status === 'active' && <button className="secondary-button" type="button" onClick={() => void importAttachment()}><Paperclip size={15} />添加附件</button>}</section>
        </>}
      </div>
      <footer className="detail-footer" aria-label="任务操作">
        {task.status === 'deleted' ? <button className="primary-button" onClick={() => void runParentAction(() => onRestore(task.id))}><RotateCcw size={16} />恢复任务</button> : <>
          {(task.status === 'completed' || task.status === 'abandoned') && <button className="secondary-button" onClick={() => void runParentAction(() => onRestore(task.id))}><RotateCcw size={16} />恢复任务</button>}
          <button type="button" className="detail-footer-list" aria-label={`所属清单：${lists.find((list) => list.id === task.listId)?.name ?? '未找到清单'}`} onClick={() => selectContentView('properties')}><ListIcon icon={lists.find((list) => list.id === task.listId)?.icon ?? 'list'} color={lists.find((list) => list.id === task.listId)?.color ?? 'var(--text-muted)'} decorative size={17} /><span>{lists.find((list) => list.id === task.listId)?.name ?? '未找到清单'}</span></button>
          <div className="detail-footer-actions">
            {task.status === 'active' && <button type="button" className="detail-description-toggle" aria-label="编辑描述格式" aria-pressed={descriptionFormatting} onClick={toggleDescriptionFormatting}><span aria-hidden="true">A</span></button>}
            <button type="button" className="detail-footer-comment" aria-label="评论" onClick={() => onError('评论功能尚未实现')}><MessageSquare size={18} /></button>
            <button ref={actionsTrigger} className="detail-footer-more" type="button" aria-label="更多任务操作" aria-haspopup="menu" aria-expanded={actionsOpen} onClick={() => setActionsOpen((open) => !open)}><MoreHorizontal size={18} /></button>
          </div>
        </>}
      </footer>
      {contentViewOpen && contentViewTrigger.current && <FloatingMenu anchor={contentViewTrigger.current} treeId={`task-content-view-${task.id}`} className="detail-content-view-menu" label="内容视图" onClose={() => setContentViewOpen(false)}>
        <button type="button" role="menuitemradio" aria-checked={contentView === 'preview'} onClick={() => selectContentView('preview')}><AlignJustify size={16} />描述预览</button>
        <button type="button" role="menuitemradio" aria-checked={contentView === 'checklist'} onClick={() => selectContentView('checklist')}><ListTodo size={16} />清单预览</button>
        <button type="button" role="menuitemradio" aria-checked={contentView === 'properties'} onClick={() => selectContentView('properties')}><SlidersHorizontal size={16} />编辑属性</button>
      </FloatingMenu>}
      {actionsOpen && actionsTrigger.current && <TaskActionsMenu task={task} anchor={actionsTrigger.current} anchorPoint={null} lists={lists} tags={tags} weekStartsOn={weekStartsOn} timeZone={task.timezone} focusMinutes={focusMinutes} onLoadSections={async (listId) => {
        if (listId === task.listId) return sections
        return unwrap(await window.doit.sections.list(listId))
      }} onClose={() => setActionsOpen(false)} onUpdate={(patch) => save(patch, { reportError: true, rethrow: true })} onRelocate={(patch) => onRelocate(task, patch)} onComplete={() => onToggleTask(task)} onAbandon={() => onAbandon(task)} onSkipOccurrence={(key) => onSkipOccurrence(task, key)} onRestore={() => onRestore(task.id)} onRemove={() => onRemove(task.id)} onStartFocus={(mode) => onStartFocus(task, mode)} onDuplicate={onDuplicate ? () => onDuplicate(task) : undefined} onCopyLink={onCopyLink ? () => onCopyLink(task) : undefined} onOpenStickyNote={onOpenStickyNote ? () => onOpenStickyNote(task) : undefined} onConvertToNote={onConvertToNote ? () => onConvertToNote(task) : undefined} onCreateTag={onCreateTag} />}
    </div>
  )
}

function NoteDetail({ note, lists, sections, tags, onClose, onUpdate, onRemove, onRestore, onCreateTag }: {
  note: NoteDTO; lists: ListDTO[]; sections: SectionDTO[]; tags: TagDTO[]; onClose: () => void
  onUpdate: (id: string, patch: NotePatchInput, revision: number) => Promise<NoteDTO>; onRemove: (id: string) => Promise<void>; onRestore: (id: string) => Promise<void>
  onCreateTag?: (name: string) => Promise<TagDTO>
}) {
  const [title, setTitle] = useState(note.title)
  const [saving, setSaving] = useState(false)
  const revision = useRef(note.revision)
  const queue = useRef(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(note.tags.map((tag) => tag.id))
  const [resetVersion, setResetVersion] = useState(0)
  useEffect(() => { revision.current = note.revision; setTitle(note.title); setSelectedTagIds(note.tags.map((tag) => tag.id)) }, [note.revision, note.title, note.tags])
  const save = (patch: NotePatchInput) => {
    setSaving(true)
    queue.current = queue.current.then(async () => { const updated = await onUpdate(note.id, patch, revision.current); revision.current = updated.revision }).catch(() => {
      revision.current = note.revision
      setTitle(note.title)
      setSelectedTagIds(note.tags.map((tag) => tag.id))
      setResetVersion((version) => version + 1)
    }).finally(() => setSaving(false))
  }
  const saveEditor = (content: RichTextDocument, text: string) => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => save({ content, contentText: text }), 500) }
  const toggleTag = (id: string) => {
    const next = new Set(selectedTagIds)
    if (next.has(id)) next.delete(id); else next.add(id)
    const snapshot = [...next]
    setSelectedTagIds(snapshot)
    save({ tags: snapshot })
  }

  return (
    <div className="detail-inner note-detail">
      <header className="detail-header" role="toolbar" aria-label="笔记详情操作"><span className="detail-type"><FileText size={15} />笔记</span>{saving && <span className="save-status saving">保存中…</span>}<button className="detail-close" data-detail-initial onClick={onClose} aria-label="关闭详情"><X size={18} /></button></header>
      <div className="detail-scroll">
        <textarea className="detail-title-input" disabled={note.status === 'deleted'} value={title} rows={2} onChange={(event) => setTitle(event.target.value)} onBlur={() => { const next = title.trim(); if (!next) setTitle(note.title); else if (next !== note.title) save({ title: next }); else if (title !== next) setTitle(next) }} aria-label="笔记标题" />
        <div className="detail-properties" role="group" aria-label="笔记属性">
          <PropertyMenu
            icon={<FolderOpen size={17} />}
            label="清单"
            ariaLabel="所属清单"
            valueLabel={lists.find((list) => list.id === note.listId)?.name ?? '未找到清单'}
            disabled={note.status === 'deleted'}
            options={lists.map((list) => ({ value: list.id, label: `${list.name}${list.contentType === 'task' ? '（仅任务）' : ''}`, disabled: list.contentType === 'task', icon: <ListIcon icon={list.icon} color={list.color} decorative size={15} /> }))}
            selectedValue={note.listId}
            onSelect={(listId) => save({ listId, sectionId: null })}
          />
          <PropertyMenu
            icon={<FolderOpen size={17} />}
            label="栏目"
            ariaLabel="所属栏目"
            valueLabel={sections.find((section) => section.id === note.sectionId)?.name ?? '未分组'}
            disabled={note.status === 'deleted'}
            options={[{ value: '', label: '未分组' }, ...sections.filter((section) => section.listId === note.listId).map((section) => ({ value: section.id, label: section.name }))]}
            selectedValue={note.sectionId ?? ''}
            onSelect={(sectionId) => save({ sectionId: sectionId || null })}
          />
          <TagProperty selectedTagIds={selectedTagIds} tags={tags} disabled={note.status === 'deleted'} onToggle={toggleTag} onCreateTag={onCreateTag} />
        </div>
        <section className="description-section note-editor-section"><RichTextEditor key={`note-content-${note.id}-${resetVersion}`} content={note.content ?? EMPTY_DOCUMENT} label="笔记正文" readOnly={note.status === 'deleted'} onChange={saveEditor} /></section>
      </div>
      <footer className="detail-footer" aria-label="笔记操作">{note.status === 'deleted' ? <button className="primary-button" onClick={() => void onRestore(note.id).catch(() => undefined)}><RotateCcw size={16} />恢复笔记</button> : <button className="danger-button" onClick={() => void onRemove(note.id).catch(() => undefined)}><Trash2 size={16} />移至回收站</button>}</footer>
    </div>
  )
}

interface PropertyMenuOption {
  value: string
  label: string
  icon?: React.ReactNode
  disabled?: boolean
}

function PropertyMenu({ icon, label, ariaLabel, valueLabel, selectedValue, options, disabled = false, onSelect }: {
  icon: React.ReactNode
  label: string
  ariaLabel: string
  valueLabel: string
  selectedValue: string
  options: PropertyMenuOption[]
  disabled?: boolean
  onSelect: (value: string) => void | Promise<unknown>
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const treeId = `detail-property-${useId()}`
  const choose = (value: string) => {
    setAnchor(null)
    void Promise.resolve(onSelect(value)).catch(() => undefined)
  }
  return (
    <>
      <div className="property-row">
        <span className="property-label">{icon}{label}</span>
        <button
          type="button"
          className="property-menu-trigger"
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          aria-label={`${ariaLabel}：${valueLabel}`}
          onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
        >
          <span>{valueLabel}</span><ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      {anchor && <FloatingMenu anchor={anchor} treeId={treeId} className="detail-property-menu" label={ariaLabel} onClose={() => setAnchor(null)}>
        <div className="task-submenu-list">
          {options.map((option) => <button
            type="button"
            role="menuitem"
            key={option.value || 'none'}
            disabled={option.disabled}
            className={option.value === selectedValue ? 'selected' : ''}
            aria-label={option.label}
            onClick={() => choose(option.value)}
          >
            {option.icon}<span className="menu-option-label">{option.label}</span>{option.value === selectedValue && <Check size={14} aria-hidden="true" />}
          </button>)}
        </div>
      </FloatingMenu>}
    </>
  )
}

function PriorityProperty({ task, save }: { task: TaskDTO; save: (patch: TaskPatchInput) => void }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const treeId = `detail-priority-${useId()}`
  const shortLabel = { high: '高', medium: '中', low: '低', none: '无' }[task.priority]
  return (
    <>
      <div className="property-row">
        <span className="property-label"><Flag size={17} />优先级</span>
        <button
          type="button"
          className={`property-menu-trigger priority-${task.priority}`}
          disabled={task.status === 'deleted'}
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          aria-label={`优先级：${shortLabel}`}
          onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
        >
          <Flag size={14} fill={task.priority === 'none' ? 'none' : 'currentColor'} aria-hidden="true" /><span>{shortLabel}</span><ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      {anchor && <FloatingMenu anchor={anchor} treeId={treeId} className="detail-property-menu detail-priority-menu" label="优先级" onClose={() => setAnchor(null)}>
        <div className="priority-menu-section">
          <span>优先级</span>
          <div>
            {PRIORITY_ORDER.map((priority) => <button
              type="button"
              key={priority}
              role="menuitemradio"
              aria-checked={task.priority === priority}
              className={`priority-flag priority-${priority}`}
              title={PRIORITY_META[priority].label}
              aria-label={PRIORITY_META[priority].label}
              onClick={() => { setAnchor(null); save({ priority }) }}
            ><Flag size={18} fill={priority === 'none' ? 'none' : 'currentColor'} /></button>)}
          </div>
        </div>
      </FloatingMenu>}
    </>
  )
}

function HeaderPriority({ task, save }: { task: TaskDTO; save: (patch: TaskPatchInput) => void }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const treeId = `detail-header-priority-${useId()}`
  return (
    <>
      <button
        type="button"
        className={`detail-header-priority priority-${task.priority}`}
        disabled={task.status === 'deleted'}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-label={`优先级：${PRIORITY_META[task.priority].label}`}
        title={PRIORITY_META[task.priority].label}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Flag size={20} fill={task.priority === 'none' ? 'none' : 'currentColor'} aria-hidden="true" />
      </button>
      {anchor && <FloatingMenu anchor={anchor} treeId={treeId} className="detail-property-menu detail-priority-menu" label="优先级" onClose={() => setAnchor(null)}>
        <div className="priority-menu-section">
          <span>优先级</span>
          <div>
            {PRIORITY_ORDER.map((priority) => <button
              type="button"
              key={priority}
              role="menuitemradio"
              aria-checked={task.priority === priority}
              className={`priority-flag priority-${priority}`}
              title={PRIORITY_META[priority].label}
              aria-label={PRIORITY_META[priority].label}
              onClick={() => { setAnchor(null); save({ priority }) }}
            ><Flag size={18} fill={priority === 'none' ? 'none' : 'currentColor'} /></button>)}
          </div>
        </div>
      </FloatingMenu>}
    </>
  )
}

function TagProperty({ selectedTagIds, tags, disabled, onToggle, onCreateTag }: { selectedTagIds: string[]; tags: TagDTO[]; disabled: boolean; onToggle: (id: string) => void; onCreateTag?: (name: string) => Promise<TagDTO> }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [draft, setDraft] = useState('')
  const [createdTags, setCreatedTags] = useState<TagDTO[]>([])
  const [creating, setCreating] = useState(false)
  const treeId = `detail-tags-${useId()}`
  const availableTags = [...tags, ...createdTags.filter((created) => !tags.some((tag) => tag.id === created.id))]
  const valueLabel = selectedTagIds.length ? availableTags.filter((tag) => selectedTagIds.includes(tag.id)).map((tag) => tag.name).join('、') : '无'
  const create = async () => {
    const name = draft.trim()
    if (!onCreateTag || !name || creating) return
    setCreating(true)
    try {
      const created = await onCreateTag(name)
      setCreatedTags((current) => current.some((tag) => tag.id === created.id) ? current : [...current, created])
      onToggle(created.id)
      setDraft('')
    } catch {
      // The app-level callback reports the failure while keeping the draft available.
    } finally { setCreating(false) }
  }
  return (
    <>
      <div className="property-row">
        <span className="property-label"><Hash size={17} />标签</span>
        <button type="button" className="property-menu-trigger" disabled={disabled} aria-haspopup="menu" aria-expanded={Boolean(anchor)} aria-label={`标签：${valueLabel}`} onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}><span>{valueLabel}</span><ChevronDown size={14} aria-hidden="true" /></button>
      </div>
      {anchor && <FloatingMenu anchor={anchor} treeId={treeId} className="detail-property-menu detail-tag-menu" label="设置标签" onClose={() => setAnchor(null)}>
        <div className="task-submenu-list">
          {availableTags.length ? availableTags.map((tag) => {
            const selected = selectedTagIds.includes(tag.id)
            return <button type="button" role="menuitemcheckbox" aria-checked={selected} key={tag.id} style={tag.parentTagId ? { paddingLeft: 24 } : undefined} onClick={() => onToggle(tag.id)}><span className="tag-dot" style={{ background: tag.color }} /><span className="menu-option-label">{tag.name}</span>{selected && <Check size={14} aria-hidden="true" />}</button>
          }) : <span className="task-menu-empty">还没有标签</span>}
        </div>
        {onCreateTag && !disabled && <form className="detail-tag-create" onSubmit={(event) => { event.preventDefault(); void create() }}><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="新建标签" aria-label="新建标签名称" disabled={creating} /><button type="submit" disabled={creating || !draft.trim()}>{creating ? '新建中…' : <><Plus size={14} />新建</>}</button></form>}
      </FloatingMenu>}
    </>
  )
}

function Property({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return <label className="property-row"><span className="property-label">{icon}{label}</span><span className="property-value">{children}</span></label>
}

function DateEditor({ task, weekStartsOn, timeFormat, showTimeZone, save, readOnly }: { task: TaskDTO; weekStartsOn: 0 | 1; timeFormat: TimeFormat; showTimeZone: boolean; save: (patch: TaskPatchInput) => void; readOnly: boolean }) {
  return (
    <div className="property-row">
      <span className="property-label"><CalendarClock size={17} />日期与时间</span>
      <TaskSchedulePicker value={task} weekStartsOn={weekStartsOn} timeFormat={timeFormat} showTimeZone={showTimeZone} disabled={readOnly} onApply={save} />
    </div>
  )
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function operationError(label: string, error: unknown): string {
  return `${label}失败：${error instanceof Error ? error.message : '请重试'}`
}
