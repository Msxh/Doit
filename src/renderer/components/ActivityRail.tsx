import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DraggableAttributes, type DraggableSyntheticListeners } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CircleHelp, Crown, RefreshCw } from 'lucide-react'
import type { CSSProperties, MouseEventHandler, ReactNode } from 'react'
import {
  DEFAULT_ACTIVITY_RAIL_ORDER,
  normalizeActivityRailOrder,
  type ActivityRailItem,
  type AppearanceAppIcon,
  type FeatureSettingsDTO,
  type ProfileSettingsDTO
} from '../../shared/types'
import ProfileAvatar from './ProfileAvatar'

export type ActivityModule = Exclude<ActivityRailItem, 'search'>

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
  onOrderChange?: (order: ActivityRailItem[]) => void | Promise<void>
  sortingDisabled?: boolean
  features?: FeatureSettingsDTO
  appIcon?: AppearanceAppIcon
  profile?: ProfileSettingsDTO
}

const DEFAULT_FEATURES: FeatureSettingsDTO = {
  quadrant: true,
  calendar: true,
  focus: true,
  habits: true,
  search: true,
  order: [...DEFAULT_ACTIVITY_RAIL_ORDER]
}

export function reorderVisibleActivityRailItems(order: unknown, visibleItems: ActivityRailItem[], active: ActivityRailItem, over: ActivityRailItem): ActivityRailItem[] {
  const normalized = normalizeActivityRailOrder(order)
  const oldIndex = visibleItems.indexOf(active)
  const newIndex = visibleItems.indexOf(over)
  if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return normalized
  const reorderedVisible = arrayMove(visibleItems, oldIndex, newIndex)
  const visibleSet = new Set(visibleItems)
  let visibleIndex = 0
  return normalized.map((item) => visibleSet.has(item) ? reorderedVisible[visibleIndex++] : item)
}

export default function ActivityRail({
  active,
  onTasks,
  onQuadrant,
  onCalendar,
  onFocus = () => undefined,
  onHabits = () => undefined,
  onSearch,
  onRefresh,
  refreshing = false,
  onSettings,
  onShowRules,
  onOrderChange,
  sortingDisabled = false,
  features = DEFAULT_FEATURES,
  appIcon = 'default',
  profile
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const quadrantMode = active === 'quadrant'
  const profileLabel = profile?.nickname.trim() ? `${profile.nickname.trim()} · 个人信息` : '个人信息'
  const order = normalizeActivityRailOrder(features.order)
  const visibleItems = order.filter((item) => item === 'tasks' || features[item])
  const buttons: Record<ActivityRailItem, { label: string; module?: ActivityModule; active: boolean; onClick: () => void; glyph: ReactNode }> = {
    tasks: { label: '任务', module: 'tasks', active: active === 'tasks', onClick: onTasks, glyph: <TickTickRailGlyph name="task" /> },
    quadrant: { label: '四象限', module: 'quadrant', active: active === 'quadrant', onClick: onQuadrant, glyph: <TickTickRailGlyph name="quadrant" /> },
    focus: { label: '专注', module: 'focus', active: active === 'focus', onClick: onFocus, glyph: <TickTickRailGlyph name="focus" /> },
    habits: { label: '习惯', module: 'habits', active: active === 'habits', onClick: onHabits, glyph: <TickTickRailGlyph name="habit" /> },
    calendar: { label: '日历', module: 'calendar', active: active === 'calendar', onClick: onCalendar, glyph: <TickTickRailGlyph name="calendar" /> },
    search: { label: '搜索', active: false, onClick: onSearch, glyph: <TickTickRailGlyph name="search" /> }
  }

  const handleDragEnd = ({ active: dragged, over }: DragEndEvent) => {
    if (sortingDisabled || !over || dragged.id === over.id) return
    const nextOrder = reorderVisibleActivityRailItems(order, visibleItems, dragged.id as ActivityRailItem, over.id as ActivityRailItem)
    void onOrderChange?.(nextOrder)
  }

  return (
    <aside className="activity-rail" aria-label="功能导航">
      <button className="activity-brand" data-ticktick-app-icon={appIcon} onClick={() => onSettings()} aria-label={profileLabel} title={profileLabel}>
        <ProfileAvatar assetId={profile?.avatarAssetId} />
        <span className="activity-premium" aria-hidden="true"><Crown size={8} strokeWidth={2.2} /></span>
      </button>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={visibleItems} strategy={verticalListSortingStrategy}>
          <nav className="activity-primary">
            {visibleItems.map((item) => <SortableRailButton key={item} id={item} disabled={sortingDisabled} {...buttons[item]} />)}
          </nav>
        </SortableContext>
      </DndContext>
      <div className="activity-secondary">
        {quadrantMode && onRefresh && <RailButton label="刷新四象限" onClick={onRefresh} disabled={refreshing} busy={refreshing}><RefreshCw className={refreshing ? 'spinning' : ''} size={19} /></RailButton>}
        {quadrantMode && onShowRules && <RailButton label="编辑四象限规则" onClick={(event) => onShowRules(event.currentTarget)}><CircleHelp size={19} /></RailButton>}
      </div>
    </aside>
  )
}

interface RailButtonProps {
  label: string
  module?: ActivityModule
  active?: boolean
  disabled?: boolean
  busy?: boolean
  onClick: MouseEventHandler<HTMLButtonElement>
  children: ReactNode
  buttonRef?: (node: HTMLButtonElement | null) => void
  className?: string
  style?: CSSProperties
  dragAttributes?: DraggableAttributes
  dragListeners?: DraggableSyntheticListeners
}

function SortableRailButton({ id, disabled, glyph, ...button }: { id: ActivityRailItem; disabled: boolean; glyph: ReactNode; label: string; module?: ActivityModule; active: boolean; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  return (
    <RailButton
      {...button}
      buttonRef={setNodeRef}
      className={`activity-sortable${isDragging ? ' dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      dragAttributes={attributes}
      dragListeners={listeners}
    >
      {glyph}
    </RailButton>
  )
}

function RailButton({ label, module, active = false, disabled = false, busy = false, onClick, children, buttonRef, className = '', style, dragAttributes, dragListeners }: RailButtonProps) {
  return (
    <button
      ref={buttonRef}
      className={`activity-button${active ? ' active' : ''}${module ? ` activity-${module}` : ''}${className ? ` ${className}` : ''}`}
      style={style}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      title={label}
      {...dragAttributes}
      {...dragListeners}
    >
      <span className="activity-button-icon">{children}</span>
    </button>
  )
}

function TickTickRailGlyph({ name }: { name: 'task' | 'quadrant' | 'focus' | 'habit' | 'calendar' | 'search' }) {
  const glyph = { 'data-ticktick-glyph': name, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true }
  if (name === 'task') return <svg {...glyph}><rect x="2" y="2" width="20" height="20" rx="5" fill="var(--task-glyph-fill, currentColor)" /><path d="m7.1 12.3 3.1 3.1 6.7-7" stroke="var(--task-glyph-check, #fff)" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" /></svg>
  if (name === 'quadrant') return <svg {...glyph} stroke="currentColor" strokeWidth="2.1"><rect x="3" y="3" width="7" height="7" rx="1.2" /><rect x="14" y="3" width="7" height="7" rx="1.2" /><rect x="3" y="14" width="7" height="7" rx="1.2" /><rect x="14" y="14" width="7" height="7" rx="1.2" /></svg>
  if (name === 'focus') return <svg {...glyph} stroke="currentColor" strokeWidth="2.25"><circle cx="12" cy="12" r="8.35" /><circle cx="12" cy="12" r="2.15" fill="var(--activity-rail-background)" stroke="none" /></svg>
  if (name === 'habit') return <svg {...glyph}><path d="M12 2.7a8.7 8.7 0 0 0-8.7 8.7c0 4.15 2.9 7.62 6.78 8.49L12 22l1.92-2.11a8.71 8.71 0 0 0 6.78-8.49A8.7 8.7 0 0 0 12 2.7Z" fill="currentColor" /><path d="M12 7.25v4.55l3 1.85" fill="none" stroke="var(--activity-rail-background)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
  if (name === 'calendar') return <svg {...glyph}><rect x="2.5" y="3.7" width="19" height="18" rx="4" fill="currentColor" /><path d="M2.5 9.1h19" stroke="var(--activity-rail-background)" strokeWidth="1.65" /><path d="M7.1 2.8v3.3M16.9 2.8v3.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="8.1" cy="14.1" r="1.1" fill="var(--activity-rail-background)" /><circle cx="15.9" cy="14.1" r="1.1" fill="var(--activity-rail-background)" /><circle cx="8.1" cy="18.1" r="1.1" fill="var(--activity-rail-background)" /><circle cx="15.9" cy="18.1" r="1.1" fill="var(--activity-rail-background)" /></svg>
  return <svg {...glyph} stroke="currentColor" strokeWidth="2.35" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.8" /><path d="m15.5 15.5 5 5" /></svg>
}
