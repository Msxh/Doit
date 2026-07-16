import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { Check, ChevronDown, RotateCcw, X } from 'lucide-react'
import { PRIORITY_META } from '../../shared/priority'
import { DEFAULT_QUADRANT_NAMES, quadrantName, QUADRANT_ORDER, resolveQuadrantOrder } from '../../shared/quadrant'
import type { ListDTO, Priority, QuadrantId, QuadrantRuleDate, QuadrantRulesDTO, TagDTO, TaskDTO } from '../../shared/types'

interface Props {
  open: boolean
  rules: QuadrantRulesDTO
  lists: ListDTO[]
  tags: TagDTO[]
  tasks: TaskDTO[]
  onClose: () => void
  onSave: (rules: QuadrantRulesDTO) => Promise<void>
}

const QUADRANTS: Record<QuadrantId, { number: string; title: string; description: string }> = {
  'important-urgent': { number: 'I', title: '重要且紧急', description: '立即处理，优先投入注意力' },
  'important-not-urgent': { number: 'II', title: '重要不紧急', description: '安排时间，持续推进' },
  'not-important-urgent': { number: 'III', title: '不重要但紧急', description: '尽快处理或委派' },
  'not-important-not-urgent': { number: 'IV', title: '不重要不紧急', description: '稍后处理或删除' }
}

const PRIORITIES: Priority[] = ['high', 'medium', 'low', 'none']
const DATE_OPTIONS: Array<{ value: QuadrantRuleDate; label: string }> = [
  { value: 'any', label: '任意日期' },
  { value: 'urgent', label: '今天及已过期' },
  { value: 'not-urgent', label: '明天及以后或无日期' },
  { value: 'overdue', label: '已过期' },
  { value: 'today', label: '今天' },
  { value: 'tomorrow', label: '明天' },
  { value: 'future', label: '今天以后' },
  { value: 'no-date', label: '无日期' }
]

export default function QuadrantRulesDialog({ open, rules, lists, tags, tasks, onClose, onSave }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState(() => cloneRules(rules))
  const [active, setActive] = useState<QuadrantId>('important-urgent')
  const [taskSearch, setTaskSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDraft(cloneRules(rules))
    setActive(resolveQuadrantOrder(rules)[0])
    setTaskSearch('')
    setError(null)
    requestAnimationFrame(() => closeRef.current?.focus())
  }, [open, rules])

  const visibleTasks = useMemo(() => {
    const query = taskSearch.trim().toLocaleLowerCase()
    return (query ? tasks.filter((task) => task.title.toLocaleLowerCase().includes(query)) : tasks).slice(0, 80)
  }, [taskSearch, tasks])

  if (!open) return null

  const order = resolveQuadrantOrder(draft)
  const rule = draft.quadrants[active]
  const meta = { ...QUADRANTS[active], number: ['I', 'II', 'III', 'IV'][order.indexOf(active)], title: quadrantName(draft, active) }
  const updateRule = (patch: Partial<typeof rule>) => setDraft((current) => ({
    ...current,
    quadrants: { ...current.quadrants, [active]: { ...current.quadrants[active], ...patch } }
  }))
  const toggleTaskAssignment = (taskId: string) => setDraft((current) => {
    const remove = current.quadrants[active].taskIds.includes(taskId)
    const currentOrder = resolveQuadrantOrder(current)
    return {
      ...current,
      quadrants: Object.fromEntries(currentOrder.map((id) => [id, {
        ...current.quadrants[id],
        taskIds: id === active && !remove
          ? [...current.quadrants[id].taskIds.filter((value) => value !== taskId), taskId]
          : current.quadrants[id].taskIds.filter((value) => value !== taskId)
      }])) as QuadrantRulesDTO['quadrants']
    }
  })
  const updateName = (name: string) => setDraft((current) => ({ ...current, names: { ...DEFAULT_QUADRANT_NAMES, ...(current.names ?? {}), [active]: name } }))
  const moveActive = (offset: number) => setDraft((current) => {
    const currentOrder = resolveQuadrantOrder(current)
    const index = currentOrder.indexOf(active)
    const target = index + offset
    if (target < 0 || target >= currentOrder.length) return current
    const next = [...currentOrder]
    ;[next[index], next[target]] = [next[target], next[index]]
    return { ...current, order: next }
  })
  const toggleValue = <T extends string>(values: T[], value: T) => values.includes(value) ? values.filter((item) => item !== value) : [...values, value]

  const submit = async () => {
    setSaving(true)
    setError(null)
    try {
      await onSave(cloneRules(draft))
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '规则保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const onLayerClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && !saving) onClose()
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (!saving) onClose()
      return
    }
    if (event.key !== 'Tab') return
    const selector = 'button:not([disabled]), summary, select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>(selector) ?? [])].filter((element) => element.offsetParent !== null || element === document.activeElement)
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return (
    <div className="quadrant-rules-layer" onMouseDown={onLayerClick}>
      <div ref={dialogRef} className="quadrant-rules-dialog" role="dialog" aria-modal="true" aria-labelledby="quadrant-rules-title" onKeyDown={onKeyDown}>
        <header className="quadrant-rules-header">
          <div>
            <span className="quadrant-rules-kicker">Eisenhower Matrix</span>
            <h2 id="quadrant-rules-title">编辑四象限规则</h2>
            <p>任务会按顺序匹配规则；单独指定的任务始终优先。</p>
          </div>
          <label className="quadrant-rules-switch">
            <span>{draft.enabled ? '自定义规则已开启' : '使用默认规则'}</span>
            <input type="checkbox" role="switch" checked={draft.enabled} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} />
            <i aria-hidden="true" />
          </label>
          <button ref={closeRef} className="quadrant-rules-close" onClick={onClose} disabled={saving} aria-label="关闭四象限规则"><X size={17} /></button>
        </header>

        <div className="quadrant-rules-body">
          <nav className="quadrant-rules-tabs" aria-label="选择象限">
            {order.map((id, index) => {
              const quadrant = { ...QUADRANTS[id], number: ['I', 'II', 'III', 'IV'][index], title: quadrantName(draft, id) }
              const configured = countConfigured(draft.quadrants[id])
              return (
                <button key={id} className={`quadrant-rules-tab quadrant-${id}${active === id ? ' active' : ''}`} onClick={() => { setActive(id); setTaskSearch('') }} aria-label={`选择象限：${quadrant.title}`} aria-current={active === id ? 'page' : undefined}>
                  <span className="quadrant-rules-number">{quadrant.number}</span>
                  <span><strong>{quadrant.title}</strong><small>{configured ? `已设置 ${configured} 项` : '未设置筛选条件'}</small></span>
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
              )
            })}
          </nav>

          <section className="quadrant-rules-editor" aria-labelledby="quadrant-rule-section-title">
            <div className="quadrant-rules-editor-title">
              <span className={`quadrant-rules-number quadrant-${active}`}>{meta.number}</span>
              <div><h3 id="quadrant-rule-section-title">{meta.title}</h3><p>{meta.description}</p></div>
              <button className="quadrant-rule-reset" onClick={() => updateRule({ operator: 'and', listIds: [], tagIds: [], priorities: [], date: 'any', taskIds: [] })}><RotateCcw size={13} />重置本象限</button>
            </div>

            <div className="quadrant-rule-presentation">
              <label><span>象限名称</span><input aria-label="象限名称" value={draft.names?.[active] ?? DEFAULT_QUADRANT_NAMES[active]} maxLength={24} onChange={(event) => updateName(event.target.value)} /></label>
              <div><button type="button" aria-label="上移象限" disabled={order.indexOf(active) === 0} onClick={() => moveActive(-1)}>上移</button><button type="button" aria-label="下移象限" disabled={order.indexOf(active) === order.length - 1} onClick={() => moveActive(1)}>下移</button></div>
            </div>

            <div className="quadrant-rule-row">
              <div><strong>条件关系</strong><small>同时设置多个条件时的匹配方式</small></div>
              <div className="quadrant-rule-segmented" role="group" aria-label="条件关系">
                <button className={rule.operator === 'and' ? 'active' : ''} onClick={() => updateRule({ operator: 'and' })}>同时满足</button>
                <button className={rule.operator === 'or' ? 'active' : ''} onClick={() => updateRule({ operator: 'or' })}>满足任一</button>
              </div>
            </div>

            <div className="quadrant-rule-field">
              <label>优先级</label>
              <div className="quadrant-priority-options">
                {PRIORITIES.map((priority) => (
                  <button key={priority} className={`priority-${priority}${rule.priorities.includes(priority) ? ' selected' : ''}`} aria-pressed={rule.priorities.includes(priority)} onClick={() => updateRule({ priorities: toggleValue(rule.priorities, priority) })}>
                    <i aria-hidden="true" />{PRIORITY_META[priority].label}{rule.priorities.includes(priority) && <Check size={13} />}
                  </button>
                ))}
              </div>
            </div>

            <div className="quadrant-rule-field compact">
              <label htmlFor="quadrant-rule-date">日期</label>
              <select id="quadrant-rule-date" value={rule.date} onChange={(event) => updateRule({ date: event.target.value as QuadrantRuleDate })}>
                {DATE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>

            <RuleChooser label="清单" count={rule.listIds.length} emptyText="所有清单">
              {lists.filter((list) => list.contentType !== 'note').map((list) => (
                <label key={list.id} className="quadrant-rule-option">
                  <input type="checkbox" checked={rule.listIds.includes(list.id)} onChange={() => updateRule({ listIds: toggleValue(rule.listIds, list.id) })} />
                  <i style={{ background: list.color }} aria-hidden="true" /><span>{list.name}</span>
                </label>
              ))}
              {lists.filter((list) => list.contentType !== 'note').length === 0 && <p className="quadrant-rule-empty">暂无任务清单</p>}
            </RuleChooser>

            <RuleChooser label="标签" count={rule.tagIds.length} emptyText="所有标签">
              {tags.map((tag) => (
                <label key={tag.id} className="quadrant-rule-option">
                  <input type="checkbox" checked={rule.tagIds.includes(tag.id)} onChange={() => updateRule({ tagIds: toggleValue(rule.tagIds, tag.id) })} />
                  <i style={{ background: tag.color }} aria-hidden="true" /><span>{tag.name}</span>
                </label>
              ))}
              {tags.length === 0 && <p className="quadrant-rule-empty">暂无标签</p>}
            </RuleChooser>

            <RuleChooser label="指定任务" count={rule.taskIds.length} emptyText="未指定任务" hint="指定任务不受上方条件限制">
              <div className="quadrant-task-filter"><input type="search" value={taskSearch} onChange={(event) => setTaskSearch(event.target.value)} placeholder="搜索任务" aria-label="搜索指定任务" /></div>
              {visibleTasks.map((task) => (
                <label key={task.id} className="quadrant-rule-option task-option">
                  <input type="checkbox" checked={rule.taskIds.includes(task.id)} onChange={() => toggleTaskAssignment(task.id)} />
                  <span>{task.title}</span><small>{lists.find((list) => list.id === task.listId)?.name ?? ''}</small>
                </label>
              ))}
              {visibleTasks.length === 0 && <p className="quadrant-rule-empty">没有匹配的任务</p>}
            </RuleChooser>
          </section>
        </div>

        <footer className="quadrant-rules-footer">
          <span>{draft.enabled ? '自定义规则会立即应用到全部未完成任务' : '默认：高优先级为重要，今天或逾期为紧急'}</span>
          {error && <strong role="alert">{error}</strong>}
          <button onClick={onClose} disabled={saving}>取消</button>
          <button className="primary" onClick={() => void submit()} disabled={saving} aria-busy={saving}>{saving ? '保存中…' : '保存规则'}</button>
        </footer>
      </div>
    </div>
  )
}

function RuleChooser({ label, count, emptyText, hint, children }: { label: string; count: number; emptyText: string; hint?: string; children: ReactNode }) {
  return (
    <details className="quadrant-rule-chooser">
      <summary><span><strong>{label}</strong>{hint && <small>{hint}</small>}</span><em>{count ? `已选择 ${count} 项` : emptyText}</em><ChevronDown size={14} /></summary>
      <div className="quadrant-rule-option-list">{children}</div>
    </details>
  )
}

function countConfigured(rule: QuadrantRulesDTO['quadrants'][QuadrantId]): number {
  return rule.listIds.length + rule.tagIds.length + rule.priorities.length + rule.taskIds.length + (rule.date === 'any' ? 0 : 1)
}

function cloneRules(rules: QuadrantRulesDTO): QuadrantRulesDTO {
  const order = resolveQuadrantOrder(rules)
  return {
    enabled: rules.enabled,
    order,
    names: Object.fromEntries(QUADRANT_ORDER.map((id) => [id, quadrantName(rules, id)])) as Record<QuadrantId, string>,
    quadrants: Object.fromEntries(order.map((id) => [id, {
      ...rules.quadrants[id],
      listIds: [...rules.quadrants[id].listIds],
      tagIds: [...rules.quadrants[id].tagIds],
      priorities: [...rules.quadrants[id].priorities],
      taskIds: [...rules.quadrants[id].taskIds]
    }])) as QuadrantRulesDTO['quadrants']
  }
}
