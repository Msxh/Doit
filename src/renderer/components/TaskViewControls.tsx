import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Activity, AlignJustify, ArrowDownUp, Check, ChevronRight, Columns3, Eye, EyeOff, GanttChartSquare, Info, ListFilter, MoreHorizontal, Plus, Printer, SlidersHorizontal } from 'lucide-react'
import type { GroupMode, ListContentType, SortMode, TaskScope, ViewPreferenceDTO } from '../../shared/types'

interface Props {
  preference: ViewPreferenceDTO
  scope: TaskScope
  contentType: ListContentType
  showActivity: boolean
  canAddSection?: boolean
  onChange: (patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>) => Promise<void>
  onAddSection?: () => void
  onOpenDisplaySettings: () => void
  onOpenActivity: () => void
}

export default function TaskViewControls({ preference, scope, contentType, showActivity, canAddSection = false, onChange, onAddSection, onOpenDisplaySettings, onOpenActivity }: Props) {
  const [open, setOpen] = useState<'sort' | 'more' | null>(null)
  const [submenu, setSubmenu] = useState<'group' | 'sort' | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const sortButtonRef = useRef<HTMLButtonElement>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const pointerPressHandledRef = useRef(false)

  const toggle = (target: 'sort' | 'more') => {
    setOpen((current) => current === target ? null : target)
    setSubmenu(null)
  }
  const consumePointerPress = () => {
    pointerPressHandledRef.current = true
    window.setTimeout(() => { pointerPressHandledRef.current = false }, 0)
  }
  const openFromPointerDown = (target: 'sort' | 'more', event: ReactPointerEvent<HTMLButtonElement>) => {
    consumePointerPress()
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    toggle(target)
  }
  const openFromMouseDown = (target: 'sort' | 'more', event: ReactMouseEvent<HTMLButtonElement>) => {
    if (pointerPressHandledRef.current) return
    consumePointerPress()
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    toggle(target)
  }
  const openFromKeyboardClick = (target: 'sort' | 'more', event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!pointerPressHandledRef.current && event.detail === 0) toggle(target)
  }

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) { setOpen(null); setSubmenu(null) }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      const focusTarget = open === 'sort' ? sortButtonRef.current : moreButtonRef.current
      setOpen(null)
      setSubmenu(null)
      requestAnimationFrame(() => focusTarget?.focus())
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const groupOptions = availableGroupOptions(scope, contentType)
  const sortOptions = availableSortOptions(contentType)
  const groupLabel = groupOptions.find((option) => option.value === preference.groupMode)?.label ?? '无'
  const sortLabel = sortOptions.find((option) => option.value === preference.sortMode)?.label ?? '自定义'
  const showDetails = preference.showDetails ?? true
  const showCheckItems = preference.showCheckItems ?? true
  const canToggleCheckItems = scope.kind === 'smart' && (scope.view === 'today' || scope.view === 'next7')
  const timelineLayoutAvailable = !(scope.kind === 'smart' && scope.view === 'next7')
  const selectedLayout = contentType === 'note' || (!timelineLayoutAvailable && preference.layout === 'timeline') ? 'list' : preference.layout

  const choose = (patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>) => {
    setOpen(null)
    setSubmenu(null)
    void onChange(patch)
  }

  return <div ref={rootRef} className={`view-preference-bar task-view-controls ${selectedLayout}-layout-controls`} aria-label="视图设置">
    <div className={`sort-options${open === 'sort' ? ' is-open' : ''}`}>
      <button ref={sortButtonRef} type="button" className="preference-icon-button" aria-label="分组与排序" title="分组与排序" aria-haspopup="menu" aria-expanded={open === 'sort'} onPointerDown={(event) => openFromPointerDown('sort', event)} onMouseDown={(event) => openFromMouseDown('sort', event)} onClick={(event) => openFromKeyboardClick('sort', event)}><ArrowDownUp size={18} /></button>
      {open === 'sort' && <div className="preference-popover sort-options-popover direct-sort-popover" role="menu" aria-label="分组与排序">
        <button className="preference-choice-row" type="button" aria-label={`分组：${groupLabel}`} aria-haspopup="menu" aria-expanded={submenu === 'group'} onClick={() => setSubmenu((current) => current === 'group' ? null : 'group')}><span><ListFilter size={17} />分组</span><span>{groupLabel}<ChevronRight size={16} /></span></button>
        <button className="preference-choice-row" type="button" aria-label={`排序：${sortLabel}`} aria-haspopup="menu" aria-expanded={submenu === 'sort'} onClick={() => setSubmenu((current) => current === 'sort' ? null : 'sort')}><span><ArrowDownUp size={17} />排序</span><span>{sortLabel}<ChevronRight size={16} /></span></button>
        {preference.sortMode !== 'manual' && <button className="preference-choice-row sort-direction-row" type="button" onClick={() => void onChange({ sortDirection: preference.sortDirection === 'asc' ? 'desc' : 'asc' })}><span><ArrowDownUp size={17} />顺序</span><span>{directionLabel(preference.sortMode, preference.sortDirection)}</span></button>}
        {submenu === 'group' && <div className="preference-submenu group-options-submenu" role="menu" aria-label="分组方式">
          {groupOptions.map((option) => <button key={option.value} type="button" role="menuitemradio" aria-checked={preference.groupMode === option.value} onClick={() => choose({ groupMode: option.value })}><span>{option.label}</span>{preference.groupMode === option.value && <Check size={17} />}</button>)}
        </div>}
        {submenu === 'sort' && <div className="preference-submenu sort-options-submenu" role="menu" aria-label="排序方式">
          {sortOptions.map((option) => <button key={option.value} type="button" role="menuitemradio" aria-checked={preference.sortMode === option.value} onClick={() => choose({ sortMode: option.value })}><span>{option.label}</span>{preference.sortMode === option.value && <Check size={17} />}</button>)}
        </div>}
      </div>}
    </div>
    <div className={`view-preference-options${open === 'more' ? ' is-open' : ''}`}>
      <button ref={moreButtonRef} type="button" className="preference-icon-button" aria-label="更多操作" title="更多操作" aria-haspopup="menu" aria-expanded={open === 'more'} onPointerDown={(event) => openFromPointerDown('more', event)} onMouseDown={(event) => openFromMouseDown('more', event)} onClick={(event) => openFromKeyboardClick('more', event)}><MoreHorizontal size={19} /></button>
      {open === 'more' && <div className={`preference-popover view-options-popover sort-options-popover${canToggleCheckItems ? ' show-check-items-option' : ''}`} role="menu" aria-label="视图与显示选项">
        {contentType !== 'note' && <div className="view-layout-picker" role="group" aria-label="视图布局">
          <span>视图</span>
          <div>
            <button type="button" className={selectedLayout === 'list' ? 'active' : ''} onClick={() => choose({ layout: 'list' })} aria-label="列表视图" aria-pressed={selectedLayout === 'list'}><AlignJustify size={18} /></button>
            <button type="button" className={selectedLayout === 'board' ? 'active' : ''} onClick={() => choose({ layout: 'board' })} aria-label="看板视图" aria-pressed={selectedLayout === 'board'}><Columns3 size={18} /></button>
            <button type="button" className={selectedLayout === 'timeline' ? 'active' : ''} disabled={!timelineLayoutAvailable} onClick={() => choose({ layout: 'timeline' })} aria-label="时间线视图" aria-pressed={selectedLayout === 'timeline'}><GanttChartSquare size={18} /></button>
          </div>
        </div>}
        <button className="preference-menu-row" type="button" onClick={() => void onChange({ showCompleted: !preference.showCompleted })}>{preference.showCompleted ? <Eye size={16} /> : <EyeOff size={16} />}<span>{preference.showCompleted ? '隐藏已完成' : '显示已完成'}</span></button>
        <button className="preference-menu-row preference-display-toggle" type="button" aria-pressed={showDetails} onClick={() => void onChange({ showDetails: !showDetails })}><Info size={16} /><span>显示详细</span>{showDetails && <Check className="preference-state-indicator" size={15} />}</button>
        {canToggleCheckItems && <button className="preference-menu-row preference-display-toggle" type="button" aria-pressed={showCheckItems} onClick={() => void onChange({ showCheckItems: !showCheckItems })}><Check size={16} /><span>显示检查事项</span>{showCheckItems && <Check className="preference-state-indicator" size={15} />}</button>}
        <button className="preference-menu-row" type="button" onClick={() => { setOpen(null); moreButtonRef.current?.focus(); onOpenDisplaySettings() }}><SlidersHorizontal size={16} /><span>显示设置</span></button>
        {selectedLayout === 'board' && canAddSection && onAddSection && <button className="preference-menu-row preference-add-section" type="button" onClick={() => { setOpen(null); moreButtonRef.current?.focus(); onAddSection() }}><Plus size={17} /><span>添加分组</span></button>}
        {showActivity && <button className="preference-menu-row" type="button" onClick={() => { setOpen(null); moreButtonRef.current?.focus(); onOpenActivity() }}><Activity size={16} /><span>清单动态</span></button>}
        <button className="preference-menu-row preference-print-action" type="button" onClick={() => { setOpen(null); window.print() }}><Printer size={16} /><span>打印</span></button>
      </div>}
    </div>
  </div>
}

function availableGroupOptions(scope: TaskScope, contentType: ListContentType): Array<{ value: GroupMode; label: string }> {
  return [
    ...(scope.kind === 'list' ? [{ value: 'custom' as const, label: '自定义' }] : [{ value: 'list' as const, label: '清单' }]),
    ...(contentType === 'note' ? [] : [{ value: 'time' as const, label: '时间' }]),
    { value: 'created', label: '创建时间' },
    { value: 'tag', label: '标签' },
    ...(contentType === 'note' ? [] : [{ value: 'priority' as const, label: '优先级' }]),
    { value: 'none', label: '无' }
  ]
}

function availableSortOptions(contentType: ListContentType): Array<{ value: SortMode; label: string }> {
  return [
    { value: 'manual', label: '自定义' },
    ...(contentType === 'note' ? [] : [{ value: 'due' as const, label: '时间' }]),
    { value: 'created', label: '创建时间' },
    { value: 'updated', label: '修改时间' },
    { value: 'title', label: '标题' },
    { value: 'tag', label: '标签' },
    ...(contentType === 'note' ? [] : [{ value: 'priority' as const, label: '优先级' }])
  ]
}

function directionLabel(mode: SortMode, direction: ViewPreferenceDTO['sortDirection']): string {
  if (mode === 'priority') return direction === 'asc' ? '从高到低' : '从低到高'
  if (mode === 'due' || mode === 'created' || mode === 'updated') return direction === 'asc' ? '从早到晚' : '从晚到早'
  return direction === 'asc' ? '升序' : '降序'
}
