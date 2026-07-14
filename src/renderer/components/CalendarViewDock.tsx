import { useRef } from 'react'
import { CALENDAR_VIEWS, type CalendarViewId } from '../calendarDates'

interface CalendarViewDockProps {
  activeView: CalendarViewId
  onChange: (view: CalendarViewId) => void
}

export default function CalendarViewDock({ activeView, onChange }: CalendarViewDockProps) {
  const tabs = useRef<Array<HTMLButtonElement | null>>([])

  const move = (index: number, event: React.KeyboardEvent<HTMLButtonElement>) => {
    let next = index
    if (event.key === 'ArrowLeft') next = (index - 1 + CALENDAR_VIEWS.length) % CALENDAR_VIEWS.length
    else if (event.key === 'ArrowRight') next = (index + 1) % CALENDAR_VIEWS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = CALENDAR_VIEWS.length - 1
    else return
    event.preventDefault()
    onChange(CALENDAR_VIEWS[next].id)
    requestAnimationFrame(() => tabs.current[next]?.focus())
  }

  return (
    <div className="calendar-dock-zone">
      <div className="calendar-view-dock" role="tablist" aria-label="日历视图">
        {CALENDAR_VIEWS.map((view, index) => (
          <button
            key={view.id}
            ref={(node) => { tabs.current[index] = node }}
            type="button"
            role="tab"
            aria-selected={activeView === view.id}
            tabIndex={activeView === view.id ? 0 : -1}
            className={activeView === view.id ? 'active' : ''}
            onClick={() => onChange(view.id)}
            onKeyDown={(event) => move(index, event)}
          >
            {view.label}
          </button>
        ))}
      </div>
    </div>
  )
}
