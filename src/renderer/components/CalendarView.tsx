import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import zhCnLocale from '@fullcalendar/core/locales/zh-cn'
import { Flag, X } from 'lucide-react'
import { PRIORITY_META } from '../../shared/priority'
import type { CreateTaskInput, Priority, UpdateTaskOccurrenceInput } from '../../shared/types'
import { unwrap } from '../api'
import { calendarEventStyle, calendarEventTime } from '../calendarEvents'
import { calendarRange, calendarTitle, createDraftFromSelection, FULL_CALENDAR_VIEW, localDateKey, moveCalendarAnchor, type CalendarCreateDraft, type CalendarViewId } from '../calendarDates'
import { calendarSecondaryLabel } from '../calendarLunar'
import CalendarAgendaView from './CalendarAgendaView'
import CalendarQuickCreate from './CalendarQuickCreate'
import CalendarToolbar from './CalendarToolbar'
import CalendarViewDock from './CalendarViewDock'
import CalendarYearView from './CalendarYearView'

interface PendingChange {
  input: Omit<UpdateTaskOccurrenceInput, 'scope'>
  revert: () => void
}

interface CalendarViewProps {
  onSelectTask: (taskId: string) => void
  onCreateTask: (input: CreateTaskInput) => Promise<void>
  onError: (message: string) => void
  weekStartsOn: 0 | 1
  onModalOpenChange?: (open: boolean) => void
}

const CALENDAR_UPDATE_ERROR = '日历更新失败，请重试'

export default function CalendarView({ onSelectTask, onCreateTask, onError, weekStartsOn, onModalOpenChange }: CalendarViewProps) {
  const queryClient = useQueryClient()
  const [activeView, setActiveView] = useState<CalendarViewId>('month')
  const [anchorDate, setAnchorDate] = useState(() => new Date())
  const [range, setRange] = useState(() => calendarRange('month', new Date(), weekStartsOn))
  const [showLunar, setShowLunar] = useState(true)
  const [pending, setPending] = useState<PendingChange | null>(null)
  const [draft, setDraft] = useState<CalendarCreateDraft | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const pendingDialogRef = useRef<HTMLDivElement>(null)
  const pendingCloseRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setRange(calendarRange(activeView, anchorDate, weekStartsOn))
  }, [activeView, anchorDate, weekStartsOn])

  useEffect(() => { onModalOpenChange?.(Boolean(draft || pending)) }, [draft, pending, onModalOpenChange])
  useEffect(() => () => onModalOpenChange?.(false), [onModalOpenChange])
  useEffect(() => {
    if (!pending) return
    const frame = requestAnimationFrame(() => pendingCloseRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [pending])

  const rangeStart = range.start.toISOString()
  const rangeEnd = range.end.toISOString()
  const calendarQuery = useQuery({
    queryKey: ['calendar', rangeStart, rangeEnd],
    queryFn: async () => unwrap(await window.doit.calendar.range(rangeStart, rangeEnd))
  })
  const items = calendarQuery.data ?? []

  const events = useMemo(() => items.map((item) => ({
    id: item.id,
    title: item.title,
    start: item.start,
    end: item.end ?? undefined,
    allDay: item.allDay,
    editable: !item.completed,
    classNames: [`calendar-priority-${item.priority}`, item.completed ? 'calendar-completed' : ''].filter(Boolean),
    extendedProps: {
      taskId: item.taskId,
      occurrenceKey: item.occurrenceKey,
      completed: item.completed,
      priority: item.priority,
      listColor: item.listColor,
      timeLabel: calendarEventTime(item)
    }
  })), [items])

  const updateVisibleRange = (start: Date, end: Date) => {
    setRange((current) => current.start.getTime() === start.getTime() && current.end.getTime() === end.getTime() ? current : { start, end })
  }

  const commit = async (scope: 'occurrence' | 'series') => {
    if (!pending) return
    try {
      unwrap(await window.doit.calendar.updateOccurrence({ ...pending.input, scope }))
      await queryClient.invalidateQueries({ queryKey: ['calendar'] })
    } catch {
      pending.revert()
      onError(CALENDAR_UPDATE_ERROR)
    } finally {
      setPending(null)
    }
  }

  const cancelPending = () => {
    pending?.revert()
    setPending(null)
  }

  const requestChange = async (info: any) => {
    const event = info.event
    const input = {
      taskId: String(event.extendedProps.taskId),
      occurrenceKey: event.extendedProps.occurrenceKey as string | null,
      startAt: event.start?.toISOString() ?? new Date().toISOString(),
      dueAt: event.end?.toISOString() ?? null,
      allDay: Boolean(event.allDay),
      localDate: event.allDay && event.start ? localDateKey(event.start) : null
    }
    if (input.occurrenceKey) {
      setPending({ input, revert: info.revert })
      return
    }
    try {
      unwrap(await window.doit.calendar.updateOccurrence({ ...input, scope: 'series' }))
      await queryClient.invalidateQueries({ queryKey: ['calendar'] })
    } catch {
      info.revert()
      onError(CALENDAR_UPDATE_ERROR)
    }
  }

  const rememberFocus = (source: HTMLElement | null) => {
    returnFocusRef.current = source ?? document.querySelector<HTMLElement>('#calendar-title')
  }

  const openDraft = (nextDraft: CalendarCreateDraft, source: HTMLElement | null) => {
    rememberFocus(source)
    setDraft(nextDraft)
  }

  const cancelDraft = () => {
    setDraft(null)
    const source = returnFocusRef.current
    requestAnimationFrame(() => {
      if (source?.isConnected) source.focus()
      else document.querySelector<HTMLElement>('#calendar-title')?.focus()
    })
  }

  const createTask = async (input: CreateTaskInput) => {
    await onCreateTask(input)
    setDraft(null)
  }

  const trapPendingFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelPending(); return }
    if (event.key !== 'Tab') return
    const focusable = [...(pendingDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex]:not([tabindex="-1"])') ?? [])]
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  const selectView = (view: CalendarViewId) => setActiveView(view)
  const selectMonth = (date: Date) => { setAnchorDate(date); setActiveView('month') }
  const selectDate = (date: Date) => { setAnchorDate(date); setActiveView('day') }
  const fullCalendarView = FULL_CALENDAR_VIEW[activeView]
  const renderEventContent = (info: any) => {
    const priority = (info.event.extendedProps.priority ?? 'none') as Priority
    return (
      <span className="calendar-event-content">
        <span className="calendar-event-check" aria-hidden="true">{info.event.extendedProps.completed ? '✓' : ''}</span>
        <Flag className={`priority-indicator priority-${priority}`} size={12} aria-label={PRIORITY_META[priority].label} />
        <span className="calendar-event-copy"><strong>{info.event.title}</strong>{info.timeText && <small>{info.timeText}</small>}</span>
      </span>
    )
  }

  const content = () => {
    if (calendarQuery.isLoading) return <div className="calendar-loading" aria-label="正在加载日历"><span /><span /><span /></div>
    if (calendarQuery.isError) return <div className="calendar-error"><strong>日历加载失败</strong><span>请检查数据后重试。</span><button className="secondary-button" type="button" onClick={() => calendarQuery.refetch()}>重试</button></div>
    if (activeView === 'year') return <CalendarYearView year={anchorDate.getFullYear()} items={items} showLunar={showLunar} weekStartsOn={weekStartsOn} onSelectMonth={selectMonth} onSelectDate={selectDate} />
    if (activeView === 'agenda') return <CalendarAgendaView items={items} showLunar={showLunar} onSelectTask={onSelectTask} />
    if (!fullCalendarView) return null

    return (
      <FullCalendar
        key={`${activeView}:${localDateKey(anchorDate)}`}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        locale={zhCnLocale}
        initialView={fullCalendarView}
        initialDate={anchorDate}
        views={{
          threeDay: { type: 'timeGrid', duration: { days: 3 } },
          twoWeek: { type: 'dayGrid', duration: { weeks: 2 } }
        }}
        headerToolbar={false}
        height="100%"
        firstDay={weekStartsOn}
        fixedWeekCount={false}
        nowIndicator
        editable
        selectable
        selectMirror
        dayMaxEvents={5}
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        events={events}
        datesSet={(info) => updateVisibleRange(info.start, info.end)}
        dateClick={(info) => {
          const source = info.dayEl as HTMLElement
          if (!source.hasAttribute('tabindex')) source.tabIndex = -1
          openDraft(createDraftFromSelection(info.date, null, info.allDay), source)
        }}
        select={(info) => {
          const target = info.jsEvent?.target instanceof HTMLElement ? info.jsEvent.target.closest<HTMLElement>('button, a, [tabindex]') : null
          openDraft(createDraftFromSelection(info.start, info.end, info.allDay), target)
        }}
        eventClick={(info) => onSelectTask(String(info.event.extendedProps.taskId))}
        eventDrop={requestChange}
        eventResize={requestChange}
        dayCellContent={(info) => (
          <span className="calendar-day-label">
            <span className="calendar-day-number">{info.date.getDate()}</span>
            {showLunar && <small>{calendarSecondaryLabel(info.date)}</small>}
          </span>
        )}
        dayHeaderContent={(info) => activeView === 'month' || activeView === 'twoWeek' ? (
          <span>{new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(info.date)}</span>
        ) : (
          <span className="calendar-column-heading">
            <small>{new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(info.date)}</small>
            <strong>{info.date.getDate()}</strong>
            {showLunar && <em>{calendarSecondaryLabel(info.date)}</em>}
          </span>
        )}
        eventDidMount={(info) => {
          const style = calendarEventStyle(String(info.event.extendedProps.listColor))
          for (const [property, value] of Object.entries(style)) info.el.style.setProperty(property, String(value))
        }}
        eventContent={renderEventContent}
      />
    )
  }

  return (
    <section className="calendar-view" aria-labelledby="calendar-title">
      <CalendarToolbar
        title={calendarTitle(activeView, anchorDate)}
        activeView={activeView}
        showLunar={showLunar}
        onAdd={(trigger) => openDraft({ allDay: true, localDate: localDateKey(anchorDate), startAt: null, dueAt: null }, trigger)}
        onChangeView={selectView}
        onPrevious={() => setAnchorDate((date) => moveCalendarAnchor(activeView, date, -1))}
        onToday={() => setAnchorDate(new Date())}
        onNext={() => setAnchorDate((date) => moveCalendarAnchor(activeView, date, 1))}
        onToggleLunar={() => setShowLunar((visible) => !visible)}
        onRefresh={() => { void calendarQuery.refetch() }}
      />
      <div className={`calendar-content calendar-content-${activeView}`}>{content()}</div>
      <CalendarViewDock activeView={activeView} onChange={selectView} />
      {draft && <CalendarQuickCreate draft={draft} onSubmit={createTask} onCancel={cancelDraft} />}
      {pending && (
        <div className="modal-layer" role="presentation">
          <div ref={pendingDialogRef} className="modal compact-modal" role="dialog" aria-modal="true" aria-labelledby="series-dialog-title" onKeyDown={trapPendingFocus}>
            <button ref={pendingCloseRef} className="modal-close" type="button" onClick={cancelPending} aria-label="取消"><X size={18} /></button>
            <h2 id="series-dialog-title">修改重复任务</h2><p>这次时间调整应用到哪里？</p>
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => { void commit('occurrence') }}>仅本次</button><button className="primary-button" type="button" onClick={() => { void commit('series') }}>整个系列</button></div>
          </div>
        </div>
      )}
    </section>
  )
}
