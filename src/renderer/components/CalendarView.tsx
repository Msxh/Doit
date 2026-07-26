import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin, { Draggable } from '@fullcalendar/interaction'
import zhCnLocale from '@fullcalendar/core/locales/zh-cn'
import { X } from 'lucide-react'
import { PRIORITY_META } from '../../shared/priority'
import type { CalendarColorMode, CalendarContentStyle, CalendarEntryDTO, CalendarHabitColorMode, CalendarItemDTO, CreateTaskInput, ListDTO, Priority, SettingsPatchDTO, TagDTO, TaskDTO, TimeFormat, UpdateTaskOccurrenceInput } from '../../shared/types'
import { unwrap } from '../api'
import { listAllTasks } from '../taskPages'
import { buildAllDayPatch } from '../taskDates'
import { calendarEntryColor, calendarEventStyle, calendarEventTime } from '../calendarEvents'
import { CALENDAR_VIEWS, calendarRange, calendarTitle, createDraftFromSelection, FULL_CALENDAR_VIEW, localDateKey, moveCalendarAnchor, type CalendarCreateDraft, type CalendarViewId } from '../calendarDates'
import { calendarSecondaryLabel, chinaHolidayStatus } from '../calendarLunar'
import CalendarAgendaView from './CalendarAgendaView'
import CalendarArrangePanel from './CalendarArrangePanel'
import CalendarEntryTypeIcon from './CalendarEntryTypeIcon'
import CalendarQuickCreate from './CalendarQuickCreate'
import CalendarSidePanel from './CalendarSidePanel'
import CalendarToolbar from './CalendarToolbar'
import CalendarViewDock from './CalendarViewDock'
import CalendarYearView from './CalendarYearView'

interface PendingChange {
  input: Omit<UpdateTaskOccurrenceInput, 'scope'>
  revert: () => void
}

function CalendarDayLabel({ date, showLunar, showHolidays }: { date: Date; showLunar: boolean; showHolidays: boolean }) {
  const holidayStatus = showHolidays ? chinaHolidayStatus(date) : null
  const secondary = calendarSecondaryLabel(date, { showLunar, showHolidays })
  return <span className="calendar-day-label"><span className="calendar-day-number">{date.getDate()}</span>{holidayStatus && <i className={`calendar-holiday-status ${holidayStatus}`}>{holidayStatus === 'rest' ? '休' : '班'}</i>}{secondary && <small>{secondary}</small>}</span>
}

interface CalendarTaskSelection {
  key: string
  taskId: string
  occurrenceKey: string | null
  startAt: string
  dueAt: string | null
  allDay: boolean
  localDate: string | null
}

interface CalendarViewProps {
  onSelectTask: (taskId: string) => void
  onCreateTask: (input: CreateTaskInput) => Promise<void>
  onError: (message: string) => void
  weekStartsOn: 0 | 1
  lists: ListDTO[]
  tags?: TagDTO[]
  timeFormat?: TimeFormat
  initialShowLunar?: boolean
  initialShowHolidays?: boolean
  showWeekNumbers?: boolean
  onShowLunarChange?: (visible: boolean) => Promise<void>
  onShowHolidaysChange?: (visible: boolean) => Promise<void>
  calendarSettings?: Partial<CalendarDisplaySettings>
  onCalendarSettingsChange?: (patch: Pick<SettingsPatchDTO, keyof CalendarDisplaySettings>) => Promise<void>
  onModalOpenChange?: (open: boolean) => void
  onOpenCalendarSubscriptions?: () => void
  navigationPaneWidth?: number
  onNavigationPaneWidthChange?: (width: number) => void
}

const CALENDAR_UPDATE_ERROR = '日历更新失败，请重试'

interface CalendarDisplaySettings {
  calendarColorMode: CalendarColorMode
  calendarContentStyle: CalendarContentStyle
  calendarHabitColorMode: CalendarHabitColorMode
  calendarHabitFixedColor: string
  calendarShowWeekends: boolean
  calendarShowCompleted: boolean
  calendarShowRepeating: boolean
  calendarShowHabits: boolean
  calendarShowFocusRecords: boolean
  calendarShowHeatmap: boolean
  calendarShowTypeIcons: boolean
}

const DEFAULT_CALENDAR_DISPLAY_SETTINGS: CalendarDisplaySettings = {
  calendarColorMode: 'theme', calendarContentStyle: 'modern', calendarHabitColorMode: 'theme', calendarHabitFixedColor: '#E58910', calendarShowWeekends: true,
  calendarShowCompleted: true, calendarShowRepeating: true, calendarShowHabits: true, calendarShowFocusRecords: true, calendarShowHeatmap: true, calendarShowTypeIcons: true
}

const CALENDAR_VIEW_STORAGE_KEY = 'doit.calendar.active-view'

function restoredCalendarView(): CalendarViewId {
  try {
    const value = window.localStorage.getItem(CALENDAR_VIEW_STORAGE_KEY)
    return CALENDAR_VIEWS.some((view) => view.id === value) ? value as CalendarViewId : 'month'
  } catch {
    return 'month'
  }
}

function persistCalendarView(view: CalendarViewId) {
  try {
    window.localStorage.setItem(CALENDAR_VIEW_STORAGE_KEY, view)
  } catch {
    // Private-window policies can deny local storage; the current session still works.
  }
}

export default function CalendarView({ onSelectTask, onCreateTask, onError, weekStartsOn, lists, tags = [], timeFormat = 'system', initialShowLunar = true, initialShowHolidays = true, showWeekNumbers = false, onShowLunarChange, onShowHolidaysChange, calendarSettings, onCalendarSettingsChange, onModalOpenChange, onOpenCalendarSubscriptions, navigationPaneWidth, onNavigationPaneWidthChange }: CalendarViewProps) {
  const queryClient = useQueryClient()
  const initialCalendarView = useRef<CalendarViewId>(restoredCalendarView())
  const [activeView, setActiveView] = useState<CalendarViewId>(initialCalendarView.current)
  const [calendarNavigationOpen, setCalendarNavigationOpen] = useState(true)
  const [anchorDate, setAnchorDate] = useState(() => new Date())
  const [range, setRange] = useState(() => calendarRange(initialCalendarView.current, new Date(), weekStartsOn))
  const [showLunar, setShowLunar] = useState(initialShowLunar)
  const [showHolidays, setShowHolidays] = useState(initialShowHolidays)
  const [displaySettings, setDisplaySettings] = useState<CalendarDisplaySettings>(() => ({ ...DEFAULT_CALENDAR_DISPLAY_SETTINGS, ...calendarSettings }))
  const [arranging, setArranging] = useState(false)
  const [hiddenListIds, setHiddenListIds] = useState<Set<string>>(() => new Set())
  const [selectedListIds, setSelectedListIds] = useState<Set<string>>(() => new Set())
  const [selectedTagIds, setSelectedTagIds] = useState<Set<string>>(() => new Set())
  const [entryVisibility, setEntryVisibility] = useState({ tasks: true, habits: true, focus: true })
  const [pending, setPending] = useState<PendingChange | null>(null)
  const [draft, setDraft] = useState<CalendarCreateDraft | null>(null)
  const [selectedEvents, setSelectedEvents] = useState<Map<string, CalendarTaskSelection>>(() => new Map())
  const [eventMenu, setEventMenu] = useState<{ item: CalendarTaskSelection; x: number; y: number } | null>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const pendingDialogRef = useRef<HTMLDivElement>(null)
  const pendingCloseRef = useRef<HTMLButtonElement>(null)
  const arrangePanelRef = useRef<HTMLElement>(null)
  const eventMenuRef = useRef<HTMLDivElement>(null)
  const navigationPaneResizeStopRef = useRef<(() => void) | null>(null)
  const calendarNavigationWidth = navigationPaneWidth ?? 244

  const startNavigationPaneResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !onNavigationPaneWidthChange) return
    event.preventDefault()
    navigationPaneResizeStopRef.current?.()
    // Calendar content can take over a quick drag as the pointer crosses the
    // shared divider, so retain the pointer on the resizer itself.
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const startX = event.clientX
    const startWidth = calendarNavigationWidth
    const updateWidth = (clientX: number) => onNavigationPaneWidthChange(Math.round(Math.min(Math.max(startWidth + clientX - startX, 190), 420)))
    const onMove = (moveEvent: PointerEvent) => updateWidth(moveEvent.clientX)
    const stop = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', stop)
      document.removeEventListener('pointercancel', stop)
      navigationPaneResizeStopRef.current = null
    }
    navigationPaneResizeStopRef.current = stop
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', stop)
    document.addEventListener('pointercancel', stop)
  }

  const onNavigationPaneResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!onNavigationPaneWidthChange) return
    const step = event.shiftKey ? 48 : 12
    if (event.key === 'ArrowLeft') { event.preventDefault(); onNavigationPaneWidthChange(calendarNavigationWidth - step) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); onNavigationPaneWidthChange(calendarNavigationWidth + step) }
    else if (event.key === 'Home') { event.preventDefault(); onNavigationPaneWidthChange(190) }
    else if (event.key === 'End') { event.preventDefault(); onNavigationPaneWidthChange(420) }
  }

  const selectActiveView = (view: CalendarViewId) => {
    setActiveView(view)
    persistCalendarView(view)
  }

  useEffect(() => {
    setRange(calendarRange(activeView, anchorDate, weekStartsOn))
  }, [activeView, anchorDate, weekStartsOn])

  useEffect(() => { setShowLunar(initialShowLunar) }, [initialShowLunar])
  useEffect(() => { setShowHolidays(initialShowHolidays) }, [initialShowHolidays])
  useEffect(() => { setDisplaySettings({ ...DEFAULT_CALENDAR_DISPLAY_SETTINGS, ...calendarSettings }) }, [calendarSettings])

  useEffect(() => {
    const valid = new Set(lists.filter((list) => list.contentType !== 'note').map((list) => list.id))
    setHiddenListIds((current) => {
      const next = new Set([...current].filter((id) => valid.has(id)))
      return next.size === current.size ? current : next
    })
  }, [lists])

  useEffect(() => {
    const validLists = new Set(lists.filter((list) => list.contentType !== 'note').map((list) => list.id))
    const validTags = new Set(tags.map((tag) => tag.id))
    setSelectedListIds((current) => withoutUnknownIds(current, validLists))
    setSelectedTagIds((current) => withoutUnknownIds(current, validTags))
  }, [lists, tags])

  useEffect(() => { onModalOpenChange?.(Boolean(draft || pending)) }, [draft, pending, onModalOpenChange])
  useEffect(() => () => onModalOpenChange?.(false), [onModalOpenChange])
  useEffect(() => () => navigationPaneResizeStopRef.current?.(), [])
  useEffect(() => {
    if (!pending) return
    const frame = requestAnimationFrame(() => pendingCloseRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [pending])
  useEffect(() => {
    if (!eventMenu) return
    const frame = requestAnimationFrame(() => eventMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus())
    const close = () => setEventMenu(null)
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); returnFocusRef.current?.focus() } }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKeyDown)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', onKeyDown) }
  }, [eventMenu])

  const effectiveEntryVisibility = useMemo(() => ({
    ...entryVisibility,
    habits: entryVisibility.habits && displaySettings.calendarShowHabits,
    focus: entryVisibility.focus && displaySettings.calendarShowFocusRecords
  }), [displaySettings.calendarShowFocusRecords, displaySettings.calendarShowHabits, entryVisibility])
  const queryRanges = [range]
  const rangeKeys = queryRanges.map(({ start, end }) => [start.toISOString(), end.toISOString()] as const)
  const calendarQuery = useQuery({
    queryKey: ['calendar', rangeKeys, effectiveEntryVisibility],
    queryFn: async () => {
      const batches = await Promise.all(rangeKeys.map(async ([start, end]) => unwrap(await (typeof window.doit.calendar.entries === 'function'
        ? window.doit.calendar.entries(start, end, effectiveEntryVisibility)
        : window.doit.calendar.range(start, end)))))
      return [...new Map(batches.flat().map((entry) => [entry.id, entry])).values()]
    }
  })
  const unscheduledQuery = useQuery({
    queryKey: ['calendar-unscheduled'],
    queryFn: async () => listAllTasks({ scope: { kind: 'smart', view: 'all' }, includeCompleted: false, sort: 'manual' }),
    enabled: arranging
  })
  const hasSourceSelection = selectedListIds.size > 0 || selectedTagIds.size > 0
  const items = useMemo(() => (calendarQuery.data ?? [])
    .filter((item) => displaySettings.calendarShowCompleted || !('completed' in item && item.completed))
    .filter((item) => displaySettings.calendarShowRepeating || !isTaskEntry(item) || !item.occurrenceKey)
    .filter((item) => !isTaskEntry(item) || (
      !hiddenListIds.has(item.listId)
      && (!hasSourceSelection || selectedListIds.has(item.listId) || (item.tagIds ?? []).some((tagId) => selectedTagIds.has(tagId)))
    )), [calendarQuery.data, displaySettings.calendarShowCompleted, displaySettings.calendarShowRepeating, hasSourceSelection, hiddenListIds, selectedListIds, selectedTagIds])
  const unscheduledTasks = useMemo(() => (unscheduledQuery.data ?? []).filter((task: TaskDTO) => !task.startAt && !task.dueAt && !task.localDate && !hiddenListIds.has(task.listId)), [unscheduledQuery.data, hiddenListIds])

  useEffect(() => {
    if (!arranging || !arrangePanelRef.current) return
    const draggable = new Draggable(arrangePanelRef.current, {
      itemSelector: '.calendar-unscheduled-task',
      eventData: (element) => ({
        title: element.getAttribute('data-task-title') ?? '未命名任务',
        duration: '01:00',
        extendedProps: { taskId: element.getAttribute('data-task-id'), occurrenceKey: null, external: true }
      })
    })
    return () => draggable.destroy()
  }, [arranging, unscheduledTasks])

  const tagColors = useMemo(() => new Map(tags.map((tag) => [tag.id, tag.color])), [tags])
  const events = useMemo(() => items.map((item) => ({
    id: item.id,
    title: item.title,
    start: item.start,
    end: item.end ?? undefined,
    allDay: item.allDay,
    editable: isTaskEntry(item) && !item.completed,
    classNames: [isTaskEntry(item) ? 'calendar-task' : `calendar-${item.kind}`, isTaskEntry(item) ? `calendar-priority-${item.priority}` : '', 'completed' in item && item.completed ? 'calendar-completed' : '', isTaskEntry(item) && selectedEvents.has(`${item.taskId}:${item.occurrenceKey ?? 'series'}`) ? 'calendar-selected' : ''].filter(Boolean),
    extendedProps: {
      kind: item.kind ?? 'task',
      taskId: isTaskEntry(item) ? item.taskId : null,
      occurrenceKey: isTaskEntry(item) ? item.occurrenceKey : null,
      completed: 'completed' in item ? item.completed : false,
      priority: isTaskEntry(item) ? item.priority : 'none',
      listColor: isTaskEntry(item) ? item.listColor : item.color,
      displayColor: calendarEntryColor(item, displaySettings.calendarColorMode, tagColors, displaySettings.calendarHabitColorMode, displaySettings.calendarHabitFixedColor),
      parentPath: isTaskEntry(item) ? item.parentPath : [],
      timeLabel: calendarEventTime(item, timeFormat)
    }
  })), [displaySettings.calendarColorMode, displaySettings.calendarHabitColorMode, displaySettings.calendarHabitFixedColor, items, selectedEvents, tagColors, timeFormat])

  const updateVisibleRange = (start: Date, end: Date) => {
    setRange((current) => current.start.getTime() === start.getTime() && current.end.getTime() === end.getTime() ? current : { start, end })
  }

  const commit = async (scope: 'occurrence' | 'series') => {
    if (!pending) return
    try {
      unwrap(await window.doit.calendar.updateOccurrence({ ...pending.input, scope }))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['task-detail'] })
      ])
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
      occurrenceKey: (event.extendedProps.occurrenceKey as string | null | undefined) ?? null,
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['task-detail'] })
      ])
    } catch {
      info.revert()
      onError(CALENDAR_UPDATE_ERROR)
    }
  }

  const receiveExternalTask = async (info: any) => {
    const event = info.event
    const input: UpdateTaskOccurrenceInput = {
      taskId: String(event.extendedProps.taskId),
      occurrenceKey: null,
      startAt: event.start?.toISOString() ?? new Date().toISOString(),
      dueAt: event.end?.toISOString() ?? null,
      allDay: Boolean(event.allDay),
      localDate: event.allDay && event.start ? localDateKey(event.start) : null,
      scope: 'series'
    }
    try {
      unwrap(await window.doit.calendar.updateOccurrence(input))
      info.event.remove()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar-unscheduled'] }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['task-detail'] })
      ])
    } catch {
      info.revert()
      onError(CALENDAR_UPDATE_ERROR)
    }
  }

  const selectionFromEvent = (event: any): CalendarTaskSelection => {
    const taskId = String(event.extendedProps.taskId)
    const occurrenceKey = (event.extendedProps.occurrenceKey as string | null | undefined) ?? null
    return {
      key: `${taskId}:${occurrenceKey ?? 'series'}`,
      taskId,
      occurrenceKey,
      startAt: event.start?.toISOString() ?? new Date().toISOString(),
      dueAt: event.end?.toISOString() ?? null,
      allDay: Boolean(event.allDay),
      localDate: event.allDay && event.start ? localDateKey(event.start) : null
    }
  }

  const refreshAfterBatch = async () => {
    setSelectedEvents(new Map())
    setEventMenu(null)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['calendar'] }),
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['task-detail'] })
    ])
  }

  const completeSelections = async (items: CalendarTaskSelection[]) => {
    try {
      for (const item of items) unwrap(await window.doit.tasks.complete(item.taskId, item.occurrenceKey, false))
      await refreshAfterBatch()
    } catch { onError('批量完成失败，请重试') }
  }

  const duplicateSelections = async (items: CalendarTaskSelection[]) => {
    try {
      for (const item of items) {
        const duplicate = unwrap(await window.doit.tasks.duplicate(item.taskId))
        const datePatch = item.allDay && item.localDate
          ? buildAllDayPatch(item.localDate, duplicate.timezone)
          : { allDay: false, localDate: null, startAt: item.startAt, dueAt: item.dueAt }
        unwrap(await window.doit.tasks.update(duplicate.id, {
          title: `${duplicate.title}（副本）`,
          ...datePatch,
          repeatRule: item.occurrenceKey ? null : duplicate.repeatRule
        }, duplicate.revision))
      }
      await refreshAfterBatch()
    } catch { onError('复制日历任务失败，请重试') }
  }

  const skipOccurrence = async (item: CalendarTaskSelection) => {
    if (!item.occurrenceKey) return
    try { unwrap(await window.doit.tasks.skipOccurrence(item.taskId, item.occurrenceKey)); await refreshAfterBatch() }
    catch { onError('跳过本次重复任务失败，请重试') }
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

  const selectView = (view: CalendarViewId) => {
    if (arranging && !FULL_CALENDAR_VIEW[view]) setArranging(false)
    selectActiveView(view)
  }
  const selectMonth = (date: Date) => { setAnchorDate(date); selectActiveView('month') }
  const selectDate = (date: Date) => { setAnchorDate(date); selectActiveView('day') }
  const fullCalendarView = FULL_CALENDAR_VIEW[activeView]
  const fullCalendarTimeFormat = timeFormat === '12h'
    ? { hour: 'numeric' as const, minute: '2-digit' as const, hour12: true }
    : timeFormat === '24h'
      ? { hour: '2-digit' as const, minute: '2-digit' as const, hour12: false }
      : { hour: 'numeric' as const, minute: '2-digit' as const }
  const toggleLunar = () => {
    const previous = showLunar
    const next = !previous
    setShowLunar(next)
    if (onShowLunarChange) void onShowLunarChange(next).catch(() => {
      setShowLunar(previous)
      onError('农历显示设置保存失败，请重试')
    })
  }
  const toggleHolidays = () => {
    const previous = showHolidays
    const next = !previous
    setShowHolidays(next)
    if (onShowHolidaysChange) void onShowHolidaysChange(next).catch(() => {
      setShowHolidays(previous)
      onError('节假日调休显示设置保存失败，请重试')
    })
  }
  const updateCalendarSettings = (patch: Partial<CalendarDisplaySettings>) => {
    const previous = displaySettings
    setDisplaySettings((current) => ({ ...current, ...patch }))
    if (!onCalendarSettingsChange) return
    void onCalendarSettingsChange(patch).catch(() => {
      setDisplaySettings(previous)
      onError('日历显示设置保存失败，请重试')
    })
  }
  const updateListColor = async (listId: string, color: string) => {
    try {
      unwrap(await window.doit.lists.update(listId, { color }))
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['lists'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar'] })
      ])
    } catch {
      onError('清单颜色保存失败，请重试')
    }
  }
  const renderEventContent = (info: any) => {
    const priority = (info.event.extendedProps.priority ?? 'none') as Priority
    const parentPath = (info.event.extendedProps.parentPath ?? []) as Array<{ id: string; title: string }>
    return (
      <span className="calendar-event-content">
        <span className={`calendar-event-check priority-${priority}`} aria-label={PRIORITY_META[priority].label}>{info.event.extendedProps.completed ? '✓' : ''}</span>
        {displaySettings.calendarShowTypeIcons && <CalendarEntryTypeIcon kind={(info.event.extendedProps.kind ?? 'task') as 'task' | 'habit' | 'focus'} />}
        <span className="calendar-event-copy">
          <strong>{info.event.title}</strong>
          {parentPath.length > 0 && <em>{parentPath.map((parent) => parent.title).join(' › ')}</em>}
          {info.timeText && <small>{info.timeText}</small>}
        </span>
      </span>
    )
  }

  const content = () => {
    if (calendarQuery.isLoading) return <div className="calendar-loading" aria-label="正在加载日历"><span /><span /><span /></div>
    if (calendarQuery.isError) return <div className="calendar-error"><strong>日历加载失败</strong><span>请检查数据后重试。</span><button className="secondary-button" type="button" onClick={() => calendarQuery.refetch()}>重试</button></div>
    if (activeView === 'year') return <CalendarYearView year={anchorDate.getFullYear()} items={items} showLunar={showLunar} showHolidays={showHolidays} showWeekends={displaySettings.calendarShowWeekends} showHeatmap={displaySettings.calendarShowHeatmap} weekStartsOn={weekStartsOn} onSelectMonth={selectMonth} onSelectDate={selectDate} />
    if (activeView === 'agenda') return <CalendarAgendaView items={items} showLunar={showLunar} showHolidays={showHolidays} timeFormat={timeFormat} colorMode={displaySettings.calendarColorMode} tagColors={tagColors} habitColorMode={displaySettings.calendarHabitColorMode} habitFixedColor={displaySettings.calendarHabitFixedColor} showTypeIcons={displaySettings.calendarShowTypeIcons} onSelectTask={onSelectTask} />
    if (!fullCalendarView) return null

    return (
      <FullCalendar
        key={`${activeView}:${localDateKey(anchorDate)}`}
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        locale={zhCnLocale}
        initialView={fullCalendarView}
        initialDate={anchorDate}
        views={{
          threeDay: { type: 'timeGrid', duration: { days: 5 } },
          twoWeek: { type: 'dayGrid', duration: { weeks: 2 } }
        }}
        headerToolbar={false}
        height="100%"
        firstDay={weekStartsOn}
        weekends={displaySettings.calendarShowWeekends}
        weekNumbers={showWeekNumbers}
        weekNumberContent={(info) => `W${info.num}`}
        fixedWeekCount={false}
        nowIndicator
        editable
        eventStartEditable
        eventDurationEditable
        eventResizableFromStart
        droppable={arranging}
        selectable
        selectMirror
        selectMinDistance={4}
        slotDuration="00:15:00"
        snapDuration="00:15:00"
        defaultTimedEventDuration="01:00:00"
        dragScroll
        dayMaxEvents={5}
        eventTimeFormat={fullCalendarTimeFormat}
        slotLabelFormat={fullCalendarTimeFormat}
        slotMinTime="00:00:00"
        slotMaxTime="24:00:00"
        scrollTime="08:00:00"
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
        eventClick={(info) => {
          if ((info.event.extendedProps.kind && info.event.extendedProps.kind !== 'task') || !info.event.extendedProps.taskId) return
          if (info.jsEvent?.ctrlKey || info.jsEvent?.metaKey || info.jsEvent?.shiftKey) {
            const item = selectionFromEvent(info.event)
            setSelectedEvents((current) => { const next = new Map(current); if (next.has(item.key)) next.delete(item.key); else next.set(item.key, item); return next })
          } else onSelectTask(String(info.event.extendedProps.taskId))
        }}
        eventDrop={requestChange}
        eventResize={requestChange}
        eventReceive={receiveExternalTask}
        dayCellContent={(info) => <CalendarDayLabel date={info.date} showLunar={showLunar} showHolidays={showHolidays} />}
        dayHeaderContent={(info) => <span>{new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(info.date)}</span>}
        eventDidMount={(info) => {
          const style = calendarEventStyle(String(info.event.extendedProps.displayColor))
          for (const [property, value] of Object.entries(style)) info.el.style.setProperty(property, String(value))
          if (info.event.extendedProps.kind === 'task' && info.event.extendedProps.taskId) {
            info.el.oncontextmenu = (event) => { event.preventDefault(); event.stopPropagation(); rememberFocus(info.el); setEventMenu({ item: selectionFromEvent(info.event), x: Math.min(event.clientX, window.innerWidth - 190), y: Math.min(event.clientY, window.innerHeight - 190) }) }
          }
        }}
        eventWillUnmount={(info) => { info.el.oncontextmenu = null }}
        eventContent={renderEventContent}
      />
    )
  }

  return (
    <section className={`calendar-view calendar-color-mode-${displaySettings.calendarColorMode} calendar-content-style-${displaySettings.calendarContentStyle}${calendarNavigationOpen ? '' : ' calendar-navigation-collapsed'}`} aria-labelledby="calendar-title">
      {calendarNavigationOpen && <CalendarSidePanel anchorDate={anchorDate} lists={lists} tags={tags} weekStartsOn={weekStartsOn} hiddenListIds={hiddenListIds} selectedListIds={selectedListIds} selectedTagIds={selectedTagIds} onAnchorDateChange={setAnchorDate} onToggleListSelection={(targetListId) => setSelectedListIds((current) => toggleSelection(current, targetListId))} onToggleTagSelection={(targetTagId) => setSelectedTagIds((current) => toggleSelection(current, targetTagId))} onShowAllSources={() => { setHiddenListIds(new Set()); setSelectedListIds(new Set()); setSelectedTagIds(new Set()) }} />}
      {calendarNavigationOpen && onNavigationPaneWidthChange && <div className="calendar-navigation-resizer" role="separator" aria-label="调整日历导航宽度" aria-orientation="vertical" aria-valuemin={190} aria-valuemax={420} aria-valuenow={calendarNavigationWidth} tabIndex={0} onPointerDown={startNavigationPaneResize} onKeyDown={onNavigationPaneResizeKeyDown} />}
      <div className="calendar-main">
        <CalendarToolbar
        title={calendarTitle(activeView, anchorDate)}
        activeView={activeView}
        calendarNavigationOpen={calendarNavigationOpen}
        showLunar={showLunar}
        showHolidays={showHolidays}
        calendarColorMode={displaySettings.calendarColorMode}
        calendarContentStyle={displaySettings.calendarContentStyle}
        calendarHabitColorMode={displaySettings.calendarHabitColorMode}
        calendarHabitFixedColor={displaySettings.calendarHabitFixedColor}
        showWeekends={displaySettings.calendarShowWeekends}
        showCompleted={displaySettings.calendarShowCompleted}
        showRepeating={displaySettings.calendarShowRepeating}
        showHabits={displaySettings.calendarShowHabits}
        showFocusRecords={displaySettings.calendarShowFocusRecords}
        showHeatmap={displaySettings.calendarShowHeatmap}
        showTypeIcons={displaySettings.calendarShowTypeIcons}
        lists={lists}
        hiddenListIds={hiddenListIds}
        arranging={arranging}
        entryVisibility={effectiveEntryVisibility}
        onAdd={(trigger) => openDraft({ allDay: true, localDate: localDateKey(anchorDate), startAt: null, dueAt: null }, trigger)}
        onChangeView={selectView}
        onPrevious={() => setAnchorDate((date) => moveCalendarAnchor(activeView, date, -1))}
        onToday={() => setAnchorDate(new Date())}
        onNext={() => setAnchorDate((date) => moveCalendarAnchor(activeView, date, 1))}
        onToggleLunar={toggleLunar}
        onToggleHolidays={toggleHolidays}
        onCalendarColorModeChange={(calendarColorMode) => updateCalendarSettings({ calendarColorMode })}
        onCalendarContentStyleChange={(calendarContentStyle) => updateCalendarSettings({ calendarContentStyle })}
        onCalendarHabitColorModeChange={(calendarHabitColorMode) => updateCalendarSettings({ calendarHabitColorMode })}
        onCalendarHabitFixedColorChange={(calendarHabitFixedColor) => updateCalendarSettings({ calendarHabitFixedColor })}
        onListColorChange={(listId, color) => { void updateListColor(listId, color) }}
        onToggleWeekends={() => updateCalendarSettings({ calendarShowWeekends: !displaySettings.calendarShowWeekends })}
        onToggleCompleted={() => updateCalendarSettings({ calendarShowCompleted: !displaySettings.calendarShowCompleted })}
        onToggleRepeating={() => updateCalendarSettings({ calendarShowRepeating: !displaySettings.calendarShowRepeating })}
        onToggleHabits={() => updateCalendarSettings({ calendarShowHabits: !displaySettings.calendarShowHabits })}
        onToggleFocusRecords={() => updateCalendarSettings({ calendarShowFocusRecords: !displaySettings.calendarShowFocusRecords })}
        onToggleHeatmap={() => updateCalendarSettings({ calendarShowHeatmap: !displaySettings.calendarShowHeatmap })}
        onToggleTypeIcons={() => updateCalendarSettings({ calendarShowTypeIcons: !displaySettings.calendarShowTypeIcons })}
        onToggleList={(targetListId) => setHiddenListIds((current) => {
          const next = new Set(current)
          if (next.has(targetListId)) next.delete(targetListId)
          else next.add(targetListId)
          return next
        })}
        onShowAllLists={() => setHiddenListIds(new Set())}
        onToggleEntry={(kind) => setEntryVisibility((current) => ({ ...current, [kind]: !current[kind] }))}
        onToggleArrange={() => {
          const next = !arranging
          if (next && !FULL_CALENDAR_VIEW[activeView]) selectActiveView('month')
          setArranging(next)
        }}
        onOpenCalendarSubscriptions={onOpenCalendarSubscriptions}
        onToggleCalendarNavigation={() => setCalendarNavigationOpen((open) => !open)}
        />
        {selectedEvents.size > 0 && <div className="calendar-batch-bar" role="toolbar" aria-label="日历多选操作"><strong>已选择 {selectedEvents.size} 项</strong><button type="button" onClick={() => void completeSelections([...selectedEvents.values()])}>完成</button><button type="button" onClick={() => void duplicateSelections([...selectedEvents.values()])}>复制</button><button type="button" onClick={() => setSelectedEvents(new Map())}>取消选择</button></div>}
        <div className={`calendar-workspace${arranging ? ' arranging' : ''}`}>
          <div className={`calendar-content calendar-content-${activeView}`}>{content()}</div>
          {arranging && <CalendarArrangePanel tasks={unscheduledTasks} lists={lists} loading={unscheduledQuery.isLoading} error={unscheduledQuery.isError} panelRef={arrangePanelRef} onClose={() => setArranging(false)} onRetry={() => { void unscheduledQuery.refetch() }} onSelectTask={onSelectTask} />}
        </div>
      </div>
      <CalendarViewDock activeView={activeView} onChange={selectView} />
      {draft && <CalendarQuickCreate draft={draft} timeFormat={timeFormat} onSubmit={createTask} onCancel={cancelDraft} />}
      {eventMenu && <div ref={eventMenuRef} className="calendar-event-menu" role="menu" style={{ left: eventMenu.x, top: eventMenu.y }} onPointerDown={(event) => event.stopPropagation()}><button role="menuitem" onClick={() => onSelectTask(eventMenu.item.taskId)}>打开详情</button><button role="menuitem" onClick={() => void completeSelections([eventMenu.item])}>完成</button><button role="menuitem" onClick={() => void duplicateSelections([eventMenu.item])}>复制</button>{eventMenu.item.occurrenceKey && <button role="menuitem" onClick={() => void skipOccurrence(eventMenu.item)}>跳过本次</button>}</div>}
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

function isTaskEntry(item: CalendarEntryDTO): item is CalendarItemDTO { return item.kind === 'task' }

function toggleSelection(current: Set<string>, id: string) {
  const next = new Set(current)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

function withoutUnknownIds(current: Set<string>, valid: Set<string>) {
  const next = new Set([...current].filter((id) => valid.has(id)))
  return next.size === current.size ? current : next
}
