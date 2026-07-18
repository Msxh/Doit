import { CircleHelp, Crown, RefreshCw } from 'lucide-react'
import type { AppearanceAppIcon, FeatureSettingsDTO } from '../../shared/types'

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
  appIcon?: AppearanceAppIcon
}

export default function ActivityRail({ active, onTasks, onQuadrant, onCalendar, onFocus = () => undefined, onHabits = () => undefined, onToday, onNext7, onSearch, onRefresh, refreshing = false, onSettings, onShowRules, features = { quadrant: true, calendar: true, focus: true, habits: true, search: true }, appIcon = 'default' }: Props) {
  const quadrantMode = active === 'quadrant'
  return (
    <aside className="activity-rail" aria-label="功能导航">
      <button className="activity-brand" data-ticktick-app-icon={appIcon} onClick={() => onSettings()} aria-label="账户与设置" title="账户与设置">
        <TickTickProfileGlyph appIcon={appIcon} />
        <span className="activity-premium" aria-hidden="true"><Crown size={8} strokeWidth={2.2} /></span>
      </button>
      <nav className="activity-primary">
        <RailButton label="任务" module="tasks" active={active === 'tasks'} onClick={onTasks}><TickTickRailGlyph name="task" /></RailButton>
        {features.quadrant && <RailButton label="四象限" module="quadrant" active={active === 'quadrant'} onClick={onQuadrant}><TickTickRailGlyph name="quadrant" /></RailButton>}
        {features.focus && <RailButton label="专注" module="focus" active={active === 'focus'} onClick={onFocus}><TickTickRailGlyph name="focus" /></RailButton>}
        {features.habits && <RailButton label="习惯" module="habits" active={active === 'habits'} onClick={onHabits}><TickTickRailGlyph name="habit" /></RailButton>}
        {features.calendar && <RailButton label="日历" module="calendar" active={active === 'calendar'} onClick={onCalendar}><TickTickRailGlyph name="calendar" /></RailButton>}
        {features.search && <RailButton label="搜索" onClick={onSearch}><TickTickRailGlyph name="search" /></RailButton>}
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

function TickTickRailGlyph({ name }: { name: 'task' | 'quadrant' | 'focus' | 'habit' | 'calendar' | 'search' }) {
  const glyph = { 'data-ticktick-glyph': name, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true }
  if (name === 'task') return <svg {...glyph}><rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" /><path d="m7.1 12.3 3.1 3.1 6.7-7" stroke="var(--activity-task-check, var(--activity-rail-background))" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" /></svg>
  if (name === 'quadrant') return <svg {...glyph}><circle cx="6.7" cy="6.7" r="3.6" fill="currentColor" /><circle cx="17.3" cy="6.7" r="3.6" fill="currentColor" /><circle cx="6.7" cy="17.3" r="3.6" fill="currentColor" /><circle cx="17.3" cy="17.3" r="3.6" fill="currentColor" /></svg>
  if (name === 'focus') return <svg {...glyph} stroke="currentColor" strokeWidth="2.25"><circle cx="12" cy="12" r="8.35" /><circle cx="12" cy="12" r="2.15" fill="var(--activity-rail-background)" stroke="none" /></svg>
  if (name === 'habit') return <svg {...glyph}><circle cx="12" cy="12" r="9" fill="currentColor" /><path d="M12 6.9v5.55l3.8 2.15" stroke="var(--activity-rail-background)" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" /></svg>
  if (name === 'calendar') return <svg {...glyph}><rect x="2.5" y="3.7" width="19" height="18" rx="4" fill="currentColor" /><path d="M2.5 9.1h19" stroke="var(--activity-rail-background)" strokeWidth="1.65" /><path d="M7.1 2.8v3.3M16.9 2.8v3.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="8.1" cy="14.1" r="1.1" fill="var(--activity-rail-background)" /><circle cx="15.9" cy="14.1" r="1.1" fill="var(--activity-rail-background)" /><circle cx="8.1" cy="18.1" r="1.1" fill="var(--activity-rail-background)" /><circle cx="15.9" cy="18.1" r="1.1" fill="var(--activity-rail-background)" /></svg>
  return <svg {...glyph} stroke="currentColor" strokeWidth="2.35" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.8" /><path d="m15.5 15.5 5 5" /></svg>
}

function TickTickProfileGlyph({ appIcon }: { appIcon: AppearanceAppIcon }) {
  if (appIcon !== 'default') {
    const fills: Record<Exclude<AppearanceAppIcon, 'default'>, string> = { rose: '#d85f73', sky: '#557af4', mint: '#36c5aa', amber: '#edaa50', purple: '#9476d3', navy: '#354a78', night: '#273142' }
    return <svg data-ticktick-glyph="account-avatar" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="8" fill={fills[appIcon]} /><path d="M8.4 17.2 13.5 22l12-12" fill="none" stroke="#fff" strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="25.7" cy="8.3" r="3" fill="rgb(255 255 255 / 42%)" /></svg>
  }
  return (
    <svg data-ticktick-glyph="account-avatar" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="8" fill="#d85f73" />
      <path d="M0 24c4.6-2.8 9-3.3 13.2-1.7 4.4 1.7 8.1 1.4 11.2-.9 3.1-2.3 6.3-2.5 9.6-.6V34H0Z" fill="#6d3d55" />
      <path d="M7.1 15.5c0-5.2 3.2-9 8.3-9 5.2 0 8.1 3.5 8.1 8.8 0 2.5-.9 4.5-2.1 5.8H9.1c-1.3-1.5-2-3.4-2-5.6Z" fill="#592f45" />
      <circle cx="15.3" cy="15.2" r="5.4" fill="#ffd7c6" />
      <path d="M9.9 15c.3-4.7 2.3-7.3 5.6-7.3 3.7 0 5.5 2.7 5.5 7.1-2.1-1.8-4.5-2.6-7-2.5-1.5.1-2.9 1-4.1 2.7Z" fill="#48283d" />
      <path d="M12.1 21.2c1.2 1 5.3 1 6.6 0l3.5 5.2H8.7Z" fill="#f1b7a6" />
      <path d="M7.2 31c.9-4.2 3.7-6.6 8.1-6.6 4.5 0 7.5 2.4 8.3 6.6Z" fill="#8ca4d6" />
    </svg>
  )
}
