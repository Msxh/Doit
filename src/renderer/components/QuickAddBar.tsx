import { useEffect, useRef, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import type { CreateTaskInput, EntityKind, ListContentType, ListDTO, SettingsDTO, TagDTO, TaskTemplateDTO } from '../../shared/types'
import { buildAllDayPatch, runtimeTimeZone } from '../taskDates'
import { parseQuickAdd } from '../quickAddParser'
import TaskSchedulePicker, { type TaskScheduleValue } from './TaskSchedulePicker'

interface Props {
  contentType: ListContentType
  focusSignal: number
  defaultTaskDate?: string | null
  lists?: ListDTO[]
  tags?: TagDTO[]
  settings?: SettingsDTO
  onCreateTask: (input: CreateTaskInput) => Promise<unknown>
  onCreateFromTemplate?: (templateId: string, overrides: Partial<CreateTaskInput>) => Promise<unknown>
  onCreateNote: (title: string) => Promise<unknown>
}

export default function QuickAddBar({ contentType, focusSignal, defaultTaskDate = null, lists = [], tags = [], settings, onCreateTask, onCreateFromTemplate, onCreateNote }: Props) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<EntityKind>(contentType === 'note' ? 'note' : 'task')
  const [taskSchedule, setTaskSchedule] = useState<TaskScheduleValue>(() => defaultSchedule(defaultTaskDate))
  const [templates, setTemplates] = useState<TaskTemplateDTO[]>([])
  const [templateId, setTemplateId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setKind(contentType === 'note' ? 'note' : 'task'), [contentType])
  useEffect(() => setTaskSchedule(defaultSchedule(defaultTaskDate)), [defaultTaskDate])
  useEffect(() => { if (focusSignal) inputRef.current?.focus() }, [focusSignal])
  useEffect(() => {
    const api = window.doit?.templates
    if (!api) return
    void api.list().then((result) => { if (result.ok) setTemplates(result.data) })
  }, [])

  const add = async () => {
    if ((!title.trim() && !templateId) || submitting) return
    setSubmitting(true)
    try {
      if (kind === 'task') {
        const parsed = parseQuickAdd(title.trim(), taskSchedule, { lists, tags, settings })
        if (templateId && onCreateFromTemplate) {
          const overrides: Partial<CreateTaskInput> = { ...parsed }
          if (!title.trim()) delete overrides.title
          await onCreateFromTemplate(templateId, overrides)
        } else await onCreateTask(parsed)
      }
      else await onCreateNote(title.trim())
      setTitle('')
      setTemplateId('')
      setTaskSchedule(defaultSchedule(defaultTaskDate))
      inputRef.current?.focus()
    } finally { setSubmitting(false) }
  }

  return (
    <div
      className={`quick-add${isEditing ? ' is-editing' : ''}`}
      onFocus={() => setIsEditing(true)}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setIsEditing(false)
      }}
    >
      {contentType === 'mixed' && <div className="quick-kind" role="group" aria-label="新增类型"><button type="button" className={kind === 'task' ? 'active' : ''} onClick={() => setKind('task')}>任务</button><button type="button" className={kind === 'note' ? 'active' : ''} onClick={() => setKind('note')}>笔记</button></div>}
      <Plus className="quick-add-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
      {kind === 'task' && isEditing && templates.length > 0 && <select className="quick-template" aria-label="任务模板" value={templateId} onChange={(event) => setTemplateId(event.target.value)}><option value="">模板</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select>}
      <input ref={inputRef} value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void add() }} placeholder={kind === 'task' ? '添加任务' : '添加一条笔记'} aria-label={kind === 'task' ? '新任务标题' : '新笔记标题'} autoComplete="off" />
      {kind === 'task' && isEditing && <div className="quick-schedule" aria-label="任务日期与时间"><TaskSchedulePicker value={taskSchedule} variant="quick" weekStartsOn={settings?.weekStartsOn ?? 1} onApply={(patch) => setTaskSchedule((current) => ({ ...current, ...patch }))} /></div>}
      <button type="button" className="quick-submit" onClick={() => void add()} disabled={(!title.trim() && !templateId) || submitting} aria-label="保存">{submitting ? <span className="spinner" /> : <Check size={17} />}</button>
    </div>
  )
}

function defaultSchedule(date: string | null | undefined): TaskScheduleValue {
  const timezone = runtimeTimeZone()
  if (date) {
    const patch = buildAllDayPatch(date, timezone)
    return { startAt: patch.startAt ?? null, dueAt: patch.dueAt ?? null, allDay: patch.allDay ?? true, localDate: patch.localDate ?? date, timezone }
  }
  return { startAt: null, dueAt: null, allDay: false, localDate: null, timezone, repeatRule: null, reminders: [] }
}
