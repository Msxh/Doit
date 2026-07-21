import { Fragment, useId, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { FilterCondition, FilterExpression, FilterRelativeDate, ListDTO, Priority, TagDTO } from '../../shared/types'
import {
  appendFilterChainCondition,
  createEmptyFilterChain,
  expressionToFilterChain,
  filterChainToExpression,
  filterExpressionsEqual,
  type FilterConditionChain,
  type LogicConnector,
  MAX_CHAIN_CONDITIONS,
  removeFilterChainCondition
} from '../filterExpressionChain'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'

type Field = FilterCondition['field']
type FilterExpressionChild = Extract<FilterExpression, { kind: 'group' }>['children'][number]
type ConditionDraft = { field: Field; operator: string; value: string | string[] }
type LegacyDraft = { id: string; group: 'A' | 'B'; field: Field; operator: string; value: string }
type LegacyState = { kind: 'legacy'; drafts: LegacyDraft[]; rootOperator: LogicConnector; groupOperators: Record<'A' | 'B', LogicConnector> }

export type AdvancedFilterEditorState =
  | { kind: 'chain'; chain: FilterConditionChain }
  | LegacyState
  | { kind: 'readonly'; expression: FilterExpression }

interface Props {
  lists: ListDTO[]
  tags: TagDTO[]
  value: AdvancedFilterEditorState
  disabled: boolean
  onChange: (value: AdvancedFilterEditorState) => void
}

export function createAdvancedFilterEditorState(expression?: FilterExpression): AdvancedFilterEditorState {
  if (!expression) return { kind: 'chain', chain: createEmptyFilterChain() }
  const chain = expressionToFilterChain(expression)
  if (chain) return { kind: 'chain', chain }
  return tryCreateLegacyState(expression) ?? { kind: 'readonly', expression }
}

export function advancedFilterEditorExpression(state: AdvancedFilterEditorState): FilterExpression | null {
  if (state.kind === 'chain') return filterChainToExpression(state.chain)
  if (state.kind === 'readonly') return state.expression
  return legacyStateToExpression(state)
}

export default function AdvancedFilterEditor({ lists, tags, value, disabled, onChange }: Props) {
  if (value.kind === 'readonly') return <ReadonlyLegacyEditor expression={value.expression} disabled={disabled} onChange={onChange} />
  if (value.kind === 'legacy') return <LegacyGroupedEditor lists={lists} tags={tags} value={value} disabled={disabled} onChange={onChange} />
  return <ChainEditor lists={lists} tags={tags} value={value.chain} disabled={disabled} onChange={(chain) => onChange({ kind: 'chain', chain })} />
}

function ChainEditor({ lists, tags, value, disabled, onChange }: { lists: ListDTO[]; tags: TagDTO[]; value: FilterConditionChain; disabled: boolean; onChange: (value: FilterConditionChain) => void }) {
  const incomplete = value.conditions.some((condition) => !condition)
  return <div className="filter-chain-editor">
    <div className="filter-chain-list" role="group" aria-label="高级筛选条件链">
      {value.conditions.map((condition, index) => <Fragment key={index}>
        {index > 0 && <SettingsSelect
          className="filter-chain-connector"
          ariaLabel={`条件 ${index} 与条件 ${index + 1} 的逻辑`}
          value={value.connectors[index - 1]}
          disabled={disabled}
          options={[{ value: 'and', label: '且' }, { value: 'or', label: '或' }]}
          onChange={(connector) => onChange({ ...value, connectors: value.connectors.map((item, connectorIndex) => connectorIndex === index - 1 ? connector as LogicConnector : item) })}
        />}
        <ConditionChip
          index={index}
          condition={condition}
          lists={lists}
          tags={tags}
          disabled={disabled}
          removable={value.conditions.length > 1}
          onCommit={(next) => onChange({ ...value, conditions: value.conditions.map((item, conditionIndex) => conditionIndex === index ? next : item) })}
          onRemove={() => onChange(removeFilterChainCondition(value, index))}
        />
      </Fragment>)}
      <button type="button" className="filter-chain-more" disabled={disabled || value.conditions.length >= MAX_CHAIN_CONDITIONS} onClick={() => onChange(appendFilterChainCondition(value))}>更多条件</button>
    </div>
    <p className={`filter-chain-status${incomplete ? ' incomplete' : ''}`} aria-live="polite">{incomplete ? '请补全所有条件' : `${value.conditions.length} 个条件，且优先于或`}</p>
  </div>
}

function ConditionChip({ index, condition, lists, tags, disabled, removable, onCommit, onRemove }: { index: number; condition: FilterCondition | null; lists: ListDTO[]; tags: TagDTO[]; disabled: boolean; removable: boolean; onCommit: (condition: FilterCondition) => void; onRemove: () => void }) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupId = useId()
  const treeId = `filter-condition-${popupId}`
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<ConditionDraft>(() => conditionToDraft(condition))
  const prepared = draftToCondition(pending)
  const openEditor = () => {
    setPending(conditionToDraft(condition))
    setOpen(true)
  }
  const close = () => setOpen(false)
  const finish = (action?: () => void) => {
    action?.()
    close()
    requestAnimationFrame(() => triggerRef.current?.focus())
  }
  return <div className={`filter-chain-condition${condition ? ' configured' : ''}`}>
    <button ref={triggerRef} type="button" aria-label={`条件 ${index + 1}：${condition ? conditionSummary(condition, lists, tags) : '筛选条件'}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={popupId} disabled={disabled} onClick={() => open ? close() : openEditor()}>
      <span>{condition ? conditionSummary(condition, lists, tags) : '筛选条件'}</span>
    </button>
    {open && <FloatingMenu anchor={triggerRef.current} treeId={treeId} id={popupId} placement="bottom-start" className="filter-condition-editor-menu" label={`编辑条件 ${index + 1}`} role="dialog" onClose={close}>
      <ConditionEditorFields value={pending} lists={lists} tags={tags} parentTreeId={treeId} onChange={setPending} />
      <div className="filter-condition-editor-actions">
        {removable && <button type="button" className="filter-condition-delete" onClick={() => finish(onRemove)}><Trash2 size={14} />删除</button>}
        <span />
        <button type="button" className="filter-condition-cancel" aria-label="取消编辑条件" onClick={() => finish()}>取消</button>
        <button type="button" className="filter-condition-confirm" aria-label="确认编辑条件" disabled={!prepared} onClick={() => prepared && finish(() => onCommit(prepared))}>确定</button>
      </div>
    </FloatingMenu>}
  </div>
}

function ConditionEditorFields({ value, lists, tags, parentTreeId, onChange }: { value: ConditionDraft; lists: ListDTO[]; tags: TagDTO[]; parentTreeId: string; onChange: (value: ConditionDraft) => void }) {
  const changeField = (field: Field) => onChange({ field, operator: defaultOperator(field), value: multiValueField(field) ? [] : '' })
  return <div className="filter-condition-editor-fields">
    <label><span>筛选字段</span><SettingsSelect ariaLabel="筛选字段" parentTreeId={parentTreeId} value={value.field} options={fieldOptions()} onChange={(field) => changeField(field as Field)} /></label>
    <label><span>判断方式</span><SettingsSelect ariaLabel="判断方式" parentTreeId={parentTreeId} value={value.operator} options={operatorOptions(value.field)} onChange={(operator) => onChange({ ...value, operator })} /></label>
    <div className="filter-condition-editor-value"><span>条件值</span><ConditionValueEditor value={value} lists={lists} tags={tags} parentTreeId={parentTreeId} onChange={(nextValue) => onChange({ ...value, value: nextValue })} /></div>
  </div>
}

function ConditionValueEditor({ value, lists, tags, parentTreeId, onChange }: { value: ConditionDraft; lists: ListDTO[]; tags: TagDTO[]; parentTreeId: string; onChange: (value: string | string[]) => void }) {
  if (value.field === 'keyword') return <input autoFocus value={String(value.value)} placeholder="输入关键词" aria-label="条件关键词" onChange={(event) => onChange(event.target.value)} />
  if (value.field === 'list') return <ConditionMultiValue ariaLabel="选择清单" values={arrayValue(value.value)} options={withMissingOptions(lists.filter((list) => list.contentType !== 'note').map((list) => ({ value: list.id, label: list.name })), arrayValue(value.value), '已删除清单')} onChange={onChange} />
  if (value.field === 'tag') return <ConditionMultiValue ariaLabel="选择标签" values={arrayValue(value.value)} options={withMissingOptions(tags.map((tag) => ({ value: tag.id, label: tag.name })), arrayValue(value.value), '已删除标签')} onChange={onChange} />
  if (value.field === 'priority') return <ConditionMultiValue ariaLabel="选择优先级" values={arrayValue(value.value)} options={[{ value: 'none', label: '无' }, { value: 'low', label: '低' }, { value: 'medium', label: '中' }, { value: 'high', label: '高' }]} onChange={onChange} />
  const options = value.field === 'date' ? dateOptions() : statusOptions()
  return <SettingsSelect ariaLabel="选择条件值" parentTreeId={parentTreeId} value={String(value.value)} options={[{ value: '', label: '请选择' }, ...options]} onChange={onChange} />
}

function ConditionMultiValue({ ariaLabel, values, options, onChange }: { ariaLabel: string; values: string[]; options: Array<{ value: string; label: string; disabled?: boolean }>; onChange: (values: string[]) => void }) {
  return <div className="filter-condition-multi" role="group" aria-label={ariaLabel}>{options.map((option) => {
    const selected = values.includes(option.value)
    return <button key={option.value} type="button" className={selected ? 'selected' : ''} aria-pressed={selected} disabled={option.disabled && !selected} onClick={() => onChange(selected ? values.filter((item) => item !== option.value) : [...values, option.value])}>{option.label}</button>
  })}</div>
}

function ReadonlyLegacyEditor({ expression, disabled, onChange }: { expression: FilterExpression; disabled: boolean; onChange: (value: AdvancedFilterEditorState) => void }) {
  const [confirming, setConfirming] = useState(false)
  return <div className="filter-legacy-readonly">
    <strong>此过滤器使用旧版复杂分组</strong>
    <p>为避免改变匹配结果，当前条件保持原样。你仍可预览、改名并保存。</p>
    {confirming ? <div><span>改用链式规则会清空当前条件草稿。</span><button type="button" disabled={disabled} onClick={() => setConfirming(false)}>取消</button><button type="button" disabled={disabled} onClick={() => onChange(createAdvancedFilterEditorState())}>确认改用</button></div>
      : <button type="button" disabled={disabled} onClick={() => setConfirming(true)}>改用链式规则</button>}
    <code>{expressionSummary(expression)}</code>
  </div>
}

function LegacyGroupedEditor({ lists, tags, value, disabled, onChange }: { lists: ListDTO[]; tags: TagDTO[]; value: LegacyState; disabled: boolean; onChange: (value: AdvancedFilterEditorState) => void }) {
  const update = (id: string, patch: Partial<LegacyDraft>) => onChange({ ...value, drafts: value.drafts.map((draft) => draft.id === id ? { ...draft, ...patch } : draft) })
  return <div className="filter-legacy-editor">
    <p>此过滤器使用旧版 A/B 分组；编辑时会保持原有逻辑结构。</p>
    <label>组间关系<SettingsSelect ariaLabel="高级组间关系" value={value.rootOperator} disabled={disabled} onChange={(operator) => onChange({ ...value, rootOperator: operator as LogicConnector })} options={[{ value: 'and', label: '且' }, { value: 'or', label: '或' }]} /></label>
    <div className="filter-create-advanced-list">{value.drafts.map((draft) => <div className="filter-create-advanced-row" key={draft.id}>
      <SettingsSelect ariaLabel="高级条件分组" value={draft.group} disabled={disabled} onChange={(group) => update(draft.id, { group: group as 'A' | 'B' })} options={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} />
      <SettingsSelect ariaLabel="高级条件字段" value={draft.field} disabled={disabled} onChange={(field) => update(draft.id, { field: field as Field, operator: defaultOperator(field as Field), value: '' })} options={fieldOptions()} />
      <SettingsSelect ariaLabel="高级条件运算符" value={draft.operator} disabled={disabled} onChange={(operator) => update(draft.id, { operator })} options={operatorOptions(draft.field)} />
      <LegacyValue draft={draft} lists={lists} tags={tags} disabled={disabled} onChange={(nextValue) => update(draft.id, { value: nextValue })} />
      <button type="button" disabled={disabled || value.drafts.length === 1} aria-label="移除高级条件" onClick={() => onChange({ ...value, drafts: value.drafts.filter((item) => item.id !== draft.id) })}><Trash2 size={14} /></button>
    </div>)}</div>
    <button type="button" className="filter-chain-more" disabled={disabled || value.drafts.length >= MAX_CHAIN_CONDITIONS} onClick={() => onChange({ ...value, drafts: [...value.drafts, { id: crypto.randomUUID(), group: value.drafts.at(-1)?.group ?? 'A', field: 'keyword', operator: 'contains', value: '' }] })}>更多条件</button>
    <div className="filter-create-advanced-actions">{(['A', 'B'] as const).map((group) => <label key={group}>组 {group}<SettingsSelect ariaLabel={`高级组 ${group} 内关系`} value={value.groupOperators[group]} disabled={disabled} onChange={(operator) => onChange({ ...value, groupOperators: { ...value.groupOperators, [group]: operator as LogicConnector } })} options={[{ value: 'and', label: '且' }, { value: 'or', label: '或' }]} /></label>)}</div>
  </div>
}

function LegacyValue({ draft, lists, tags, disabled, onChange }: { draft: LegacyDraft; lists: ListDTO[]; tags: TagDTO[]; disabled: boolean; onChange: (value: string) => void }) {
  if (draft.field === 'keyword') return <input value={draft.value} disabled={disabled} placeholder="关键词" aria-label="高级条件关键词" onChange={(event) => onChange(event.target.value)} />
  const options = draft.field === 'list' ? lists.filter((list) => list.contentType !== 'note').map((list) => ({ value: list.id, label: list.name })) : draft.field === 'tag' ? tags.map((tag) => ({ value: tag.id, label: tag.name })) : draft.field === 'date' ? dateOptions() : draft.field === 'priority' ? priorityOptions() : statusOptions()
  return <SettingsSelect ariaLabel="高级条件取值" value={draft.value} disabled={disabled} onChange={onChange} options={[{ value: '', label: '请选择' }, ...withMissingOptions(options, draft.value ? [draft.value] : [], '已删除项')]} />
}

function tryCreateLegacyState(expression: FilterExpression): LegacyState | null {
  if (expression.kind !== 'group' || expression.children.length > 2) return null
  const groupOperators: Record<'A' | 'B', LogicConnector> = { A: 'and', B: 'and' }
  const drafts: LegacyDraft[] = []
  for (const [index, child] of expression.children.entries()) {
    const group = index === 0 ? 'A' : 'B'
    const conditions = child.kind === 'condition' ? [child] : child.children
    if (child.kind === 'group') groupOperators[group] = child.operator
    for (const condition of conditions) {
      const draft = conditionToLegacyDraft(condition, group)
      if (!draft) return null
      drafts.push(draft)
    }
  }
  const state: LegacyState = { kind: 'legacy', drafts, rootOperator: expression.operator, groupOperators }
  const rebuilt = legacyStateToExpression(state)
  return rebuilt && filterExpressionsEqual(expression, rebuilt) ? state : null
}

function legacyStateToExpression(state: LegacyState): FilterExpression | null {
  const groups: Array<{ group: 'A' | 'B'; conditions: FilterCondition[] }> = []
  for (const group of ['A', 'B'] as const) {
    const drafts = state.drafts.filter((draft) => draft.group === group)
    if (!drafts.length) continue
    const conditions: FilterCondition[] = []
    for (const draft of drafts) {
      const condition = legacyDraftToCondition(draft)
      if (!condition) return null
      conditions.push(condition)
    }
    groups.push({ group, conditions })
  }
  if (!groups.length) return null
  const children: FilterExpressionChild[] = groups.map(({ group, conditions }) => conditions.length === 1 ? conditions[0] : { kind: 'group', operator: state.groupOperators[group], children: conditions })
  return children.length === 1 ? children[0] : { kind: 'group', operator: state.rootOperator, children }
}

function conditionToLegacyDraft(condition: FilterCondition, group: 'A' | 'B'): LegacyDraft | null {
  if (Array.isArray(condition.value) && condition.value.length !== 1) return null
  return { id: crypto.randomUUID(), group, field: condition.field, operator: condition.operator, value: Array.isArray(condition.value) ? String(condition.value[0]) : String(condition.value) }
}

function legacyDraftToCondition(draft: LegacyDraft): FilterCondition | null {
  return draftToCondition({ field: draft.field, operator: draft.operator, value: multiValueField(draft.field) ? [draft.value] : draft.value })
}

function conditionToDraft(condition: FilterCondition | null): ConditionDraft {
  if (!condition) return { field: 'keyword', operator: 'contains', value: '' }
  return { field: condition.field, operator: condition.operator, value: Array.isArray(condition.value) ? [...condition.value] : condition.value }
}

function draftToCondition(draft: ConditionDraft): FilterCondition | null {
  if (draft.field === 'keyword') return String(draft.value).trim() ? { kind: 'condition', field: 'keyword', operator: draft.operator as 'contains' | 'not-contains', value: String(draft.value).trim() } : null
  if (draft.field === 'list') return arrayValue(draft.value).length ? { kind: 'condition', field: 'list', operator: draft.operator as 'any-of' | 'none-of', value: arrayValue(draft.value) } : null
  if (draft.field === 'tag') return arrayValue(draft.value).length ? { kind: 'condition', field: 'tag', operator: draft.operator as 'any' | 'all' | 'none', value: arrayValue(draft.value) } : null
  if (draft.field === 'date') return String(draft.value) ? { kind: 'condition', field: 'date', operator: 'is', value: String(draft.value) as FilterRelativeDate } : null
  if (draft.field === 'priority') return arrayValue(draft.value).length ? { kind: 'condition', field: 'priority', operator: draft.operator as 'any-of' | 'none-of', value: arrayValue(draft.value) as Priority[] } : null
  return String(draft.value) ? { kind: 'condition', field: 'status', operator: 'is', value: String(draft.value) as 'active' | 'completed' | 'abandoned' | 'all' } : null
}

function conditionSummary(condition: FilterCondition, lists: ListDTO[], tags: TagDTO[]): string {
  return `${fieldLabel(condition.field)} ${operatorLabel(condition.field, condition.operator)} ${conditionValueLabel(condition, lists, tags)}`
}

function conditionValueLabel(condition: FilterCondition, lists: ListDTO[], tags: TagDTO[]): string {
  if (condition.field === 'keyword') return condition.value
  const values = Array.isArray(condition.value) ? condition.value : [condition.value]
  const labels = condition.field === 'list' ? new Map(lists.map((list) => [list.id, list.name])) : condition.field === 'tag' ? new Map(tags.map((tag) => [tag.id, tag.name])) : new Map([...priorityOptions(), ...dateOptions(), ...statusOptions()].map((option) => [option.value, option.label]))
  return values.map((item) => labels.get(item) ?? `已删除（${item}）`).join('、')
}

function expressionSummary(expression: FilterExpression): string {
  if (expression.kind === 'condition') return fieldLabel(expression.field)
  return `${expression.children.length} 个分组 · ${expression.operator === 'and' ? '且' : '或'}`
}

function fieldOptions() { return [{ value: 'keyword', label: '关键词' }, { value: 'list', label: '清单' }, { value: 'tag', label: '标签' }, { value: 'date', label: '日期' }, { value: 'priority', label: '优先级' }, { value: 'status', label: '状态' }] }
function dateOptions() { return [{ value: 'overdue', label: '已逾期' }, { value: 'today', label: '今天' }, { value: 'tomorrow', label: '明天' }, { value: 'next7', label: '未来 7 天' }, { value: 'this-week', label: '本周' }, { value: 'next-week', label: '下周' }, { value: 'this-month', label: '本月' }, { value: 'future', label: '将来' }, { value: 'no-date', label: '无日期' }] }
function priorityOptions() { return [{ value: 'none', label: '无' }, { value: 'low', label: '低' }, { value: 'medium', label: '中' }, { value: 'high', label: '高' }] }
function statusOptions() { return [{ value: 'active', label: '未完成' }, { value: 'completed', label: '已完成' }, { value: 'abandoned', label: '不会做' }, { value: 'all', label: '所有' }] }
function operatorOptions(field: Field) { return field === 'keyword' ? [{ value: 'contains', label: '包含' }, { value: 'not-contains', label: '不包含' }] : field === 'tag' ? [{ value: 'any', label: '任一' }, { value: 'all', label: '全部' }, { value: 'none', label: '不包含' }] : field === 'list' || field === 'priority' ? [{ value: 'any-of', label: '任一' }, { value: 'none-of', label: '不包含' }] : [{ value: 'is', label: '是' }] }
function defaultOperator(field: Field): string { return field === 'keyword' ? 'contains' : field === 'tag' ? 'any' : field === 'list' || field === 'priority' ? 'any-of' : 'is' }
function multiValueField(field: Field) { return field === 'list' || field === 'tag' || field === 'priority' }
function arrayValue(value: string | string[]): string[] { return Array.isArray(value) ? value : value ? [value] : [] }
function fieldLabel(field: Field) { return fieldOptions().find((option) => option.value === field)?.label ?? field }
function operatorLabel(field: Field, operator: string) { return operatorOptions(field).find((option) => option.value === operator)?.label ?? operator }
function withMissingOptions(options: Array<{ value: string; label: string; disabled?: boolean }>, selected: string[], prefix: string) { const known = new Set(options.map((option) => option.value)); return [...options, ...selected.filter((value) => !known.has(value)).map((value) => ({ value, label: `${prefix}（${value}）`, disabled: true }))] }
