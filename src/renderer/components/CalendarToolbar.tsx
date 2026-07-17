import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, NotebookTabs, PanelRightOpen, Plus, RefreshCw } from 'lucide-react'
import { CALENDAR_VIEWS, type CalendarViewId } from '../calendarDates'
import type { ListDTO } from '../../shared/types'

interface CalendarToolbarProps {
  title: string
  activeView: CalendarViewId
  showLunar: boolean
  showHolidays: boolean
  lists: ListDTO[]
  hiddenListIds: Set<string>
  arranging: boolean
  entryVisibility?: { tasks: boolean; habits: boolean; focus: boolean }
  onAdd: (trigger: HTMLButtonElement) => void
  onChangeView: (view: CalendarViewId) => void
  onPrevious: () => void
  onToday: () => void
  onNext: () => void
  onToggleLunar: () => void
  onToggleHolidays: () => void
  onToggleList: (listId: string) => void
  onShowAllLists: () => void
  onToggleEntry?: (kind: 'tasks' | 'habits' | 'focus') => void
  onToggleArrange: () => void
  onRefresh: () => void
}

export default function CalendarToolbar({ title, activeView, showLunar, showHolidays, lists, hiddenListIds, arranging, entryVisibility = { tasks: true, habits: true, focus: true }, onAdd, onChangeView, onPrevious, onToday, onNext, onToggleLunar, onToggleHolidays, onToggleList, onShowAllLists, onToggleEntry = () => undefined, onToggleArrange, onRefresh }: CalendarToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const filterTriggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen && !filterOpen) return
    const close = (event: PointerEvent) => {
      const target = event.target as Node
      if (!menuRef.current?.contains(target)) setMenuOpen(false)
      if (!filterRef.current?.contains(target)) setFilterOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (filterOpen) { setFilterOpen(false); filterTriggerRef.current?.focus() }
        else { setMenuOpen(false); triggerRef.current?.focus() }
      }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, filterOpen])

  const runMenuAction = (action: () => void) => {
    action()
    setMenuOpen(false)
    triggerRef.current?.focus()
  }
  const taskLists = lists.filter((list) => list.contentType !== 'note')

  return (
    <header className="calendar-toolbar">
      <div className="calendar-heading" ref={filterRef}>
        <NotebookTabs size={19} strokeWidth={1.7} aria-hidden="true" />
        <h1 id="calendar-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1>
        <button ref={filterTriggerRef} className={`calendar-filter-button${hiddenListIds.size ? ' filtered' : ''}`} type="button" aria-label="筛选日历清单" aria-haspopup="menu" aria-expanded={filterOpen} onClick={() => setFilterOpen((open) => !open)}>
          <ChevronDown size={13} />{hiddenListIds.size > 0 && <span>{taskLists.length - hiddenListIds.size}/{taskLists.length}</span>}
        </button>
        {filterOpen && (
          <div className="calendar-filter-menu" role="menu" aria-label="日历清单筛选">
            <header><strong>显示清单</strong><button type="button" onClick={onShowAllLists}>全部显示</button></header>
            <div>
              {([['tasks', '任务'], ['habits', '习惯'], ['focus', '专注']] as const).map(([kind, label]) => <button key={kind} type="button" role="menuitemcheckbox" aria-checked={entryVisibility[kind]} onClick={() => onToggleEntry(kind)}><i className={`calendar-kind-dot ${kind}`} /><span>{label}</span>{entryVisibility[kind] && <Check size={13} />}</button>)}
              <hr />
              {taskLists.map((list) => {
                const visible = !hiddenListIds.has(list.id)
                return <button key={list.id} type="button" role="menuitemcheckbox" aria-checked={visible} onClick={() => onToggleList(list.id)}><i style={{ background: list.color }} /><span>{list.name}</span>{visible && <Check size={13} />}</button>
              })}
              {taskLists.length === 0 && <p>暂无任务清单</p>}
            </div>
          </div>
        )}
      </div>
      <div className="calendar-toolbar-actions">
        <button className="calendar-icon-button" type="button" aria-label="新建日历任务" onClick={(event) => onAdd(event.currentTarget)}><Plus size={17} /></button>
        <label className="calendar-view-select">
          <span className="sr-only">选择日历视图</span>
          <select aria-label="选择日历视图" value={activeView} onChange={(event) => onChangeView(event.target.value as CalendarViewId)}>
            {CALENDAR_VIEWS.map((view) => <option key={view.id} value={view.id}>{view.shortLabel}</option>)}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>
        <div className="calendar-date-navigation" aria-label="日期导航">
          <button type="button" aria-label="上一个周期" onClick={onPrevious}><ChevronLeft size={16} /></button>
          <button type="button" aria-label="回到今天" onClick={onToday}>今天</button>
          <button type="button" aria-label="下一个周期" onClick={onNext}><ChevronRight size={16} /></button>
        </div>
        <div className="calendar-more" ref={menuRef}>
          <button ref={triggerRef} className="calendar-icon-button" type="button" aria-label="更多日历操作" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}><MoreHorizontal size={18} /></button>
          {menuOpen && (
            <div className="calendar-more-menu" role="menu">
              <button type="button" role="menuitemcheckbox" aria-checked={arranging} onClick={() => runMenuAction(onToggleArrange)}><PanelRightOpen size={14} />{arranging ? '关闭安排任务' : '安排任务'}</button>
              <button type="button" role="menuitemcheckbox" aria-checked={showLunar} onClick={() => runMenuAction(onToggleLunar)}>{showLunar ? '隐藏农历' : '显示农历'}</button>
              <button type="button" role="menuitemcheckbox" aria-checked={showHolidays} onClick={() => runMenuAction(onToggleHolidays)}>{showHolidays ? '隐藏节假日调休' : '显示节假日调休'}</button>
              <button type="button" role="menuitem" onClick={() => runMenuAction(onRefresh)}><RefreshCw size={14} />刷新日历</button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
