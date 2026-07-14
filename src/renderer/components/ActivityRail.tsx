import { CalendarDays, CheckSquare2, CircleDot, CircleHelp, Clock3, LayoutGrid, RefreshCw, Search, Settings } from 'lucide-react'

export type ActivityModule = 'tasks' | 'quadrant' | 'calendar'

interface Props {
  active: ActivityModule
  onTasks: () => void
  onQuadrant: () => void
  onCalendar: () => void
  onToday?: () => void
  onNext7?: () => void
  onSearch: () => void
  onRefresh?: () => void
  refreshing?: boolean
  onSettings: () => void
  onShowRules?: (trigger: HTMLElement) => void
}

export default function ActivityRail({ active, onTasks, onQuadrant, onCalendar, onToday, onNext7, onSearch, onRefresh, refreshing = false, onSettings, onShowRules }: Props) {
  const quadrantMode = active === 'quadrant'
  return (
    <aside className="activity-rail" aria-label="功能导航">
      <div className="activity-brand" aria-label="Doit"><span /></div>
      <nav className="activity-primary">
        <RailButton label="任务" active={active === 'tasks'} onClick={onTasks}><CheckSquare2 size={19} /></RailButton>
        <RailButton label="四象限" active={active === 'quadrant'} onClick={onQuadrant}><LayoutGrid size={19} /></RailButton>
        {quadrantMode && onToday && <RailButton label="今天" onClick={onToday}><CircleDot size={19} /></RailButton>}
        {quadrantMode && onNext7 && <RailButton label="最近 7 天" onClick={onNext7}><Clock3 size={19} /></RailButton>}
        <RailButton label="日历" active={active === 'calendar'} onClick={onCalendar}><CalendarDays size={19} /></RailButton>
        {quadrantMode && <RailButton label="搜索" onClick={onSearch}><Search size={19} /></RailButton>}
      </nav>
      <div className="activity-secondary">
        {!quadrantMode && <RailButton label="搜索" onClick={onSearch}><Search size={19} /></RailButton>}
        {quadrantMode && onRefresh && <RailButton label="刷新四象限" onClick={onRefresh} disabled={refreshing} busy={refreshing}><RefreshCw className={refreshing ? 'spinning' : ''} size={19} /></RailButton>}
        <RailButton label="设置" onClick={onSettings}><Settings size={19} /></RailButton>
        {quadrantMode && onShowRules && <RailButton label="四象限规则说明" onClick={(event) => onShowRules(event.currentTarget)}><CircleHelp size={19} /></RailButton>}
      </div>
    </aside>
  )
}

function RailButton({ label, active = false, disabled = false, busy = false, onClick, children }: { label: string; active?: boolean; disabled?: boolean; busy?: boolean; onClick: React.MouseEventHandler<HTMLButtonElement>; children: React.ReactNode }) {
  return (
    <button className={`activity-button${active ? ' active' : ''}`} onClick={onClick} disabled={disabled} aria-busy={busy || undefined} aria-label={label} aria-current={active ? 'page' : undefined} title={label}>
      {children}
    </button>
  )
}
