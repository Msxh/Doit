import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, FileText, Flag, FolderInput, Paperclip, Plus, Tags, TextCursorInput } from 'lucide-react'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import type { CreateTaskInput, EntityKind, ListContentType, ListDTO, Priority, SettingsDTO, TagDTO, TaskTemplateDTO } from '../../shared/types'
import { buildAllDayPatch, runtimeTimeZone } from '../taskDates'
import { parseQuickAdd } from '../quickAddParser'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'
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

interface QuickTaskProperties {
  priority: Priority | null
  listId: string | null
  tagIds: string[]
  attachAfterCreate: boolean
}

const EMPTY_PROPERTIES: QuickTaskProperties = { priority: null, listId: null, tagIds: [], attachAfterCreate: false }

export default function QuickAddBar({ contentType, focusSignal, defaultTaskDate = null, lists = [], tags = [], settings, onCreateTask, onCreateFromTemplate, onCreateNote }: Props) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<EntityKind>(contentType === 'note' ? 'note' : 'task')
  const [taskSchedule, setTaskSchedule] = useState<TaskScheduleValue>(() => defaultSchedule(defaultTaskDate))
  const [templates, setTemplates] = useState<TaskTemplateDTO[]>([])
  const [templateId, setTemplateId] = useState('')
  const [properties, setProperties] = useState<QuickTaskProperties>(EMPTY_PROPERTIES)
  const [propertiesAnchor, setPropertiesAnchor] = useState<HTMLButtonElement | null>(null)
  const [inputSettings, setInputSettings] = useState(() => ({ smartDateParsing: settings?.smartDateParsing !== false, smartTagParsing: settings?.smartTagParsing !== false }))
  const [submitting, setSubmitting] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setKind(contentType === 'note' ? 'note' : 'task'), [contentType])
  useEffect(() => setTaskSchedule(defaultSchedule(defaultTaskDate)), [defaultTaskDate])
  useEffect(() => setInputSettings({ smartDateParsing: settings?.smartDateParsing !== false, smartTagParsing: settings?.smartTagParsing !== false }), [settings?.smartDateParsing, settings?.smartTagParsing])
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
        const parsed = parseQuickAdd(title.trim(), taskSchedule, { lists, tags, settings: settings ? { ...settings, ...inputSettings } : undefined })
        const input: CreateTaskInput = {
          ...parsed,
          ...(properties.priority !== null ? { priority: properties.priority } : {}),
          ...(properties.listId ? { listId: properties.listId } : {}),
          ...(properties.tagIds.length ? { tags: [...new Set([...(parsed.tags ?? []), ...properties.tagIds])] } : {})
        }
        let created: unknown
        if (templateId && onCreateFromTemplate) {
          const overrides: Partial<CreateTaskInput> = { ...input }
          if (!title.trim()) delete overrides.title
          created = await onCreateFromTemplate(templateId, overrides)
        } else created = await onCreateTask(input)
        if (properties.attachAfterCreate && created && typeof created === 'object' && 'id' in created && typeof created.id === 'string') await window.doit.assets.importTaskAttachment(created.id)
      }
      else await onCreateNote(title.trim())
      setTitle('')
      setTemplateId('')
      setProperties(EMPTY_PROPERTIES)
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
        const nextInComposerMenu = nextTarget instanceof HTMLElement && Boolean(nextTarget.closest('[data-floating-tree="quick-add-properties"], [data-floating-tree^="schedule-picker-"], [data-floating-tree^="settings-select-"]'))
        if (!(nextTarget instanceof Node) || (!event.currentTarget.contains(nextTarget) && !nextInComposerMenu)) setIsEditing(false)
      }}
    >
      {contentType === 'mixed' && <div className="quick-kind" role="group" aria-label="新增类型"><button type="button" className={kind === 'task' ? 'active' : ''} onClick={() => setKind('task')}>任务</button><button type="button" className={kind === 'note' ? 'active' : ''} onClick={() => setKind('note')}>笔记</button></div>}
      <Plus className="quick-add-icon" size={18} strokeWidth={1.8} aria-hidden="true" />
      {kind === 'task' && isEditing && templates.length > 0 && <SettingsSelect className="quick-template-select" ariaLabel="任务模板" value={templateId} onChange={setTemplateId} options={[{ value: '', label: '模板' }, ...templates.map((template) => ({ value: template.id, label: template.name }))]} />}
      <input ref={inputRef} value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void add() }} placeholder={kind === 'task' ? '添加任务' : '添加一条笔记'} aria-label={kind === 'task' ? '新任务标题' : '新笔记标题'} autoComplete="off" />
      {kind === 'task' && isEditing && <div className="quick-schedule" aria-label="任务日期与时间"><TaskSchedulePicker value={taskSchedule} variant="quick" showQuickChevron={false} weekStartsOn={settings?.weekStartsOn ?? 0} onApply={(patch) => setTaskSchedule((current) => ({ ...current, ...patch }))} /><button type="button" className="quick-properties-trigger" aria-label="更多新任务属性" aria-haspopup="dialog" aria-expanded={Boolean(propertiesAnchor)} onClick={(event) => setPropertiesAnchor(propertiesAnchor ? null : event.currentTarget)}><ChevronDown size={14} /></button></div>}
      <button type="button" className="quick-submit" onClick={() => void add()} disabled={(!title.trim() && !templateId) || submitting} aria-label="保存">{submitting ? <span className="spinner" /> : <Check size={17} />}</button>
      {propertiesAnchor && <QuickAddPropertiesMenu anchor={propertiesAnchor} lists={lists} tags={tags} templates={templates} selectedTemplateId={templateId} properties={properties} inputSettings={inputSettings} onClose={() => setPropertiesAnchor(null)} onPropertiesChange={setProperties} onTemplateChange={setTemplateId} onConvertToNote={() => { setKind('note'); setPropertiesAnchor(null); inputRef.current?.focus() }} onInputSettingsChange={(next) => { setInputSettings(next); void window.doit.settings?.update(next) }} />}
    </div>
  )
}

function QuickAddPropertiesMenu({ anchor, lists, tags, templates, selectedTemplateId, properties, inputSettings, onClose, onPropertiesChange, onTemplateChange, onConvertToNote, onInputSettingsChange }: {
  anchor: HTMLButtonElement
  lists: ListDTO[]
  tags: TagDTO[]
  templates: TaskTemplateDTO[]
  selectedTemplateId: string
  properties: QuickTaskProperties
  inputSettings: { smartDateParsing: boolean; smartTagParsing: boolean }
  onClose: () => void
  onPropertiesChange: (next: QuickTaskProperties) => void
  onTemplateChange: (id: string) => void
  onConvertToNote: () => void
  onInputSettingsChange: (next: { smartDateParsing: boolean; smartTagParsing: boolean }) => void
}) {
  const [section, setSection] = useState<'root' | 'list' | 'tags' | 'templates' | 'settings'>('root')
  const taskLists = lists.filter((list) => list.contentType !== 'note')
  const selectedList = taskLists.find((list) => list.id === properties.listId)
  const update = (patch: Partial<QuickTaskProperties>) => onPropertiesChange({ ...properties, ...patch })
  const back = <button type="button" className="quick-properties-back" aria-label="返回任务属性" onClick={() => setSection('root')}><ChevronLeft size={15} />返回</button>

  return <FloatingMenu anchor={anchor} treeId="quick-add-properties" className="quick-properties-menu" label="新任务属性" role="dialog" autoFocus={false} onClose={onClose}>
    {section === 'root' && <>
      <section className="quick-properties-priorities" aria-label="优先级"><span>优先级</span><div>{PRIORITY_ORDER.map((priority) => <button key={priority} type="button" aria-pressed={properties.priority === priority} className={`priority-${priority}${properties.priority === priority ? ' active' : ''}`} aria-label={PRIORITY_META[priority].label} title={PRIORITY_META[priority].label} onClick={() => update({ priority })}><Flag size={19} fill={priority === 'none' ? 'none' : 'currentColor'} /></button>)}</div></section>
      <section className="quick-properties-actions">
        <button type="button" aria-label="选择清单" onClick={() => setSection('list')}><FolderInput size={18} /><span>清单</span><small>{selectedList?.name ?? '收集箱'}</small><ChevronRight size={16} /></button>
        <button type="button" aria-label="选择标签" onClick={() => setSection('tags')}><Tags size={18} /><span>标签</span><small>{properties.tagIds.length ? `${properties.tagIds.length} 个` : ''}</small><ChevronRight size={16} /></button>
        <button type="button" aria-pressed={properties.attachAfterCreate} onClick={() => update({ attachAfterCreate: !properties.attachAfterCreate })}><Paperclip size={18} /><span>附件</span>{properties.attachAfterCreate && <Check size={16} />}</button>
        <button type="button" onClick={() => setSection('templates')}><TextCursorInput size={18} /><span>从模板添加</span><small>{templates.find((template) => template.id === selectedTemplateId)?.name ?? ''}</small><ChevronRight size={16} /></button>
        <button type="button" onClick={onConvertToNote}><FileText size={18} /><span>转换为笔记</span></button>
      </section>
      <section className="quick-properties-footer"><button type="button" onClick={() => setSection('settings')}><TextCursorInput size={18} /><span>输入框设置</span><ChevronRight size={16} /></button></section>
    </>}
    {section === 'list' && <section className="quick-properties-choice"><header>{back}<strong>选择清单</strong></header><button type="button" className={!properties.listId ? 'selected' : ''} onClick={() => { update({ listId: null }); setSection('root') }}><span>收集箱</span>{!properties.listId && <Check size={16} />}</button>{taskLists.map((list) => <button key={list.id} type="button" className={properties.listId === list.id ? 'selected' : ''} onClick={() => { update({ listId: list.id }); setSection('root') }}><i style={{ background: list.color }} /><span>{list.name}</span>{properties.listId === list.id && <Check size={16} />}</button>)}</section>}
    {section === 'tags' && <section className="quick-properties-choice"><header>{back}<strong>选择标签</strong></header>{tags.length ? tags.map((tag) => { const selected = properties.tagIds.includes(tag.id); return <button key={tag.id} type="button" className={selected ? 'selected' : ''} aria-pressed={selected} onClick={() => update({ tagIds: selected ? properties.tagIds.filter((id) => id !== tag.id) : [...properties.tagIds, tag.id] })}><i style={{ background: tag.color }} /><span>{tag.name}</span>{selected && <Check size={16} />}</button> }) : <p>暂无标签</p>}</section>}
    {section === 'templates' && <section className="quick-properties-choice"><header>{back}<strong>从模板添加</strong></header><button type="button" className={!selectedTemplateId ? 'selected' : ''} onClick={() => { onTemplateChange(''); setSection('root') }}><span>不使用模板</span>{!selectedTemplateId && <Check size={16} />}</button>{templates.length ? templates.map((template) => <button key={template.id} type="button" className={selectedTemplateId === template.id ? 'selected' : ''} onClick={() => { onTemplateChange(template.id); setSection('root') }}><span>{template.name}</span>{selectedTemplateId === template.id && <Check size={16} />}</button>) : <p>暂无任务模板</p>}</section>}
    {section === 'settings' && <section className="quick-properties-choice quick-input-settings"><header>{back}<strong>输入框设置</strong></header><label><span>识别文本中的日期</span><input type="checkbox" checked={inputSettings.smartDateParsing} onChange={(event) => onInputSettingsChange({ ...inputSettings, smartDateParsing: event.target.checked })} /></label><label><span>识别文本中的标签</span><input type="checkbox" checked={inputSettings.smartTagParsing} onChange={(event) => onInputSettingsChange({ ...inputSettings, smartTagParsing: event.target.checked })} /></label></section>}
  </FloatingMenu>
}

function defaultSchedule(date: string | null | undefined): TaskScheduleValue {
  const timezone = runtimeTimeZone()
  if (date) {
    const patch = buildAllDayPatch(date, timezone)
    return { startAt: patch.startAt ?? null, dueAt: patch.dueAt ?? null, allDay: patch.allDay ?? true, localDate: patch.localDate ?? date, timezone }
  }
  return { startAt: null, dueAt: null, allDay: false, localDate: null, timezone, repeatRule: null, reminders: [] }
}
