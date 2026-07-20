import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, Check, ChevronDown, Circle, Filter, ListTodo, Tag as TagIcon, Trash2, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import type { FilterCondition, FilterDTO, FilterExpression, FilterRelativeDate, ListDTO, Priority, TagDTO, TaskDTO } from '../../shared/types'
import { unwrap } from '../api'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'
import { trapModalKeyDown } from '../dialogFocus'

type Field = FilterCondition['field']
type Draft = { id: string; group: 'A' | 'B'; field: Field; operator: string; value: string }
type SimpleDraft = { listId: string; tagId: string; date: string; priorities: Priority[]; keyword: string; status: string }

interface Props {
  lists: ListDTO[]
  tags: TagDTO[]
  filter?: FilterDTO | null
  onCreate?: (name: string, expression: FilterExpression) => Promise<void>
  onUpdate?: (filter: FilterDTO, patch: Pick<FilterDTO, 'name' | 'expression'>) => Promise<void>
  onClose: () => void
}

const emptySimple = (): SimpleDraft => ({ listId: '', tagId: '', date: '', priorities: [], keyword: '', status: 'all' })
const createDraft = (group: 'A' | 'B' = 'A'): Draft => ({ id: crypto.randomUUID(), group, field: 'keyword', operator: 'contains', value: '' })

export default function FilterCreateDialog({ lists, tags, filter = null, onCreate, onUpdate, onClose }: Props) {
  const editing = Boolean(filter)
  const loaded = useMemo(() => filter ? expressionToEditor(filter.expression) : null, [filter])
  const [name, setName] = useState(filter?.name ?? '')
  const [mode, setMode] = useState<'simple' | 'advanced'>(loaded?.advanced ? 'advanced' : 'simple')
  const [simple, setSimple] = useState<SimpleDraft>(loaded?.simple ?? emptySimple())
  const [drafts, setDrafts] = useState<Draft[]>(loaded?.drafts ?? [createDraft()])
  const [rootOperator, setRootOperator] = useState<'and' | 'or'>(loaded?.rootOperator ?? 'and')
  const [groupOperators, setGroupOperators] = useState<Record<'A' | 'B', 'and' | 'or'>>(loaded?.groupOperators ?? { A: 'and', B: 'and' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const dialogId = useId()

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const frame = requestAnimationFrame(() => nameRef.current?.focus())
    return () => {
      cancelAnimationFrame(frame)
      requestAnimationFrame(() => previous?.isConnected && previous.focus())
    }
  }, [])

  const expression = useMemo(() => mode === 'simple' ? simpleExpression(simple) : advancedExpression(drafts, rootOperator, groupOperators), [drafts, groupOperators, mode, rootOperator, simple])
  const preview = useQuery({
    queryKey: ['filter-dialog-preview', dialogId, expression],
    queryFn: async () => unwrap(await window.doit.filters.preview(expression!, 50)),
    enabled: Boolean(expression),
    retry: false
  })

  const save = async () => {
    if (!name.trim() || !expression || saving) return
    setSaving(true)
    setError(null)
    try {
      if (filter && onUpdate) await onUpdate(filter, { name: name.trim(), expression })
      else if (onCreate) await onCreate(name.trim(), expression)
      else throw new Error('过滤器保存不可用')
      onClose()
    } catch {
      setError(editing ? '保存过滤器失败，请重试' : '添加过滤器失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    void save()
  }

  const updateSimple = (patch: Partial<SimpleDraft>) => {
    setSimple((current) => ({ ...current, ...patch }))
    setError(null)
  }

  if (previewOpen) return <FilterPreviewDialog
    expression={expression}
    tasks={preview.data}
    lists={lists}
    loading={preview.isFetching}
    failed={preview.isError}
    saving={saving}
    canSave={Boolean(name.trim() && expression)}
    error={error}
    onBack={() => setPreviewOpen(false)}
    onSave={() => { void save() }}
  />

  return createPortal(<div className="filter-create-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <form className={`filter-create-dialog${mode === 'advanced' ? ' filter-create-dialog-advanced' : ''}`} role="dialog" aria-modal="true" aria-labelledby="filter-create-title" onSubmit={submit} onKeyDown={(event) => trapModalKeyDown(event, () => { if (!saving) onClose() })}>
      <button className="filter-create-close" type="button" aria-label={editing ? '取消编辑过滤器' : '取消添加过滤器'} disabled={saving} onClick={onClose}><X size={18} /></button>
      <h2 id="filter-create-title">{editing ? '编辑过滤器' : '添加过滤器'}</h2>
      <div className="filter-create-mode" role="tablist" aria-label="过滤器模式">
        <button type="button" role="tab" aria-selected={mode === 'simple'} className={mode === 'simple' ? 'active' : ''} onClick={() => setMode('simple')}>普通</button>
        <button type="button" role="tab" aria-selected={mode === 'advanced'} className={mode === 'advanced' ? 'active' : ''} onClick={() => setMode('advanced')}>高级</button>
      </div>
      <label className="filter-create-name"><Filter size={18} strokeWidth={1.7} aria-hidden="true" /><input ref={nameRef} value={name} disabled={saving} onChange={(event) => { setName(event.target.value); setError(null) }} placeholder="名称" aria-label="过滤器名称" /></label>

      {mode === 'simple' ? <SimpleConditions lists={lists} tags={tags} value={simple} disabled={saving} onChange={updateSimple} /> : <AdvancedConditions lists={lists} tags={tags} drafts={drafts} rootOperator={rootOperator} groupOperators={groupOperators} disabled={saving} onChange={setDrafts} onRootOperator={setRootOperator} onGroupOperators={setGroupOperators} />}
      <footer>
        <button type="button" className="filter-create-preview" onClick={() => setPreviewOpen(true)}>预览</button>
        <span className="filter-create-preview-count" aria-live="polite">{preview.isFetching ? '预览中…' : preview.isError ? '预览失败' : expression ? `${preview.data?.length ?? 0} 项` : '请至少设置一个条件'}</span>
        {error && <span className="filter-create-error" role="alert">{error}</span>}
        <span />
        <button type="submit" className="filter-create-save" disabled={saving || !name.trim() || !expression}>{saving ? '保存中…' : '保存'}</button>
        <button type="button" className="filter-create-cancel" disabled={saving} onClick={onClose}>取消</button>
      </footer>
    </form>
  </div>, document.body)
}

function FilterPreviewDialog({ expression, tasks, lists, loading, failed, saving, canSave, error, onBack, onSave }: { expression: FilterExpression | null; tasks: TaskDTO[] | undefined; lists: ListDTO[]; loading: boolean; failed: boolean; saving: boolean; canSave: boolean; error: string | null; onBack: () => void; onSave: () => void }) {
  const listNames = new Map(lists.map((list) => [list.id, list.name]))
  const groups = groupPreviewTasks(tasks ?? [], listNames)
  return createPortal(<div className="filter-create-layer filter-preview-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onBack() }}>
    <section className="filter-preview-dialog" role="dialog" aria-modal="true" aria-label="过滤器预览" onKeyDown={(event) => trapModalKeyDown(event, () => { if (!saving) onBack() })}>
      <header><h2>预览</h2><button type="button" className="filter-preview-close" aria-label="关闭预览" onClick={onBack}><X size={18} /></button></header>
      <div className="filter-preview-content">
        {!expression ? <p className="filter-preview-empty">请至少设置一个条件</p>
          : loading ? <p className="filter-preview-empty">正在加载预览…</p>
            : failed ? <p className="filter-preview-empty">预览加载失败，请返回编辑后重试</p>
              : groups.length === 0 ? <p className="filter-preview-empty">没有匹配的任务</p>
                : groups.map((group) => <section className="filter-preview-group" key={group.listId}><h3><ListTodo size={17} aria-hidden="true" />{group.listName}<span>{group.tasks.length}</span></h3>{group.tasks.map((task) => <div className="filter-preview-task" key={task.id}><Circle size={17} aria-hidden="true" /><span className="filter-preview-task-title">{task.title}</span><span className="filter-preview-task-meta">{task.localDate ?? task.dueAt?.slice(0, 10) ?? group.listName}</span></div>)}</section>)}
      </div>
      <footer>
        {error && <span className="filter-create-error" role="alert">{error}</span>}
        <button type="button" className="filter-preview-save" disabled={saving || !canSave} onClick={onSave}>{saving ? '保存中…' : '保存'}</button>
        <button type="button" className="filter-preview-back" onClick={onBack} disabled={saving}>返回编辑</button>
      </footer>
    </section>
  </div>, document.body)
}

function groupPreviewTasks(tasks: TaskDTO[], listNames: Map<string, string>) {
  const groups = new Map<string, { listId: string; listName: string; tasks: TaskDTO[] }>()
  for (const task of tasks) {
    const current = groups.get(task.listId) ?? { listId: task.listId, listName: listNames.get(task.listId) ?? '未分类清单', tasks: [] }
    current.tasks.push(task)
    groups.set(task.listId, current)
  }
  return [...groups.values()]
}

function SimpleConditions({ lists, tags, value, disabled, onChange }: { lists: ListDTO[]; tags: TagDTO[]; value: SimpleDraft; disabled: boolean; onChange: (patch: Partial<SimpleDraft>) => void }) {
  const priorityOptions: Array<[Priority, string]> = [['high', '高'], ['medium', '中'], ['low', '低'], ['none', '无']]
  const togglePriority = (priority: Priority) => onChange({ priorities: value.priorities.includes(priority) ? value.priorities.filter((item) => item !== priority) : [...value.priorities, priority] })
  return <div className="filter-create-conditions">
    <ConditionLabel label="清单"><FilterOptionPicker ariaLabel="筛选清单" value={value.listId} disabled={disabled} icon={<ListTodo size={17} />} options={[{ value: '', label: '所有' }, ...lists.filter((list) => list.contentType !== 'note').map((list) => ({ value: list.id, label: list.name }))]} onChange={(listId) => onChange({ listId })} /></ConditionLabel>
    <ConditionLabel label="标签"><FilterOptionPicker ariaLabel="筛选标签" value={value.tagId} disabled={disabled} icon={<TagIcon size={17} />} options={[{ value: '', label: '所有' }, ...tags.map((tag) => ({ value: tag.id, label: tag.name }))]} onChange={(tagId) => onChange({ tagId })} /></ConditionLabel>
    <ConditionLabel label="日期"><FilterOptionPicker ariaLabel="筛选日期" value={value.date} disabled={disabled} icon={<CalendarDays size={17} />} options={dateOptions(true).map((option) => ({ ...option, icon: <CalendarDays size={17} /> }))} onChange={(date) => onChange({ date })} /></ConditionLabel>
    <div className="filter-create-row"><span>优先级</span><div className="filter-create-priorities" role="group" aria-label="筛选优先级"><button type="button" disabled={disabled} className={value.priorities.length === 0 ? 'active' : ''} aria-pressed={value.priorities.length === 0} onClick={() => onChange({ priorities: [] })}>所有</button>{priorityOptions.map(([priority, label]) => <button key={priority} type="button" disabled={disabled} className={value.priorities.includes(priority) ? 'active' : ''} aria-pressed={value.priorities.includes(priority)} onClick={() => togglePriority(priority)}>{label}</button>)}</div></div>
    <ConditionLabel label="内容包含"><input value={value.keyword} disabled={disabled} onChange={(event) => onChange({ keyword: event.target.value })} placeholder="输入任务关键词" aria-label="筛选关键词" /></ConditionLabel>
    <ConditionLabel label="任务状态"><FilterOptionPicker ariaLabel="筛选任务状态" value={value.status} disabled={disabled} icon={<Circle size={16} />} options={[{ value: 'all', label: '所有' }, { value: 'active', label: '未完成' }, { value: 'completed', label: '已完成' }, { value: 'abandoned', label: '不会做' }]} onChange={(status) => onChange({ status })} /></ConditionLabel>
  </div>
}

function AdvancedConditions({ lists, tags, drafts, rootOperator, groupOperators, disabled, onChange, onRootOperator, onGroupOperators }: { lists: ListDTO[]; tags: TagDTO[]; drafts: Draft[]; rootOperator: 'and' | 'or'; groupOperators: Record<'A' | 'B', 'and' | 'or'>; disabled: boolean; onChange: (drafts: Draft[]) => void; onRootOperator: (operator: 'and' | 'or') => void; onGroupOperators: (operators: Record<'A' | 'B', 'and' | 'or'>) => void }) {
  const update = (id: string, patch: Partial<Draft>) => onChange(drafts.map((draft) => draft.id === id ? { ...draft, ...patch } : draft))
  const usedGroups = (['A', 'B'] as const).filter((group) => drafts.some((draft) => draft.group === group))
  const onlyGroup = usedGroups.length === 1 ? usedGroups[0] : null
  const logic = onlyGroup ? groupOperators[onlyGroup] : rootOperator
  const updateLogic = (operator: 'and' | 'or') => onlyGroup ? onGroupOperators({ ...groupOperators, [onlyGroup]: operator }) : onRootOperator(operator)
  const nestedGroups = usedGroups.length > 1 ? usedGroups.filter((group) => drafts.filter((draft) => draft.group === group).length > 1) : []
  return <div className="filter-create-advanced">
    <div className="filter-create-advanced-toolbar"><span>筛选条件</span><SettingsSelect className="filter-create-advanced-logic" ariaLabel="高级组间关系" value={logic} disabled={disabled} onChange={(operator) => updateLogic(operator as 'and' | 'or')} options={[{ value: 'and', label: '且' }, { value: 'or', label: '或' }]} /><button type="button" disabled={disabled} onClick={() => onChange([...drafts, createDraft(drafts.at(-1)?.group ?? 'A')])}>更多条件</button></div>
    <div className="filter-create-advanced-list">{drafts.map((draft) => <div className="filter-create-advanced-row" key={draft.id}><SettingsSelect ariaLabel="高级条件分组" value={draft.group} disabled={disabled} onChange={(group) => update(draft.id, { group: group as 'A' | 'B' })} options={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} /><SettingsSelect ariaLabel="高级条件字段" value={draft.field} disabled={disabled} onChange={(field) => update(draft.id, { field: field as Field, operator: defaultOperator(field as Field), value: '' })} options={fieldOptions()} /><AdvancedOperator draft={draft} disabled={disabled} onChange={(operator) => update(draft.id, { operator })} /><AdvancedValue draft={draft} tags={tags} lists={lists} disabled={disabled} onChange={(value) => update(draft.id, { value })} /><button type="button" disabled={disabled || drafts.length === 1} aria-label="移除高级条件" onClick={() => onChange(drafts.filter((item) => item.id !== draft.id))}><Trash2 size={14} /></button></div>)}</div>
    {nestedGroups.length > 0 && <div className="filter-create-advanced-actions">{nestedGroups.map((group) => <label key={group}>组 {group}<SettingsSelect ariaLabel={`高级组 ${group} 内关系`} value={groupOperators[group]} disabled={disabled} onChange={(operator) => onGroupOperators({ ...groupOperators, [group]: operator as 'and' | 'or' })} options={[{ value: 'and', label: '且' }, { value: 'or', label: '或' }]} /></label>)}</div>}
  </div>
}

type FilterOption = { value: string; label: string; icon?: React.ReactNode; disabled?: boolean }

function FilterOptionPicker({ ariaLabel, value, options, icon, disabled, onChange }: { ariaLabel: string; value: string; options: FilterOption[]; icon: React.ReactNode; disabled: boolean; onChange: (value: string) => void }) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const pickerId = useId()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(value)
  const selected = options.find((option) => option.value === value) ?? options[0]
  const close = () => setOpen(false)
  const confirm = () => {
    if (options.some((option) => option.value === pending && !option.disabled)) onChange(pending)
    close()
    requestAnimationFrame(() => triggerRef.current?.focus())
  }
  return <div className="filter-option-picker">
    <button ref={triggerRef} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} aria-controls={`filter-option-${pickerId}`} disabled={disabled} onClick={() => { if (!open) setPending(value); setOpen(!open) }}>
      <span>{selected?.label ?? '所有'}</span><ChevronDown size={17} aria-hidden="true" />
    </button>
    {open && <FloatingMenu anchor={triggerRef.current} treeId={`filter-option-${pickerId}`} id={`filter-option-${pickerId}`} placement="bottom-start" className="filter-option-menu" label={`${ariaLabel}选项`} role="dialog" autoFocus={false} onClose={close}>
      <div className="filter-option-list" role="radiogroup" aria-label={ariaLabel}>
        {options.map((option) => <button key={option.value} type="button" role="radio" aria-checked={pending === option.value} disabled={option.disabled} className={pending === option.value ? 'selected' : ''} onClick={() => setPending(option.value)}>
          <span className="filter-option-icon">{option.icon ?? icon}</span><span>{option.label}</span>{pending === option.value && <Check size={17} className="filter-option-check" aria-hidden="true" />}
        </button>)}
      </div>
      <div className="filter-option-actions"><button type="button" className="filter-option-confirm" onClick={confirm}>确定</button><button type="button" className="filter-option-cancel" onClick={() => { close(); requestAnimationFrame(() => triggerRef.current?.focus()) }}>取消</button></div>
    </FloatingMenu>}
  </div>
}

function ConditionLabel({ label, children }: { label: string; children: React.ReactNode }) { return <div className="filter-create-row"><span>{label}</span>{children}</div> }
function fieldOptions() { return [{ value: 'keyword', label: '关键词' }, { value: 'list', label: '清单' }, { value: 'tag', label: '标签' }, { value: 'date', label: '日期' }, { value: 'priority', label: '优先级' }, { value: 'status', label: '状态' }] }
function dateOptions(includeAll = false) { return [...(includeAll ? [{ value: '', label: '所有' }] : []), { value: 'overdue', label: '已逾期' }, { value: 'today', label: '今天' }, { value: 'tomorrow', label: '明天' }, { value: 'next7', label: '未来 7 天' }, { value: 'this-week', label: '本周' }, { value: 'next-week', label: '下周' }, { value: 'this-month', label: '本月' }, { value: 'future', label: '将来' }, { value: 'no-date', label: '无日期' }] }

function AdvancedOperator({ draft, disabled, onChange }: { draft: Draft; disabled: boolean; onChange: (value: string) => void }) {
  const options = draft.field === 'keyword' ? [{ value: 'contains', label: '包含' }, { value: 'not-contains', label: '不包含' }] : draft.field === 'tag' ? [{ value: 'any', label: '任一' }, { value: 'all', label: '全部' }, { value: 'none', label: '不包含' }] : draft.field === 'list' || draft.field === 'priority' ? [{ value: 'any-of', label: '任一' }, { value: 'none-of', label: '不包含' }] : [{ value: 'is', label: '是' }]
  return <SettingsSelect ariaLabel="高级条件运算符" value={draft.operator} disabled={disabled} onChange={onChange} options={options} />
}

function AdvancedValue({ draft, tags, lists, disabled, onChange }: { draft: Draft; tags: TagDTO[]; lists: ListDTO[]; disabled: boolean; onChange: (value: string) => void }) {
  if (draft.field === 'keyword') return <input value={draft.value} disabled={disabled} placeholder="关键词" aria-label="高级条件关键词" onChange={(event) => onChange(event.target.value)} />
  const options = draft.field === 'list' ? lists.filter((list) => list.contentType !== 'note').map((list) => ({ value: list.id, label: list.name })) : draft.field === 'tag' ? tags.map((tag) => ({ value: tag.id, label: tag.name })) : draft.field === 'date' ? dateOptions(false) : draft.field === 'priority' ? [{ value: 'none', label: '无' }, { value: 'low', label: '低' }, { value: 'medium', label: '中' }, { value: 'high', label: '高' }] : [{ value: 'active', label: '未完成' }, { value: 'completed', label: '已完成' }, { value: 'abandoned', label: '不会做' }, { value: 'all', label: '所有' }]
  return <SettingsSelect ariaLabel="高级条件取值" value={draft.value} disabled={disabled} onChange={onChange} options={[{ value: '', label: '请选择' }, ...options]} />
}

function simpleExpression(value: SimpleDraft): FilterExpression | null {
  const conditions: FilterCondition[] = []
  if (value.listId) conditions.push({ kind: 'condition', field: 'list', operator: 'any-of', value: [value.listId] })
  if (value.tagId) conditions.push({ kind: 'condition', field: 'tag', operator: 'any', value: [value.tagId] })
  if (value.date) conditions.push({ kind: 'condition', field: 'date', operator: 'is', value: value.date as FilterRelativeDate })
  if (value.priorities.length) conditions.push({ kind: 'condition', field: 'priority', operator: 'any-of', value: value.priorities })
  if (value.keyword.trim()) conditions.push({ kind: 'condition', field: 'keyword', operator: 'contains', value: value.keyword.trim() })
  if (value.status !== 'all') conditions.push({ kind: 'condition', field: 'status', operator: 'is', value: value.status as 'active' | 'completed' | 'abandoned' })
  return conditions.length === 0 ? null : conditions.length === 1 ? conditions[0] : { kind: 'group', operator: 'and', children: conditions }
}

function advancedExpression(drafts: Draft[], rootOperator: 'and' | 'or', groupOperators: Record<'A' | 'B', 'and' | 'or'>): FilterExpression | null {
  const values = drafts.map((draft) => ({ draft, condition: draftToCondition(draft) })).filter((entry): entry is { draft: Draft; condition: FilterCondition } => Boolean(entry.condition))
  if (!values.length || values.length !== drafts.length) return null
  const children = (['A', 'B'] as const).map((group) => values.filter((entry) => entry.draft.group === group).map((entry) => entry.condition)).filter((conditions) => conditions.length).map((conditions, index) => conditions.length === 1 ? conditions[0] : { kind: 'group' as const, operator: groupOperators[index === 0 ? 'A' : 'B'], children: conditions })
  return children.length === 1 ? children[0] : { kind: 'group', operator: rootOperator, children }
}

function draftToCondition(draft: Draft): FilterCondition | null {
  if (!draft.value.trim()) return null
  if (draft.field === 'keyword') return { kind: 'condition', field: 'keyword', operator: draft.operator as 'contains' | 'not-contains', value: draft.value.trim() }
  if (draft.field === 'list') return { kind: 'condition', field: 'list', operator: draft.operator as 'any-of' | 'none-of', value: [draft.value] }
  if (draft.field === 'tag') return { kind: 'condition', field: 'tag', operator: draft.operator as 'any' | 'all' | 'none', value: [draft.value] }
  if (draft.field === 'date') return { kind: 'condition', field: 'date', operator: 'is', value: draft.value as FilterRelativeDate }
  if (draft.field === 'priority') return { kind: 'condition', field: 'priority', operator: draft.operator as 'any-of' | 'none-of', value: [draft.value as Priority] }
  return { kind: 'condition', field: 'status', operator: 'is', value: draft.value as 'active' | 'completed' | 'abandoned' | 'all' }
}

function defaultOperator(field: Field): string { return field === 'keyword' ? 'contains' : field === 'tag' ? 'any' : field === 'list' || field === 'priority' ? 'any-of' : 'is' }

function expressionToEditor(expression: FilterExpression): { advanced: boolean; simple: SimpleDraft; drafts: Draft[]; rootOperator: 'and' | 'or'; groupOperators: Record<'A' | 'B', 'and' | 'or'> } {
  const simple = toSimple(expression)
  if (simple) return { advanced: false, simple, drafts: [createDraft()], rootOperator: 'and', groupOperators: { A: 'and', B: 'and' } }
  const groupOperators: Record<'A' | 'B', 'and' | 'or'> = { A: 'and', B: 'and' }
  const drafts: Draft[] = []
  const append = (node: FilterExpression, group: 'A' | 'B') => {
    if (node.kind === 'condition') { drafts.push({ id: crypto.randomUUID(), group, field: node.field, operator: node.operator, value: Array.isArray(node.value) ? String(node.value[0] ?? '') : String(node.value) }); return }
    groupOperators[group] = node.operator
    node.children.forEach((child) => append(child as FilterExpression, group))
  }
  if (expression.kind === 'group') expression.children.forEach((child, index) => append(child as FilterExpression, index === 0 ? 'A' : 'B'))
  else append(expression, 'A')
  return { advanced: true, simple: emptySimple(), drafts: drafts.length ? drafts : [createDraft()], rootOperator: expression.kind === 'group' ? expression.operator : 'and', groupOperators }
}

function toSimple(expression: FilterExpression): SimpleDraft | null {
  const conditions = expression.kind === 'condition' ? [expression] : expression.operator === 'and' && expression.children.every((child) => child.kind === 'condition') ? expression.children as FilterCondition[] : null
  if (!conditions) return null
  const value = emptySimple()
  for (const condition of conditions) {
    if (condition.field === 'list' && condition.operator === 'any-of' && condition.value.length === 1 && !value.listId) value.listId = condition.value[0]
    else if (condition.field === 'tag' && condition.operator === 'any' && condition.value.length === 1 && !value.tagId) value.tagId = condition.value[0]
    else if (condition.field === 'date' && !value.date) value.date = condition.value
    else if (condition.field === 'priority' && condition.operator === 'any-of' && value.priorities.length === 0) value.priorities = condition.value
    else if (condition.field === 'keyword' && condition.operator === 'contains' && !value.keyword) value.keyword = condition.value
    else if (condition.field === 'status' && condition.operator === 'is' && value.status === 'all') value.status = condition.value
    else return null
  }
  return value
}
