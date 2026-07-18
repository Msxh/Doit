import { useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, FileText, Filter, Hash, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import type { FilterCondition, FilterExpression, FilterRelativeDate, Priority, TagDTO } from '../../shared/types'
import { unwrap } from '../api'
import { useConfirmDialog } from './ConfirmDialog'
import SettingsSelect from './SettingsSelect'

type Field = FilterCondition['field']
type Draft = { id: string; group: 'A' | 'B'; field: Field; operator: string; value: string }
type Props = { onError?: (message: string | null) => void }

export default function OrganizationSettings({ onError }: Props) {
  const client = useQueryClient()
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const tags = useQuery({ queryKey: ['tags'], queryFn: async () => unwrap(await window.doit.tags.all()) })
  const lists = useQuery({ queryKey: ['lists'], queryFn: async () => unwrap(await window.doit.lists.all()) })
  const filters = useQuery({ queryKey: ['filters'], queryFn: async () => unwrap(await window.doit.filters.list()) })
  const templates = useQuery({ queryKey: ['templates'], queryFn: async () => unwrap(await window.doit.templates.list()) })
  const samples = useQuery({ queryKey: ['samples'], queryFn: async () => unwrap(await window.doit.samples.status()) })
  const [tagName, setTagName] = useState('')
  const [tagParent, setTagParent] = useState<string>('')
  const [draggedTagId, setDraggedTagId] = useState<string | null>(null)
  const [editingTagId, setEditingTagId] = useState<string | null>(null)
  const [tagRename, setTagRename] = useState('')
  const [tagRenameError, setTagRenameError] = useState<string | null>(null)
  const tagRenameSubmitting = useRef(false)
  const tagRenameCancelled = useRef(false)
  const [filterName, setFilterName] = useState('')
  const [editingFilterId, setEditingFilterId] = useState<string | null>(null)
  const [advanced, setAdvanced] = useState(false)
  const [rootOperator, setRootOperator] = useState<'and' | 'or'>('and')
  const [groupOperators, setGroupOperators] = useState<Record<'A' | 'B', 'and' | 'or'>>({ A: 'and', B: 'and' })
  const [drafts, setDrafts] = useState<Draft[]>([{ id: crypto.randomUUID(), group: 'A', field: 'keyword', operator: 'contains', value: '' }])
  const expression = useMemo(() => buildExpression(drafts, advanced, rootOperator, groupOperators), [advanced, drafts, groupOperators, rootOperator])
  const preview = useQuery({
    queryKey: ['filter-preview', expression],
    queryFn: async () => unwrap(await window.doit.filters.preview(expression!, 50)),
    enabled: Boolean(expression),
    retry: false
  })
  const run = async (label: string, operation: () => Promise<void>) => {
    try {
      await operation()
      onError?.(null)
    } catch (reason) {
      onError?.(`${label}失败：${reason instanceof Error ? reason.message : '请重试'}`)
    }
  }

  const refresh = async () => Promise.all([
    client.invalidateQueries({ queryKey: ['tags'] }),
    client.invalidateQueries({ queryKey: ['filters'] }),
    client.invalidateQueries({ queryKey: ['templates'] }),
    client.invalidateQueries({ queryKey: ['samples'] }),
    client.invalidateQueries({ queryKey: ['tasks'] })
  ])
  const createTag = async () => {
    if (!tagName.trim()) return
    unwrap(await window.doit.tags.create(tagName.trim(), undefined, tagParent || null))
    setTagName('')
    await refresh()
  }
  const updateTag = async (tag: TagDTO, patch: Parameters<typeof window.doit.tags.update>[1]) => { unwrap(await window.doit.tags.update(tag.id, patch)); await refresh() }
  const startTagRename = (tag: TagDTO) => {
    tagRenameCancelled.current = false
    setEditingTagId(tag.id)
    setTagRename(tag.name)
    setTagRenameError(null)
  }
  const cancelTagRename = () => {
    tagRenameCancelled.current = true
    setEditingTagId(null)
    setTagRename('')
    setTagRenameError(null)
  }
  const submitTagRename = async (tag: TagDTO) => {
    if (tagRenameCancelled.current || tagRenameSubmitting.current) return
    const name = tagRename.trim()
    if (!name) {
      setTagRenameError('标签名称不能为空')
      return
    }
    if (name === tag.name) {
      setEditingTagId(null)
      setTagRenameError(null)
      return
    }
    tagRenameSubmitting.current = true
    try {
      await updateTag(tag, { name })
      setEditingTagId(null)
      setTagRename('')
      setTagRenameError(null)
      onError?.(null)
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '请重试'
      setTagRenameError(`重命名标签失败：${message}`)
      onError?.(`重命名标签失败：${message}`)
    } finally {
      tagRenameSubmitting.current = false
    }
  }
  const moveTag = async (tag: TagDTO, delta: -1 | 1) => {
    const siblings = (tags.data ?? []).filter((item) => item.parentTagId === tag.parentTagId)
    const index = siblings.findIndex((item) => item.id === tag.id)
    const nextIndex = index + delta
    if (nextIndex < 0 || nextIndex >= siblings.length) return
    const ids = siblings.map((item) => item.id)
    ;[ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]]
    unwrap(await window.doit.tags.reorder(tag.parentTagId, ids))
    await refresh()
  }
  const dropTagBefore = async (target: TagDTO) => {
    const source = (tags.data ?? []).find((tag) => tag.id === draggedTagId)
    setDraggedTagId(null)
    if (!source || source.id === target.id || source.parentTagId !== target.parentTagId) return
    const ids = (tags.data ?? []).filter((tag) => tag.parentTagId === target.parentTagId && tag.id !== source.id).map((tag) => tag.id)
    ids.splice(ids.indexOf(target.id), 0, source.id)
    unwrap(await window.doit.tags.reorder(target.parentTagId, ids))
    await refresh()
  }
  const createFilter = async () => {
    if (!filterName.trim() || !expression) return
    if (editingFilterId) unwrap(await window.doit.filters.update(editingFilterId, { name: filterName.trim(), expression }))
    else unwrap(await window.doit.filters.create(filterName.trim(), expression))
    setFilterName('')
    setEditingFilterId(null)
    await refresh()
  }

  return <div className="organization-settings">
    <section className="settings-card organization-card"><header><span className="setting-icon"><Hash size={18} /></span><div><strong>两级标签</strong><p>支持颜色、置顶、父子关系和顺序。</p></div></header>
      <div className="inline-setting-form"><input value={tagName} onChange={(event) => setTagName(event.target.value)} placeholder="新标签名称" aria-label="新标签名称" /><SettingsSelect ariaLabel="父标签" value={tagParent} onChange={setTagParent} options={toSelectOptions([['', '根标签'], ...(tags.data ?? []).filter((tag) => !tag.parentTagId).map((tag) => [tag.id, `${tag.name} 的子标签`] as [string, string])])} /><button onClick={() => void run('新建标签', createTag)} disabled={!tagName.trim()} aria-label="新建标签"><Plus size={16} /></button></div>
      <div className="tag-admin-list">{(tags.data ?? []).map((tag) => <div key={tag.id} className={tag.parentTagId ? 'child' : ''} draggable={editingTagId !== tag.id} onDragStart={() => setDraggedTagId(tag.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => void run('排序标签', () => dropTagBefore(tag))}><input type="color" value={tag.color} onChange={(event) => void run('更新标签颜色', () => updateTag(tag, { color: event.target.value }))} aria-label={`${tag.name}颜色`} />{editingTagId === tag.id ? <input className="tag-admin-name-input" autoFocus value={tagRename} onChange={(event) => { setTagRename(event.target.value); setTagRenameError(null) }} onBlur={() => void submitTagRename(tag)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void submitTagRename(tag) } else if (event.key === 'Escape') { event.preventDefault(); cancelTagRename() } }} aria-label={`标签名称：${tag.name}`} aria-invalid={Boolean(tagRenameError)} /> : <button className="tag-admin-name" onClick={() => startTagRename(tag)}>{tag.name}</button>}<SettingsSelect className="tag-parent-select" ariaLabel={`父标签：${tag.name}`} value={tag.parentTagId ?? ''} onChange={(parentTagId) => void run('更新标签层级', () => updateTag(tag, { parentTagId: parentTagId || null }))} options={toSelectOptions([['', '根层级'], ...(tags.data ?? []).filter((candidate) => !candidate.parentTagId && candidate.id !== tag.id).map((candidate) => [candidate.id, candidate.name] as [string, string])])} /><button onClick={() => void run('更新标签置顶', () => updateTag(tag, { pinned: !tag.pinned }))} aria-label={tag.pinned ? '取消置顶' : '置顶'}>{tag.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button><button onClick={() => void run('排序标签', () => moveTag(tag, -1))} aria-label="上移"><ArrowUp size={14} /></button><button onClick={() => void run('排序标签', () => moveTag(tag, 1))} aria-label="下移"><ArrowDown size={14} /></button><button onClick={() => void (async () => { if (await confirmAction({ title: '删除标签', message: `删除“${tag.name}”后，任务和笔记中的这个标签也会移除。`, confirmLabel: '删除', tone: 'danger' })) await run('删除标签', async () => { unwrap(await window.doit.tags.remove(tag.id)); await refresh() }) })()} aria-label="删除标签"><Trash2 size={14} /></button></div>)}</div>
      {tagRenameError && <p className="organization-inline-error" role="alert">{tagRenameError}</p>}
    </section>

    <section className="settings-card organization-card filter-builder"><header><span className="setting-icon"><Filter size={18} /></span><div><strong>保存过滤器</strong><p>不同字段默认“且”，同字段多选默认“或”；高级模式可使用两层分组。</p></div></header>
      <label className="compact-check"><input type="checkbox" checked={advanced} onChange={(event) => setAdvanced(event.target.checked)} />高级表达式</label>
      {advanced && <label>组间关系 <SettingsSelect ariaLabel="组间关系" value={rootOperator} onChange={(value) => setRootOperator(value as 'and' | 'or')} options={toSelectOptions([['and', '且'], ['or', '或']])} /></label>}
      <div className="filter-condition-list">{drafts.map((draft) => <ConditionRow key={draft.id} draft={draft} advanced={advanced} tags={tags.data ?? []} lists={lists.data?.lists ?? []} onChange={(next) => setDrafts((current) => current.map((item) => item.id === draft.id ? next : item))} onRemove={() => setDrafts((current) => current.filter((item) => item.id !== draft.id))} />)}</div>
      <div className="filter-builder-actions"><button onClick={() => setDrafts((current) => [...current, { id: crypto.randomUUID(), group: advanced ? 'B' : 'A', field: 'keyword', operator: 'contains', value: '' }])}><Plus size={14} />条件</button>{advanced && <>{(['A', 'B'] as const).map((group) => <label key={group}>组 {group}<SettingsSelect ariaLabel={`组 ${group} 内关系`} value={groupOperators[group]} onChange={(value) => setGroupOperators((current) => ({ ...current, [group]: value as 'and' | 'or' }))} options={toSelectOptions([['and', '且'], ['or', '或']])} /></label>)}</>}</div>
      <div className="filter-save-row"><input value={filterName} onChange={(event) => setFilterName(event.target.value)} placeholder="过滤器名称" /><span>{preview.isFetching ? '预览中…' : preview.isError ? '预览失败' : expression ? `命中 ${preview.data?.length ?? 0} 项` : '请补全条件'}</span><button className="primary-button" disabled={!filterName.trim() || !expression} onClick={() => void run(editingFilterId ? '更新过滤器' : '保存过滤器', createFilter)}>{editingFilterId ? '更新' : '保存'}</button>{editingFilterId && <button onClick={() => { setEditingFilterId(null); setFilterName('') }}>取消</button>}</div>
      <div className="saved-filter-list">{(filters.data ?? []).map((filter) => <span key={filter.id}><strong>{filter.name}</strong><span><button onClick={() => { const loaded = expressionToDrafts(filter.expression); setEditingFilterId(filter.id); setFilterName(filter.name); setDrafts(loaded.drafts); setAdvanced(loaded.advanced); setRootOperator(loaded.rootOperator); setGroupOperators(loaded.groupOperators) }}>编辑</button><button onClick={() => void (async () => { if (await confirmAction({ title: '删除过滤器', message: `删除“${filter.name}”不会删除其中匹配的任务。`, confirmLabel: '删除', tone: 'danger' })) await run('删除过滤器', async () => { unwrap(await window.doit.filters.remove(filter.id)); await refresh() }) })()} aria-label={`删除过滤器：${filter.name}`}><Trash2 size={13} /></button></span></span>)}</div>
    </section>

    <section className="settings-card organization-card"><header><span className="setting-icon"><FileText size={18} /></span><div><strong>任务模板</strong><p>在任务详情中保存，在快速添加时套用；可在这里清理不再使用的模板。</p></div></header>
      <div className="saved-filter-list template-admin-list">{templates.isLoading ? <span>正在读取模板…</span> : templates.isError ? <span role="alert">模板读取失败</span> : templates.data?.length ? templates.data.map((template) => <span key={template.id}><strong>{template.name}</strong><span><small>{template.snapshot.title}</small><button onClick={() => void (async () => { if (await confirmAction({ title: '删除任务模板', message: `删除“${template.name}”不会影响已创建的任务。`, confirmLabel: '删除', tone: 'danger' })) await run('删除任务模板', async () => { unwrap(await window.doit.templates.remove(template.id)); await refresh() }) })()} aria-label={`删除模板：${template.name}`}><Trash2 size={13} /></button></span></span>) : <span>暂无任务模板</span>}</div>
    </section>

    <section className="settings-card organization-card"><header><div><strong>示例工作区</strong><p>项目推进、时间视野、GTD 和个人资料库布局。</p></div></header>{samples.data?.installed ? <button className="danger-button" onClick={() => void (async () => { if (await confirmAction({ title: '移除示例工作区', message: '示例清单和任务会移至回收站，你自己创建的内容不会受影响。', confirmLabel: '移除示例', tone: 'danger' })) await run('移除示例工作区', async () => { unwrap(await window.doit.samples.removeWorkspace()); await refresh() }) })()}>移除示例</button> : <button className="secondary-button" onClick={() => void run('添加示例工作区', async () => { unwrap(await window.doit.samples.addWorkspace()); await refresh() })}>添加示例</button>}</section>
    {confirmDialog}
  </div>
}

function ConditionRow({ draft, advanced, tags, lists, onChange, onRemove }: { draft: Draft; advanced: boolean; tags: TagDTO[]; lists: Array<{ id: string; name: string }>; onChange: (draft: Draft) => void; onRemove: () => void }) {
  const changeField = (field: Field) => onChange({ ...draft, field, operator: defaultOperator(field), value: '' })
  return <div className={`filter-condition-row${advanced ? ' advanced' : ''}`}>{advanced && <SettingsSelect ariaLabel="过滤条件分组" value={draft.group} onChange={(value) => onChange({ ...draft, group: value as 'A' | 'B' })} options={toSelectOptions([['A', 'A'], ['B', 'B']])} />}<SettingsSelect ariaLabel="过滤条件字段" value={draft.field} onChange={(value) => changeField(value as Field)} options={toSelectOptions([['keyword', '关键词'], ['list', '清单'], ['tag', '标签'], ['date', '相对日期'], ['priority', '优先级'], ['status', '状态']])} /><OperatorInput draft={draft} onChange={onChange} /><ValueInput draft={draft} tags={tags} lists={lists} onChange={onChange} /><button onClick={onRemove} aria-label="移除条件"><Trash2 size={13} /></button></div>
}

function OperatorInput({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  const options: Array<[string, string]> = draft.field === 'keyword' ? [['contains', '包含'], ['not-contains', '不包含']] : draft.field === 'tag' ? [['any', '任一'], ['all', '全部'], ['none', '不包含']] : ['list', 'priority'].includes(draft.field) ? [['any-of', '任一'], ['none-of', '不包含']] : [['is', '是']]
  return <SettingsSelect ariaLabel="过滤条件运算符" value={draft.operator} onChange={(operator) => onChange({ ...draft, operator })} options={toSelectOptions(options)} />
}

function ValueInput({ draft, tags, lists, onChange }: { draft: Draft; tags: TagDTO[]; lists: Array<{ id: string; name: string }>; onChange: (draft: Draft) => void }) {
  if (draft.field === 'keyword') return <input value={draft.value} onChange={(event) => onChange({ ...draft, value: event.target.value })} placeholder="关键词" />
  const options: Array<[string, string]> = draft.field === 'list' ? lists.map((list) => [list.id, list.name]) : draft.field === 'tag' ? tags.map((tag) => [tag.id, tag.name]) : draft.field === 'date' ? [['overdue', '已逾期'], ['today', '今天'], ['tomorrow', '明天'], ['next7', '未来 7 天'], ['this-week', '本周'], ['next-week', '下周'], ['this-month', '本月'], ['future', '将来'], ['no-date', '无日期']] : draft.field === 'priority' ? [['none', '无'], ['low', '低'], ['medium', '中'], ['high', '高']] : [['active', '未完成'], ['completed', '已完成'], ['abandoned', '不会做'], ['all', '全部']]
  return <SettingsSelect ariaLabel="过滤条件取值" value={draft.value} onChange={(value) => onChange({ ...draft, value })} options={toSelectOptions([['', '请选择'], ...options])} />
}

function toSelectOptions(options: Array<[string, string]>) {
  return options.map(([value, label]) => ({ value, label }))
}

function buildExpression(drafts: Draft[], advanced: boolean, rootOperator: 'and' | 'or', groupOperators: Record<'A' | 'B', 'and' | 'or'>): FilterExpression | null {
  const conditions = drafts.map(toCondition).filter((value): value is FilterCondition => Boolean(value))
  if (!conditions.length || conditions.length !== drafts.length) return null
  if (advanced) {
    const groups = (['A', 'B'] as const).map((name) => ({ name, conditions: drafts.map((draft, index) => ({ draft, condition: conditions[index] })).filter((item) => item.draft.group === name).map((item) => item.condition) })).filter((group) => group.conditions.length)
    const children = groups.map((group) => group.conditions.length === 1 ? group.conditions[0] : { kind: 'group' as const, operator: groupOperators[group.name], children: group.conditions })
    return children.length === 1 ? children[0] : { kind: 'group', operator: rootOperator, children }
  }
  const fields = [...new Set(drafts.map((draft) => draft.field))]
  const children = fields.map((field) => {
    const values = drafts.map((draft, index) => ({ draft, condition: conditions[index] })).filter((item) => item.draft.field === field).map((item) => item.condition)
    return values.length === 1 ? values[0] : { kind: 'group' as const, operator: 'or' as const, children: values }
  })
  return children.length === 1 ? children[0] : { kind: 'group', operator: 'and', children }
}

function toCondition(draft: Draft): FilterCondition | null {
  if (!draft.value.trim()) return null
  if (draft.field === 'keyword') return { kind: 'condition', field: 'keyword', operator: draft.operator as 'contains' | 'not-contains', value: draft.value.trim() }
  if (draft.field === 'list') return { kind: 'condition', field: 'list', operator: draft.operator as 'any-of' | 'none-of', value: [draft.value] }
  if (draft.field === 'tag') return { kind: 'condition', field: 'tag', operator: draft.operator as 'any' | 'all' | 'none', value: [draft.value] }
  if (draft.field === 'date') return { kind: 'condition', field: 'date', operator: 'is', value: draft.value as FilterRelativeDate }
  if (draft.field === 'priority') return { kind: 'condition', field: 'priority', operator: draft.operator as 'any-of' | 'none-of', value: [draft.value as Priority] }
  return { kind: 'condition', field: 'status', operator: 'is', value: draft.value as 'active' | 'completed' | 'abandoned' | 'all' }
}

function defaultOperator(field: Field): string {
  if (field === 'keyword') return 'contains'
  if (field === 'tag') return 'any'
  if (field === 'list' || field === 'priority') return 'any-of'
  return 'is'
}

function expressionToDrafts(expression: FilterExpression): { drafts: Draft[]; advanced: boolean; rootOperator: 'and' | 'or'; groupOperators: Record<'A' | 'B', 'and' | 'or'> } {
  const groupOperators: Record<'A' | 'B', 'and' | 'or'> = { A: 'and', B: 'and' }
  const simpleDrafts = simpleExpressionDrafts(expression)
  if (simpleDrafts) return { drafts: simpleDrafts, advanced: false, rootOperator: 'and', groupOperators }
  if (expression.kind === 'condition') return { drafts: [conditionToDraft(expression, 'A')], advanced: false, rootOperator: 'and', groupOperators }
  const hasGroups = expression.children.some((child) => child.kind === 'group')
  if (!hasGroups) {
    const conditions = expression.children.filter((child): child is FilterCondition => child.kind === 'condition')
    groupOperators.A = expression.operator
    return { drafts: conditions.map((condition) => conditionToDraft(condition, 'A')), advanced: true, rootOperator: 'and', groupOperators }
  }
  const drafts: Draft[] = []
  expression.children.forEach((child, index) => {
    const group: 'A' | 'B' = index === 0 ? 'A' : 'B'
    if (child.kind === 'condition') drafts.push(conditionToDraft(child, hasGroups ? group : 'A'))
    else { groupOperators[group] = child.operator; child.children.forEach((condition) => drafts.push(conditionToDraft(condition, group))) }
  })
  return { drafts, advanced: hasGroups, rootOperator: expression.operator, groupOperators }
}

function simpleExpressionDrafts(expression: FilterExpression): Draft[] | null {
  if (expression.kind === 'condition') return [conditionToDraft(expression, 'A')]
  if (expression.operator === 'or') {
    const conditions = expression.children.filter((child): child is FilterCondition => child.kind === 'condition')
    if (conditions.length !== expression.children.length) return null
    const fields = new Set(conditions.map((condition) => condition.field))
    return fields.size === 1 ? conditions.map((condition) => conditionToDraft(condition, 'A')) : null
  }
  const drafts: Draft[] = []
  const seenFields = new Set<Field>()
  for (const child of expression.children) {
    const conditions = child.kind === 'condition' ? [child] : child.operator === 'or' && child.children.every((nested) => nested.kind === 'condition') ? child.children : null
    if (!conditions?.length) return null
    const fields = new Set(conditions.map((condition) => condition.field))
    const field = fields.size === 1 ? conditions[0].field : null
    if (!field || seenFields.has(field)) return null
    seenFields.add(field)
    drafts.push(...conditions.map((condition) => conditionToDraft(condition, 'A')))
  }
  return drafts
}

function conditionToDraft(condition: FilterCondition, group: 'A' | 'B'): Draft {
  return { id: crypto.randomUUID(), group, field: condition.field, operator: condition.operator, value: Array.isArray(condition.value) ? String(condition.value[0] ?? '') : String(condition.value) }
}
