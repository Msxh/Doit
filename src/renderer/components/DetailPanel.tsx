import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import {
  Ban, CalendarClock, CalendarX, Check, ChevronDown, Circle, FileText, Flag, FolderOpen,
  Hash, MoreHorizontal, Paperclip, Pin, Plus, RotateCcw, Timer, Trash2, X
} from 'lucide-react'
import type {
  CheckItemDTO, ListDTO, NoteDTO, NotePatchInput, RelocateTaskInput, RichTextDocument,
  SectionDTO, TagDTO, TaskDTO, TaskPatchInput, TimeFormat
} from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import { unwrap } from '../api'
import { currentTaskOccurrenceKey } from '../taskDates'
import FloatingMenu from './FloatingMenu'
import ListIcon from './ListIcon'
import RichTextEditor from './RichTextEditor'
import TaskActionsMenu from './TaskActionsMenu'
import TaskSchedulePicker from './TaskSchedulePicker'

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

  const task = props.task ?? (props.note ? null : retainedTask)
  const note = props.note ?? (props.task ? null : retainedNote)

  useEffect(() => {
    if (!props.open) return
    const timer = requestAnimationFrame(() => {
      const preferred = props.initialFocus === 'subtask' ? panelRef.current?.querySelector<HTMLElement>('[data-subtask-focus]') : null
      ;(preferred ?? panelRef.current?.querySelector<HTMLElement>('[data-detail-initial]'))?.focus()
    })
    return () => cancelAnimationFrame(timer)
  }, [props.open, props.initialFocus, task?.id, note?.id])

  if (!props.open) return null

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return
    if (event.key === 'Escape') { event.preventDefault(); props.onClose(); return }
  }

  return (
    <>
      <button type="button" className="detail-scrim" tabIndex={-1} aria-label="点击空白处关闭详情" onClick={props.onClose} />
      <aside ref={panelRef} className="detail-panel open" role="dialog" aria-labelledby="detail-dialog-label" onKeyDown={handlePanelKeyDown} style={{ '--detail-width': '400px' } as CSSProperties}>
        <h2 id="detail-dialog-label" className="sr-only">{task ? '任务详情' : '笔记详情'}</h2>
        {task ? (
          <TaskDetail key={task.id} task={task} childTasks={props.childTasks ?? []} childTasksLoading={props.childTasksLoading ?? false} childTasksError={props.childTasksError ?? false} lists={props.lists} sections={props.sections ?? []} tags={props.tags} weekStartsOn={props.weekStartsOn ?? 0} timeFormat={props.timeFormat ?? 'system'} showTimeZone={props.showTimeZone ?? false} focusMinutes={props.focusMinutes} onClose={props.onClose} onUpdate={props.onUpdateTask} onRemove={props.onRemoveTask} onRestore={props.onRestoreTask} onAbandon={props.onAbandonTask ?? (async () => undefined)} onSkipOccurrence={props.onSkipTaskOccurrence ?? (async () => undefined)} onStartFocus={props.onStartFocus ?? (async () => undefined)} onDuplicate={props.onDuplicateTask} onCopyLink={props.onCopyTaskLink} onOpenStickyNote={props.onOpenTaskStickyNote} onConvertToNote={props.onConvertTaskToNote} onCreateTag={props.onCreateTag} onRelocate={props.onRelocateTask ?? (async () => undefined)} onCreateChildTask={props.onCreateChildTask ?? (async () => task)} onToggleChildTask={props.onToggleChildTask ?? (async () => undefined)} onRetryChildTasks={props.onRetryChildTasks ?? (() => undefined)} onOpenTask={props.onOpenTask ?? (() => undefined)} onRelationsChanged={props.onRelationsChanged ?? (async () => undefined)} onError={props.onError ?? (() => undefined)} />
        ) : note ? (
          <NoteDetail key={note.id} note={note} lists={props.lists} sections={props.sections ?? []} tags={props.tags} onClose={props.onClose} onUpdate={props.onUpdateNote} onRemove={props.onRemoveNote} onRestore={props.onRestoreNote} />
        ) : (
          <div className="detail-empty"><span><FileText size={24} /></span><p>选择一项查看详情</p></div>
        )}
      </aside>
    </>
  )
}

function TaskDetail({ task, childTasks, childTasksLoading, childTasksError, lists, sections, tags, weekStartsOn, timeFormat, showTimeZone, focusMinutes, onClose, onUpdate, onRemove, onRestore, onAbandon, onSkipOccurrence, onStartFocus, onDuplicate, onCopyLink, onOpenStickyNote, onConvertToNote, onCreateTag, onRelocate, onCreateChildTask, onToggleChildTask, onRetryChildTasks, onOpenTask, onRelationsChanged, onError }: {
  task: TaskDTO; childTasks: TaskDTO[]; childTasksLoading: boolean; childTasksError: boolean; lists: ListDTO[]; sections: SectionDTO[]; tags: TagDTO[]; weekStartsOn: 0 | 1; timeFormat: TimeFormat; showTimeZone: boolean; focusMinutes?: number; onClose: () => void
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>; onRemove: (id: string) => Promise<void>; onRestore: (id: string) => Promise<void>
  onAbandon: (task: TaskDTO) => Promise<void>; onSkipOccurrence: (task: TaskDTO, occurrenceKey: string) => Promise<void>; onStartFocus: (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => Promise<void>
  onDuplicate?: (task: TaskDTO) => Promise<void>; onCopyLink?: (task: TaskDTO) => Promise<void>; onOpenStickyNote?: (task: TaskDTO) => Promise<void>; onConvertToNote?: (task: TaskDTO) => Promise<void>
  onCreateTag?: (name: string) => Promise<TagDTO>
  onRelocate: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<void>
  onCreateChildTask: (parent: TaskDTO, title: string) => Promise<TaskDTO>
  onToggleChildTask: (task: TaskDTO) => Promise<void>
  onRetryChildTasks: () => void
  onOpenTask: (id: string) => void
  onRelationsChanged: () => Promise<void>
  onError: (message: string) => void
}) {
  const [title, setTitle] = useState(task.title)
  const [newSubtask, setNewSubtask] = useState('')
  const [newCheckItem, setNewCheckItem] = useState('')
  const [saving, setSaving] = useState(false)
  const [checkItems, setCheckItems] = useState<CheckItemDTO[]>(task.checkItems)
  const [editingCheckItemId, setEditingCheckItemId] = useState<string | null>(null)
  const [checkItemDraft, setCheckItemDraft] = useState('')
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(task.tags.map((tag) => tag.id))
  const [estimatedFocus, setEstimatedFocus] = useState(task.estimatedFocusMinutes?.toString() ?? '')
  const [resetVersion, setResetVersion] = useState(0)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState(task.title)
  const [templateSaving, setTemplateSaving] = useState(false)
  const [templateError, setTemplateError] = useState('')
  const [busyChildId, setBusyChildId] = useState<string | null>(null)
  const revision = useRef(task.revision)
  const queue = useRef(Promise.resolve())
  const editorTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const templateTrigger = useRef<HTMLButtonElement>(null)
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
      setNewSubtask('')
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

  const addSubtask = async () => {
    if (!newSubtask.trim()) return
    try {
      await onCreateChildTask(task, newSubtask.trim())
      setNewSubtask('')
    } catch (error) { onError(operationError('添加子任务', error)) }
  }
  const toggleChildTask = async (child: TaskDTO) => {
    if (busyChildId) return
    setBusyChildId(child.id)
    try { await onToggleChildTask(child) }
    finally { setBusyChildId(null) }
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
  const scheduleCheckItem = async (item: CheckItemDTO, field: 'dueAt' | 'reminderAt', value: string) => {
    try {
      const updated = unwrap(await window.doit.checkItems.update(item.id, { [field]: value ? new Date(value).toISOString() : null }))
      setCheckItems((current) => current.map((entry) => entry.id === item.id ? updated : entry))
      await onRelationsChanged()
    } catch (error) { setCheckItems(task.checkItems); onError(operationError('安排检查事项', error)) }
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
  const saveTemplate = async () => {
    const name = templateName.trim()
    if (!name) return
    setTemplateSaving(true); setTemplateError('')
    try { unwrap(await window.doit.templates.create(name, task.id)); setTemplateOpen(false) }
    catch (error) { const message = operationError('保存模板', error); setTemplateName(name); setTemplateError(message); onError(message) }
    finally { setTemplateSaving(false) }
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

  return (
    <div className="detail-inner">
      <header className="detail-header">
        <span className="detail-type"><Circle size={15} />任务</span>
        <span className={`save-status${saving ? ' saving' : ''}`}>{saving ? '保存中…' : '已保存'}</span>
        <button ref={actionsTrigger} className="detail-more" type="button" aria-label="更多任务操作" aria-haspopup="menu" aria-expanded={actionsOpen} onClick={() => setActionsOpen((open) => !open)}><MoreHorizontal size={18} /></button>
        <button className="detail-close" data-detail-initial onClick={onClose} aria-label="关闭详情"><X size={18} /></button>
      </header>
      <div className="detail-scroll">
        {task.parentPath.length > 0 && <nav className="detail-parent-path" aria-label="父任务路径">{task.parentPath.map((parent) => <button type="button" key={parent.id} onClick={() => onOpenTask(parent.id)}>{parent.title}</button>)}</nav>}
        <textarea
          className="detail-title-input"
          value={title}
          rows={2}
          disabled={task.status !== 'active'}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => { const next = title.trim(); if (!next) setTitle(task.title); else if (next !== task.title) save({ title: next }); else if (title !== next) setTitle(next) }}
          aria-label="任务标题"
        />

        <div className="detail-properties">
          <DateEditor task={task} weekStartsOn={weekStartsOn} timeFormat={timeFormat} showTimeZone={showTimeZone} save={save} readOnly={task.status !== 'active'} />
          <PriorityProperty task={task} save={save} />
          <div className="property-row">
            <span className="property-label"><Pin size={17} />置顶</span>
            <button type="button" className={`property-menu-trigger${task.pinned ? ' active' : ''}`} role="switch" aria-checked={task.pinned} aria-label="置顶任务" disabled={task.status !== 'active'} onClick={() => save({ pinned: !task.pinned })}><Pin size={14} fill={task.pinned ? 'currentColor' : 'none'} aria-hidden="true" /><span>{task.pinned ? '已置顶' : '未置顶'}</span></button>
          </div>
          <PropertyMenu
            icon={<FolderOpen size={17} />}
            label="清单"
            ariaLabel="所属清单"
            valueLabel={lists.find((list) => list.id === task.listId)?.name ?? '未找到清单'}
            disabled={task.status === 'deleted'}
            options={lists.map((list) => ({ value: list.id, label: `${list.name}${list.contentType === 'note' ? '（仅笔记）' : ''}`, disabled: list.contentType === 'note', icon: <ListIcon icon={list.icon} color={list.color} decorative size={15} /> }))}
            selectedValue={task.listId}
            onSelect={(listId) => onRelocate(task, { listId, sectionId: null, parentTaskId: null })}
          />
          <PropertyMenu
            icon={<FolderOpen size={17} />}
            label="栏目"
            ariaLabel="所属栏目"
            valueLabel={sections.find((section) => section.id === task.sectionId)?.name ?? '未分组'}
            disabled={task.status === 'deleted'}
            options={[{ value: '', label: '未分组' }, ...sections.filter((section) => section.listId === task.listId).map((section) => ({ value: section.id, label: section.name }))]}
            selectedValue={task.sectionId ?? ''}
            onSelect={(sectionId) => onRelocate(task, { sectionId: sectionId || null })}
          />
          <Property icon={<Timer size={17} />} label="预计专注"><input className="property-number-input" type="number" min="0" max="10080" disabled={task.status !== 'active'} value={estimatedFocus} placeholder="分钟" aria-label="预计专注分钟" onChange={(event) => setEstimatedFocus(event.target.value)} onBlur={() => { const next = estimatedFocus ? Number(estimatedFocus) : null; if (next !== (task.estimatedFocusMinutes ?? null)) save({ estimatedFocusMinutes: next }) }} /></Property>
          <TagProperty selectedTagIds={selectedTagIds} tags={tags} disabled={task.status === 'deleted'} onToggle={toggleTag} onCreateTag={onCreateTag} />
        </div>

        <section className="subtask-section" aria-labelledby="child-task-title">
          <h3 id="child-task-title">子任务 <span>{childTasks.filter((child) => child.status === 'completed').length}/{childTasks.length} · {task.parentPath.length + 1}/5 级</span></h3>
          {childTasksLoading && childTasks.length === 0 && <div className="subtask-state"><span className="spinner" />读取中</div>}
          {childTasksError && childTasks.length === 0 && <div className="subtask-state error" role="alert"><span>子任务读取失败</span><button type="button" onClick={onRetryChildTasks}>重试</button></div>}
          {childTasks.map((child) => <div className={`subtask-row child-task-row status-${child.status}`} key={child.id}>
            {child.status === 'abandoned'
              ? <button type="button" className="child-task-status abandoned" disabled={busyChildId === child.id || task.status === 'deleted'} aria-label={`恢复不会做子任务：${child.title}`} onClick={() => void toggleChildTask(child)}><Ban size={15} /></button>
              : <input type="checkbox" aria-label={`${child.status === 'completed' ? '恢复' : '完成'}子任务：${child.title}`} disabled={busyChildId === child.id || task.status === 'deleted'} checked={child.status === 'completed'} onChange={() => void toggleChildTask(child)} />}
            <button type="button" className="child-task-title" onClick={() => onOpenTask(child.id)} aria-label={`打开子任务：${child.title}`}><span>{child.title}</span>{child.priority !== 'none' && <Flag size={13} className={`priority-${child.priority}`} fill="currentColor" aria-label={PRIORITY_META[child.priority].label} />}</button>
          </div>)}
          {task.status === 'active' && task.parentPath.length < 4 && <div className="subtask-add"><Plus size={16} /><input data-subtask-focus value={newSubtask} onChange={(event) => setNewSubtask(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addSubtask() }} placeholder="添加完整子任务" aria-label="新子任务标题" /></div>}
        </section>

        <section className="subtask-section" aria-labelledby="check-item-title">
          <h3 id="check-item-title">检查事项 <span>{checkItems.filter((item) => item.completed).length}/{checkItems.length}</span></h3>
          {checkItems.map((item, index) => <div className="subtask-row check-item-row" key={item.id}><input type="checkbox" aria-label={item.title} disabled={task.status !== 'active'} checked={item.completed} onChange={() => void toggleCheckItem(item)} />{editingCheckItemId === item.id ? <input className="check-item-title-input" autoFocus aria-label={`编辑检查事项：${item.title}`} value={checkItemDraft} onChange={(event) => setCheckItemDraft(event.target.value)} onBlur={() => void renameCheckItem(item, checkItemDraft)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); void renameCheckItem(item, checkItemDraft) } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setEditingCheckItemId(null); setCheckItemDraft('') } }} /> : <button type="button" className="check-item-title" disabled={task.status !== 'active'} onClick={() => { setEditingCheckItemId(item.id); setCheckItemDraft(item.title) }}>{item.title}</button>}{task.status === 'active' && <span className="check-item-schedule"><input className="check-item-date" type="datetime-local" aria-label={`检查事项日期：${item.title}`} value={toLocalDateTimeInput(item.dueAt)} onChange={(event) => void scheduleCheckItem(item, 'dueAt', event.target.value)} /><input className="check-item-date" type="datetime-local" aria-label={`检查事项提醒：${item.title}`} value={toLocalDateTimeInput(item.reminderAt)} onChange={(event) => void scheduleCheckItem(item, 'reminderAt', event.target.value)} /></span>}{task.status === 'active' && <span className="check-item-actions"><button disabled={index === 0} onClick={() => void moveCheckItem(index, index - 1)} aria-label={`上移检查事项：${item.title}`}>↑</button><button disabled={index === checkItems.length - 1} onClick={() => void moveCheckItem(index, index + 1)} aria-label={`下移检查事项：${item.title}`}>↓</button><button onClick={() => void removeCheckItem(item)} aria-label={`删除检查事项：${item.title}`}><X size={13} /></button></span>}</div>)}
          {task.status === 'active' && <div className="subtask-add"><Plus size={16} /><input data-check-item-focus value={newCheckItem} onChange={(event) => setNewCheckItem(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void addCheckItem() }} placeholder="添加检查事项" aria-label="新检查事项标题" /></div>}
        </section>

        <section className="description-section" aria-labelledby="description-title">
          <h3 id="description-title">描述</h3>
          <RichTextEditor key={`description-${task.id}-${resetVersion}`} content={task.description ?? EMPTY_DOCUMENT} label="任务描述" readOnly={task.status !== 'active'} onChange={saveEditor} />
        </section>
        <section className="attachment-section" aria-labelledby="attachment-title"><h3 id="attachment-title">附件 <span>{task.attachments?.length ?? 0}/20</span></h3><div className="attachment-list">{task.attachments?.map((attachment) => <article key={attachment.id}><Paperclip size={15} /><button className="attachment-open" type="button" onClick={() => void openAttachment(attachment.assetId)}><strong>{attachment.name}</strong><span>{formatFileSize(attachment.size)}</span></button>{task.status === 'active' && <button type="button" aria-label={`删除附件：${attachment.name}`} onClick={() => void removeAttachment(attachment.id)}><X size={14} /></button>}</article>)}</div>{task.status === 'active' && <button className="secondary-button" type="button" onClick={() => void importAttachment()}><Paperclip size={15} />添加附件</button>}</section>
      </div>
      <footer className="detail-footer">
        {task.status === 'deleted' ? <button className="primary-button" onClick={() => void runParentAction(() => onRestore(task.id))}><RotateCcw size={16} />恢复任务</button> : <>{(task.status === 'completed' || task.status === 'abandoned') && <button className="secondary-button" onClick={() => void runParentAction(() => onRestore(task.id))}><RotateCcw size={16} />恢复任务</button>}{task.status === 'active' && <button ref={templateTrigger} className="secondary-button" aria-haspopup="dialog" aria-expanded={templateOpen} onClick={() => { setTemplateName(task.title); setTemplateError(''); setTemplateOpen(true) }}><FileText size={16} />保存模板</button>}{task.status === 'active' && <button className="secondary-button" onClick={() => void runParentAction(() => onStartFocus(task, 'pomodoro'))}><Timer size={16} />开始专注</button>}{task.status === 'active' && occurrenceKey && <button className="secondary-button" onClick={() => void runParentAction(() => onSkipOccurrence(task, occurrenceKey))}><CalendarX size={16} />跳过本次</button>}{task.status === 'active' && <button className="secondary-button" onClick={() => void runParentAction(() => onAbandon(task))}><Ban size={16} />不会做</button>}<button className="danger-button" onClick={() => void runParentAction(() => onRemove(task.id))}><Trash2 size={16} />移至回收站</button></>}
      </footer>
      {templateOpen && templateTrigger.current && <FloatingMenu anchor={templateTrigger.current} treeId={`task-template-${task.id}`} className="template-save-menu" label="保存任务模板" role="dialog" onClose={() => { if (!templateSaving) { setTemplateOpen(false); setTemplateError('') } }}><form onSubmit={(event) => { event.preventDefault(); void saveTemplate() }}><label htmlFor={`template-name-${task.id}`}>模板名称</label><input id={`template-name-${task.id}`} autoFocus value={templateName} maxLength={500} disabled={templateSaving} onChange={(event) => setTemplateName(event.target.value)} /><div><button type="button" disabled={templateSaving} onClick={() => { setTemplateOpen(false); setTemplateError('') }}>取消</button><button className="primary-button" type="submit" disabled={templateSaving || !templateName.trim()}>{templateSaving ? '保存中…' : '保存'}</button></div>{templateError && <p role="alert">{templateError}</p>}</form></FloatingMenu>}
      {actionsOpen && actionsTrigger.current && <TaskActionsMenu task={task} anchor={actionsTrigger.current} anchorPoint={null} lists={lists} tags={tags} weekStartsOn={weekStartsOn} timeZone={task.timezone} focusMinutes={focusMinutes} onLoadSections={async (listId) => {
        if (listId === task.listId) return sections
        return unwrap(await window.doit.sections.list(listId))
      }} onClose={() => setActionsOpen(false)} onUpdate={(patch) => save(patch, { reportError: true, rethrow: true })} onRelocate={(patch) => onRelocate(task, patch)} onComplete={async () => undefined} onAbandon={() => onAbandon(task)} onSkipOccurrence={(key) => onSkipOccurrence(task, key)} onRestore={() => onRestore(task.id)} onRemove={() => onRemove(task.id)} onOpenSubtask={() => { setActionsOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-subtask-focus]')?.focus()) }} onStartFocus={(mode) => onStartFocus(task, mode)} onDuplicate={onDuplicate ? () => onDuplicate(task) : undefined} onCopyLink={onCopyLink ? () => onCopyLink(task) : undefined} onOpenStickyNote={onOpenStickyNote ? () => onOpenStickyNote(task) : undefined} onConvertToNote={onConvertToNote ? () => onConvertToNote(task) : undefined} onCreateTag={onCreateTag} />}
    </div>
  )
}

function NoteDetail({ note, lists, sections, tags, onClose, onUpdate, onRemove, onRestore }: {
  note: NoteDTO; lists: ListDTO[]; sections: SectionDTO[]; tags: TagDTO[]; onClose: () => void
  onUpdate: (id: string, patch: NotePatchInput, revision: number) => Promise<NoteDTO>; onRemove: (id: string) => Promise<void>; onRestore: (id: string) => Promise<void>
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
      <header className="detail-header"><span className="detail-type"><FileText size={15} />笔记</span><span className={`save-status${saving ? ' saving' : ''}`}>{saving ? '保存中…' : '已保存'}</span><button className="detail-close" data-detail-initial onClick={onClose} aria-label="关闭详情"><X size={18} /></button></header>
      <div className="detail-scroll">
        <textarea className="detail-title-input" disabled={note.status === 'deleted'} value={title} rows={2} onChange={(event) => setTitle(event.target.value)} onBlur={() => { const next = title.trim(); if (!next) setTitle(note.title); else if (next !== note.title) save({ title: next }); else if (title !== next) setTitle(next) }} aria-label="笔记标题" />
        <div className="detail-properties">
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
          <TagProperty selectedTagIds={selectedTagIds} tags={tags} disabled={note.status === 'deleted'} onToggle={toggleTag} />
        </div>
        <section className="description-section note-editor-section"><RichTextEditor key={`note-content-${note.id}-${resetVersion}`} content={note.content ?? EMPTY_DOCUMENT} label="笔记正文" readOnly={note.status === 'deleted'} onChange={saveEditor} /></section>
      </div>
      <footer className="detail-footer">{note.status === 'deleted' ? <button className="primary-button" onClick={() => void onRestore(note.id).catch(() => undefined)}><RotateCcw size={16} />恢复笔记</button> : <button className="danger-button" onClick={() => void onRemove(note.id).catch(() => undefined)}><Trash2 size={16} />移至回收站</button>}</footer>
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
            return <button type="button" role="menuitemcheckbox" aria-checked={selected} key={tag.id} onClick={() => onToggle(tag.id)}><span className="tag-dot" style={{ background: tag.color }} /><span className="menu-option-label">{tag.name}</span>{selected && <Check size={14} aria-hidden="true" />}</button>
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

function toLocalDateTimeInput(value?: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function operationError(label: string, error: unknown): string {
  return `${label}失败：${error instanceof Error ? error.message : '请重试'}`
}
