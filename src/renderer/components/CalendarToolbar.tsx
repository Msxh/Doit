import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, Plus, RefreshCw } from 'lucide-react'
import { CALENDAR_VIEWS, type CalendarViewId } from '../calendarDates'

interface CalendarToolbarProps {
  title: string
  activeView: CalendarViewId
  showLunar: boolean
  onAdd: (trigger: HTMLButtonElement) => void
  onChangeView: (view: CalendarViewId) => void
  onPrevious: () => void
  onToday: () => void
  onNext: () => void
  onToggleLunar: () => void
  onRefresh: () => void
}

export default function CalendarToolbar({ title, activeView, showLunar, onAdd, onChangeView, onPrevious, onToday, onNext, onToggleLunar, onRefresh }: CalendarToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const runMenuAction = (action: () => void) => {
    action()
    setMenuOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <header className="calendar-toolbar">
      <div className="calendar-heading">
        <CalendarDays size={18} aria-hidden="true" />
        <h1 id="calendar-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1>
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
              <button type="button" role="menuitemcheckbox" aria-checked={showLunar} onClick={() => runMenuAction(onToggleLunar)}>{showLunar ? '隐藏农历' : '显示农历'}</button>
              <button type="button" role="menuitem" onClick={() => runMenuAction(onRefresh)}><RefreshCw size={14} />刷新日历</button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
