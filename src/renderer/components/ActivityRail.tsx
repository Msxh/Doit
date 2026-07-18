import { CalendarDays, CheckSquare2, CircleDot, CircleHelp, Clock3, Crown, LayoutGrid, RefreshCw, Search, UserRound } from 'lucide-react'
import type { FeatureSettingsDTO } from '../../shared/types'

export type ActivityModule = 'tasks' | 'quadrant' | 'focus' | 'habits' | 'calendar'

interface Props {
  active: ActivityModule
  onTasks: () => void
  onQuadrant: () => void
  onCalendar: () => void
  onFocus?: () => void
  onHabits?: () => void
  onToday?: () => void
  onNext7?: () => void
  onSearch: () => void
  onRefresh?: () => void
  refreshing?: boolean
  onSettings: () => void
  onShowRules?: (trigger: HTMLElement) => void
  features?: FeatureSettingsDTO
}

export default function ActivityRail({ active, onTasks, onQuadrant, onCalendar, onFocus = () => undefined, onHabits = () => undefined, onToday, onNext7, onSearch, onRefresh, refreshing = false, onSettings, onShowRules, features = { quadrant: true, calendar: true, focus: true, habits: true, search: true } }: Props) {
  const quadrantMode = active === 'quadrant'
  return (
    <aside className="activity-rail" aria-label="功能导航">
      <button className="activity-brand" onClick={() => onSettings()} aria-label="账户与设置" title="账户与设置">
        <UserRound size={22} strokeWidth={1.7} />
        <span className="activity-premium" aria-hidden="true"><Crown size={8} strokeWidth={2.2} /></span>
      </button>
      <nav className="activity-primary">
        <RailButton label="任务" module="tasks" active={active === 'tasks'} onClick={onTasks}><CheckSquare2 size={19} /></RailButton>
        {features.quadrant && <RailButton label="四象限" module="quadrant" active={active === 'quadrant'} onClick={onQuadrant}><LayoutGrid size={19} /></RailButton>}
        {features.focus && <RailButton label="专注" module="focus" active={active === 'focus'} onClick={onFocus}><CircleDot size={19} /></RailButton>}
        {features.habits && <RailButton label="习惯" module="habits" active={active === 'habits'} onClick={onHabits}><Clock3 size={19} /></RailButton>}
        {features.calendar && <RailButton label="日历" module="calendar" active={active === 'calendar'} onClick={onCalendar}><CalendarDays size={19} /></RailButton>}
        {features.search && <RailButton label="搜索" onClick={onSearch}><Search size={19} /></RailButton>}
      </nav>
      <div className="activity-secondary">
        {quadrantMode && onRefresh && <RailButton label="刷新四象限" onClick={onRefresh} disabled={refreshing} busy={refreshing}><RefreshCw className={refreshing ? 'spinning' : ''} size={19} /></RailButton>}
        {quadrantMode && onShowRules && <RailButton label="编辑四象限规则" onClick={(event) => onShowRules(event.currentTarget)}><CircleHelp size={19} /></RailButton>}
      </div>
    </aside>
  )
}

function RailButton({ label, module, active = false, disabled = false, busy = false, onClick, children }: { label: string; module?: ActivityModule; active?: boolean; disabled?: boolean; busy?: boolean; onClick: React.MouseEventHandler<HTMLButtonElement>; children: React.ReactNode }) {
  return (
    <button className={`activity-button${active ? ' active' : ''}${module ? ` activity-${module}` : ''}`} onClick={onClick} disabled={disabled} aria-busy={busy || undefined} aria-label={label} aria-current={active ? 'page' : undefined} title={label}>
      <span className="activity-button-icon">{children}</span>
    </button>
  )
}
