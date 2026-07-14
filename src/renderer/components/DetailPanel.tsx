import { useEffect, useRef, useState } from 'react'
import {
  Bell, CalendarClock, ChevronDown, Circle, FileText, Flag, FolderOpen,
  Hash, Plus, Repeat2, RotateCcw, Trash2, X
} from 'lucide-react'
import type {
  ListDTO, NoteDTO, NotePatchInput, Priority, RichTextDocument,
  TagDTO, TaskDTO, TaskPatchInput
} from '../../shared/types'
import { EMPTY_DOCUMENT } from '../../shared/types'
import { fromDateTimeLocal, toDateTimeLocal } from '../api'
import { buildAllDayPatch, clearTaskDatePatch, runtimeTimeZone } from '../taskDates'
import RichTextEditor from './RichTextEditor'

interface Props {
  open: boolean
  task: TaskDTO | null
  note: NoteDTO | null
  lists: ListDTO[]
  tags: TagDTO[]
  initialFocus?: 'default' | 'subtask'
  onClose: () => void
  onUpdateTask: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onUpdateNote: (id: string, patch: NotePatchInput, revision: number) => Promise<NoteDTO>
  onRemoveTask: (id: string) => Promise<void>
  onRemoveNote: (id: string) => Promise<void>
  onRestoreTask: (id: string) => Promise<void>
  onRestoreNote: (id: string) => Promise<void>
}

export default function DetailPanel(props: Props) {
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!props.open) return
    const timer = requestAnimationFrame(() => {
      const preferred = props.initialFocus === 'subtask' ? panelRef.current?.querySelector<HTMLElement>('[data-subtask-focus]') : null
      ;(preferred ?? panelRef.current?.querySelector<HTMLElement>('[data-detail-initial]'))?.focus()
    })
    return () => cancelAnimationFrame(timer)
  }, [props.open, props.initialFocus, props.task?.id, props.note?.id])

  if (!props.open) return null

  const trapFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); props.onClose(); return }
    if (event.key !== 'Tab') return
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return (
    <>
      <button className="detail-scrim" onClick={props.onClose} aria-label="关闭详情" />
      <aside ref={panelRef} className="detail-panel open" role="dialog" aria-modal="true" aria-labelledby="detail-dialog-label" onKeyDown={trapFocus}>
        <h2 id="detail-dialog-label" className="sr-only">{props.task ? '任务详情' : '笔记详情'}</h2>
        {props.task ? (
          <TaskDetail key={props.task.id} task={props.task} lists={props.lists} tags={props.tags} onClose={props.onClose} onUpdate={props.onUpdateTask} onRemove={props.onRemoveTask} onRestore={props.onRestoreTask} />
        ) : props.note ? (
          <NoteDetail key={props.note.id} note={props.note} lists={props.lists} tags={props.tags} onClose={props.onClose} onUpdate={props.onUpdateNote} onRemove={props.onRemoveNote} onRestore={props.onRestoreNote} />
        ) : (
          <div className="detail-empty"><span><FileText size={24} /></span><p>选择一项查看详情</p></div>
        )}
      </aside>
    </>
  )
}

function TaskDetail({ task, lists, tags, onClose, onUpdate, onRemove, onRestore }: {
  task: TaskDTO; lists: ListDTO[]; tags: TagDTO[]; onClose: () => void
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>; onRemove: (id: string) => Promise<void>; onRestore: (id: string) => Promise<void>
}) {
  type SubtaskDraft = { id?: string; title: string; completed: boolean; position: number }
  const [title, setTitle] = useState(task.title)
  const [newSubtask, setNewSubtask] = useState('')
  const [saving, setSaving] = useState(false)
  const [subtasks, setSubtasks] = useState<SubtaskDraft[]>(task.subtasks)
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(task.tags.map((tag) => tag.id))
  const [resetVersion, setResetVersion] = useState(0)
  const revision = useRef(task.revision)
  const queue = useRef(Promise.resolve())
  const editorTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    revision.current = task.revision
    setTitle(task.title)
    setSubtasks(task.subtasks)
    setSelectedTagIds(task.tags.map((tag) => tag.id))
  }, [task.revision, task.title, task.subtasks, task.tags])

  const save = (patch: TaskPatchInput) => {
    setSaving(true)
    queue.current = queue.current.then(async () => {
      const updated = await onUpdate(task.id, patch, revision.current)
      revision.current = updated.revision
    }).catch(() => {
      revision.current = task.revision
      setTitle(task.title)
      setSubtasks(task.subtasks)
      setSelectedTagIds(task.tags.map((tag) => tag.id))
      setNewSubtask('')
      setResetVersion((version) => version + 1)
    }).finally(() => setSaving(false))
    return queue.current
  }

  const saveEditor = (document: RichTextDocument, text: string) => {
    if (editorTimer.current) clearTimeout(editorTimer.current)
    editorTimer.current = setTimeout(() => save({ description: document, descriptionText: text }), 500)
  }

  const replaceSubtasks = (next: SubtaskDraft[]) => {
    setSubtasks(next)
    save({ subtasks: next.map(({ title: itemTitle, completed, position }) => ({ title: itemTitle, completed, position })) })
  }
  const addSubtask = () => {
    if (!newSubtask.trim()) return
    replaceSubtasks([...subtasks, { id: `local-${Date.now()}`, title: newSubtask.trim(), completed: false, position: Date.now() }])
    setNewSubtask('')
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
        <button data-detail-initial onClick={onClose} aria-label="关闭详情"><X size={18} /></button>
      </header>
      <div className="detail-scroll">
        <textarea
          className="detail-title-input"
          value={title}
          rows={2}
          disabled={task.status !== 'active'}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => { if (title.trim() && title.trim() !== task.title) save({ title: title.trim() }) }}
          aria-label="任务标题"
        />

        <div className="detail-properties">
          <DateEditor task={task} save={save} readOnly={task.status !== 'active'} />
          <Property icon={<Flag size={17} />} label="优先级">
            <span className={`priority-property priority-${task.priority}`}><Flag size={14} aria-hidden="true" /><select disabled={task.status === 'deleted'} value={task.priority} onChange={(event) => save({ priority: event.target.value as Priority })} aria-label="优先级">
              <option value="none">无</option><option value="low">低</option><option value="medium">中</option><option value="high">高</option>
            </select></span>
          </Property>
          <Property icon={<FolderOpen size={17} />} label="清单">
            <select disabled={task.status === 'deleted'} value={task.listId} onChange={(event) => save({ listId: event.target.value })} aria-label="所属清单">
              {lists.map((list) => <option key={list.id} value={list.id} disabled={list.contentType === 'note'}>{list.name}{list.contentType === 'note' ? '（仅笔记）' : ''}</option>)}
            </select>
          </Property>
          <RepeatEditor key={`repeat-${task.revision}-${resetVersion}`} task={task} save={save} readOnly={task.status !== 'active'} />
          <ReminderEditor key={`reminders-${task.revision}-${resetVersion}`} task={task} save={save} readOnly={task.status !== 'active'} />
          <details className="tag-property">
            <summary><span><Hash size={17} />标签</span><span className="property-value">{selectedTagIds.length ? tags.filter((tag) => selectedTagIds.includes(tag.id)).map((tag) => tag.name).join('、') : '无'}<ChevronDown size={14} /></span></summary>
            <div className="tag-options">
              {tags.length ? tags.map((tag) => <label key={tag.id}><input type="checkbox" disabled={task.status === 'deleted'} checked={selectedTagIds.includes(tag.id)} onChange={() => toggleTag(tag.id)} /><span className="tag-dot" style={{ background: tag.color }} />{tag.name}</label>) : <p>在设置中创建标签</p>}
            </div>
          </details>
        </div>

        <section className="subtask-section" aria-labelledby="subtask-title">
          <h3 id="subtask-title">子任务 <span>{subtasks.filter((item) => item.completed).length}/{subtasks.length}</span></h3>
          {subtasks.map((item, index) => (
            <label className="subtask-row" key={item.id ?? `${item.position}-${index}`}>
              <input type="checkbox" disabled={task.status !== 'active'} checked={item.completed} onChange={() => replaceSubtasks(subtasks.map((subtask, itemIndex) => ({ ...subtask, completed: index === itemIndex ? !subtask.completed : subtask.completed })))} />
              <span>{item.title}</span>
            </label>
          ))}
          {task.status === 'active' && <div className="subtask-add"><Plus size={16} /><input data-subtask-focus value={newSubtask} onChange={(event) => setNewSubtask(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') addSubtask() }} placeholder="添加子任务" aria-label="新子任务标题" /></div>}
        </section>

        <section className="description-section" aria-labelledby="description-title">
          <h3 id="description-title">描述</h3>
          <RichTextEditor key={`description-${task.revision}-${resetVersion}`} content={task.description ?? EMPTY_DOCUMENT} label="任务描述" readOnly={task.status !== 'active'} onChange={saveEditor} />
        </section>
      </div>
      <footer className="detail-footer">
        {task.status === 'deleted' ? <button className="primary-button" onClick={() => onRestore(task.id)}><RotateCcw size={16} />恢复任务</button> : <>{task.status === 'completed' && <button className="secondary-button" onClick={() => onRestore(task.id)}><RotateCcw size={16} />恢复任务</button>}<button className="danger-button" onClick={() => { if (window.confirm('将此任务移至回收站？')) onRemove(task.id) }}><Trash2 size={16} />移至回收站</button></>}
      </footer>
    </div>
  )
}

function NoteDetail({ note, lists, tags, onClose, onUpdate, onRemove, onRestore }: {
  note: NoteDTO; lists: ListDTO[]; tags: TagDTO[]; onClose: () => void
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
      <header className="detail-header"><span className="detail-type"><FileText size={15} />笔记</span><span className={`save-status${saving ? ' saving' : ''}`}>{saving ? '保存中…' : '已保存'}</span><button data-detail-initial onClick={onClose} aria-label="关闭详情"><X size={18} /></button></header>
      <div className="detail-scroll">
        <textarea className="detail-title-input" disabled={note.status === 'deleted'} value={title} rows={2} onChange={(event) => setTitle(event.target.value)} onBlur={() => { if (title.trim() && title.trim() !== note.title) save({ title: title.trim() }) }} aria-label="笔记标题" />
        <div className="detail-properties">
          <Property icon={<FolderOpen size={17} />} label="清单"><select disabled={note.status === 'deleted'} value={note.listId} onChange={(event) => save({ listId: event.target.value })} aria-label="所属清单">{lists.map((list) => <option key={list.id} value={list.id} disabled={list.contentType === 'task'}>{list.name}{list.contentType === 'task' ? '（仅任务）' : ''}</option>)}</select></Property>
          <details className="tag-property"><summary><span><Hash size={17} />标签</span><span className="property-value">{selectedTagIds.length ? tags.filter((tag) => selectedTagIds.includes(tag.id)).map((tag) => tag.name).join('、') : '无'}<ChevronDown size={14} /></span></summary><div className="tag-options">{tags.map((tag) => <label key={tag.id}><input type="checkbox" disabled={note.status === 'deleted'} checked={selectedTagIds.includes(tag.id)} onChange={() => toggleTag(tag.id)} /><span className="tag-dot" style={{ background: tag.color }} />{tag.name}</label>)}</div></details>
        </div>
        <section className="description-section note-editor-section"><RichTextEditor key={`note-content-${note.revision}-${resetVersion}`} content={note.content ?? EMPTY_DOCUMENT} label="笔记正文" readOnly={note.status === 'deleted'} onChange={saveEditor} /></section>
      </div>
      <footer className="detail-footer">{note.status === 'deleted' ? <button className="primary-button" onClick={() => onRestore(note.id)}><RotateCcw size={16} />恢复笔记</button> : <button className="danger-button" onClick={() => { if (window.confirm('将此笔记移至回收站？')) onRemove(note.id) }}><Trash2 size={16} />移至回收站</button>}</footer>
    </div>
  )
}

function Property({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return <label className="property-row"><span className="property-label">{icon}{label}</span><span className="property-value">{children}</span></label>
}

function DateEditor({ task, save, readOnly }: { task: TaskDTO; save: (patch: TaskPatchInput) => void; readOnly: boolean }) {
  if (readOnly) return <Property icon={<CalendarClock size={17} />} label="日期"><span>{task.localDate ?? (task.dueAt ? new Date(task.dueAt).toLocaleString() : '无')}</span></Property>
  const setAllDay = (checked: boolean) => {
    if (checked) {
      const date = task.localDate ?? (task.dueAt ? new Date(task.dueAt).toLocaleDateString('sv-SE') : new Date().toLocaleDateString('sv-SE'))
      save(buildAllDayPatch(date, runtimeTimeZone()))
    } else save({ allDay: false, localDate: null })
  }
  return (
    <div className="property-block">
      <div className="property-row"><span className="property-label"><CalendarClock size={17} />日期与时间</span><label className="compact-check"><input type="checkbox" checked={task.allDay} onChange={(event) => setAllDay(event.target.checked)} />全天</label></div>
      <div className="date-range-editor">
        {task.allDay ? (
          <label><span>日期</span><input type="date" value={task.localDate ?? ''} onChange={(event) => save(event.target.value ? buildAllDayPatch(event.target.value, runtimeTimeZone()) : clearTaskDatePatch())} /></label>
        ) : (
          <><label><span>开始</span><input type="datetime-local" value={toDateTimeLocal(task.startAt)} onChange={(event) => save({ startAt: fromDateTimeLocal(event.target.value), allDay: false, localDate: null })} /></label><label><span>截止</span><input type="datetime-local" value={toDateTimeLocal(task.dueAt)} onChange={(event) => save({ dueAt: fromDateTimeLocal(event.target.value), allDay: false, localDate: null })} /></label></>
        )}
      </div>
    </div>
  )
}

function RepeatEditor({ task, save, readOnly }: { task: TaskDTO; save: (patch: TaskPatchInput) => void; readOnly: boolean }) {
  const parsed = parseRule(task.repeatRule?.rrule)
  const [frequency, setFrequency] = useState(parsed.frequency)
  const [interval, setInterval] = useState(parsed.interval)
  const [until, setUntil] = useState(parsed.until)
  const [mode, setMode] = useState(task.repeatRule?.mode ?? 'scheduled')
  if (readOnly) return <Property icon={<Repeat2 size={17} />} label="重复"><span>{repeatLabel(frequency, interval)}</span></Property>
  const apply = () => {
    if (frequency === 'none') return save({ repeatRule: null })
    const rule = `FREQ=${frequency};INTERVAL=${Math.max(1, interval)}${until ? `;UNTIL=${until.replaceAll('-', '')}T235959Z` : ''}`
    save({ repeatRule: { rrule: rule, mode } })
  }
  return (
    <details className="tag-property advanced-property">
      <summary><span><Repeat2 size={17} />重复</span><span className="property-value">{repeatLabel(frequency, interval)}<ChevronDown size={14} /></span></summary>
      <div className="advanced-options">
        <label><span>频率</span><select value={frequency} onChange={(event) => setFrequency(event.target.value)}><option value="none">不重复</option><option value="DAILY">天</option><option value="WEEKLY">周</option><option value="MONTHLY">月</option><option value="YEARLY">年</option></select></label>
        {frequency !== 'none' && <><label><span>每隔</span><input type="number" min="1" max="999" value={interval} onChange={(event) => setInterval(Number(event.target.value))} /></label><label><span>结束于</span><input type="date" value={until} onChange={(event) => setUntil(event.target.value)} /></label><label><span>基准</span><select value={mode} onChange={(event) => setMode(event.target.value as 'scheduled' | 'completion')}><option value="scheduled">原计划时间</option><option value="completion">完成时间</option></select></label></>}
        <button type="button" className="secondary-button" onClick={apply}>应用规则</button>
      </div>
    </details>
  )
}

function ReminderEditor({ task, save, readOnly }: { task: TaskDTO; save: (patch: TaskPatchInput) => void; readOnly: boolean }) {
  const [preset, setPreset] = useState('-10')
  const [reminders, setReminders] = useState(() => task.reminders.map(({ offsetMinutes, triggerAt }) => ({ offsetMinutes, triggerAt })))
  useEffect(() => setReminders(task.reminders.map(({ offsetMinutes, triggerAt }) => ({ offsetMinutes, triggerAt }))), [task.revision, task.reminders])
  if (readOnly) return <Property icon={<Bell size={17} />} label="提醒"><span>{reminders.length ? `${reminders.length} 个` : '无'}</span></Property>
  const add = () => {
    const offset = Number(preset)
    if (reminders.some((item) => item.offsetMinutes === offset && !item.triggerAt)) return
    const next = [...reminders, { offsetMinutes: offset, triggerAt: null }]
    setReminders(next)
    save({ reminders: next })
  }
  return (
    <details className="tag-property advanced-property">
      <summary><span><Bell size={17} />提醒</span><span className="property-value">{reminders.length ? `${reminders.length} 个` : '无'}<ChevronDown size={14} /></span></summary>
      <div className="reminder-options">
        {reminders.map((reminder, index) => <span className="reminder-chip" key={`${reminder.offsetMinutes ?? 'at'}-${reminder.triggerAt ?? index}`}>{reminderLabel(reminder.offsetMinutes)}<button type="button" onClick={() => { const next = reminders.filter((_, itemIndex) => itemIndex !== index); setReminders(next); save({ reminders: next }) }} aria-label={`移除${reminderLabel(reminder.offsetMinutes)}提醒`}><X size={13} /></button></span>)}
        <div><select value={preset} onChange={(event) => setPreset(event.target.value)} aria-label="新增提醒时间"><option value="0">准时</option><option value="-10">提前 10 分钟</option><option value="-30">提前 30 分钟</option><option value="-60">提前 1 小时</option><option value="-1440">提前 1 天</option></select><button type="button" onClick={add}><Plus size={15} />添加</button></div>
      </div>
    </details>
  )
}

function parseRule(rule?: string) {
  const frequency = rule?.match(/FREQ=([^;]+)/)?.[1] ?? 'none'
  const interval = Number(rule?.match(/INTERVAL=(\d+)/)?.[1] ?? 1)
  const rawUntil = rule?.match(/UNTIL=(\d{4})(\d{2})(\d{2})/) 
  const until = rawUntil ? `${rawUntil[1]}-${rawUntil[2]}-${rawUntil[3]}` : ''
  return { frequency, interval, until }
}

function repeatLabel(frequency: string, interval: number): string {
  if (frequency === 'none') return '不重复'
  const unit: Record<string, string> = { DAILY: '天', WEEKLY: '周', MONTHLY: '月', YEARLY: '年' }
  return interval === 1 ? `每${unit[frequency]}` : `每 ${interval} ${unit[frequency]}`
}

function reminderLabel(offset: number | null): string {
  if (offset === 0) return '准时'
  if (offset === -1440) return '提前 1 天'
  if (offset === -60) return '提前 1 小时'
  if (offset !== null) return `提前 ${Math.abs(offset)} 分钟`
  return '指定时间'
}
