import { useEffect, useId, useMemo, useState } from 'react'
import {
  AlarmClock, CalendarClock, CalendarDays, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Circle,
  Clock3, Moon, Repeat2, Sun, Sunrise
} from 'lucide-react'
import type { ReminderDTO, RepeatRuleDTO, TaskPatchInput, TimeFormat } from '../../shared/types'
import { fromDateTimeLocal, toDateTimeLocal } from '../api'
import { buildAllDayPatch, clearTaskDatePatch, localDateToEndIso, nextWeekStart, runtimeTimeZone, todayDateKey } from '../taskDates'
import { formatTime, timeFormatOptions } from '../timeFormat'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'

export interface TaskScheduleValue {
  startAt: string | null
  dueAt: string | null
  allDay: boolean
  localDate: string | null
  timezone?: string
  repeatRule?: RepeatRuleDTO | null
  reminders?: Array<Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>>
}

type SchedulePatch = Pick<TaskPatchInput, 'startAt' | 'dueAt' | 'allDay' | 'localDate' | 'timezone' | 'repeatRule' | 'reminders'>
type Mode = 'date' | 'duration'
type Endpoint = 'start' | 'end'
type ExpandedRow = 'time' | 'reminder' | 'repeat' | null
type RepeatFrequency = 'none' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
type RepeatEndMode = 'never' | 'date' | 'count'

interface RepeatDraft {
  frequency: RepeatFrequency
  interval: number
  byDay: string[]
  endMode: RepeatEndMode
  until: string
  count: number
  mode: RepeatRuleDTO['mode']
  extras: string[]
}

interface Props {
  value: TaskScheduleValue
  disabled?: boolean
  variant?: 'quick' | 'detail' | 'batch' | 'menu' | 'header'
  emptyLabel?: string
  dateOnly?: boolean
  showQuickChevron?: boolean
  weekStartsOn?: 0 | 1
  timeFormat?: TimeFormat
  showTimeZone?: boolean
  parentTreeId?: string
  onApply: (patch: SchedulePatch) => void
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const TIMES = Array.from({ length: 96 }, (_, index) => {
  const minutes = index * 15
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
})

export default function TaskSchedulePicker({ value, disabled = false, variant = 'detail', emptyLabel, dateOnly = false, showQuickChevron = true, weekStartsOn = 0, timeFormat = 'system', showTimeZone = false, parentTreeId, onApply }: Props) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const treeId = `schedule-picker-${useId()}`
  const summary = scheduleSummary(value, timeFormat, emptyLabel)
  return (
    <>
      <button
        type="button"
        className={`schedule-trigger schedule-trigger-${variant}${summary.active ? ' has-value' : ''}`}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        role={variant === 'menu' ? 'menuitem' : undefined}
        aria-label={variant === 'batch' ? '批量设置日期' : variant === 'menu' ? '选择任务日期' : variant === 'header' ? '打开任务日程' : `日期与时间：${summary.accessible}`}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        {variant === 'header' ? (
          <><CalendarClock size={18} /><span>{summary.active ? summary.date : '添加日期'}</span></>
        ) : variant === 'quick' ? (
          <>
            <span className="schedule-trigger-date"><CalendarDays size={14} strokeWidth={1.8} /><span className="schedule-trigger-date-label">{summary.date}</span>{showQuickChevron && <ChevronDown size={13} />}</span>
            <span className="schedule-trigger-time"><Clock3 size={14} strokeWidth={1.8} />{summary.time}</span>
          </>
        ) : variant === 'batch' ? (
          <><CalendarDays size={15} /><span>日期</span></>
        ) : variant === 'menu' ? (
          <CalendarDays size={20} />
        ) : (
          <><span>{summary.accessible}</span><ChevronDown size={14} aria-hidden="true" /></>
        )}
      </button>
      {anchor && <SchedulePopover
        anchor={anchor}
        treeId={treeId}
        value={value}
        weekStartsOn={weekStartsOn}
        timeFormat={timeFormat}
        showTimeZone={showTimeZone}
        dateOnly={dateOnly}
        parentTreeId={parentTreeId}
        onClose={() => setAnchor(null)}
        onApply={(patch) => { onApply(patch); setAnchor(null) }}
      />}
    </>
  )
}

function SchedulePopover({ anchor, treeId, value, weekStartsOn, timeFormat, showTimeZone, dateOnly, parentTreeId, onClose, onApply }: {
  anchor: HTMLElement
  treeId: string
  value: TaskScheduleValue
  weekStartsOn: 0 | 1
  timeFormat: TimeFormat
  showTimeZone: boolean
  dateOnly: boolean
  parentTreeId?: string
  onClose: () => void
  onApply: (patch: SchedulePatch) => void
}) {
  const initial = useMemo(() => scheduleDraft(value), [value])
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [startDate, setStartDate] = useState(initial.startDate)
  const [endDate, setEndDate] = useState(initial.endDate)
  const [startTime, setStartTime] = useState(initial.startTime)
  const [endTime, setEndTime] = useState(initial.endTime)
  const [allDay, setAllDay] = useState(initial.allDay)
  const [withTime, setWithTime] = useState(initial.withTime)
  const [dateEnabled, setDateEnabled] = useState(initial.dateEnabled)
  const [repeatDraft, setRepeatDraft] = useState(() => parseRepeatDraft(initial.repeatRule))
  const [reminders, setReminders] = useState(initial.reminders)
  const [expandedRow, setExpandedRow] = useState<ExpandedRow>(null)
  const [endpoint, setEndpoint] = useState<Endpoint>('start')
  const [month, setMonth] = useState(firstOfMonth(initial.startDate))
  const [error, setError] = useState('')
  const [clearConfirm, setClearConfirm] = useState(false)
  const [customOffset, setCustomOffset] = useState('')
  const [customTriggerAt, setCustomTriggerAt] = useState('')

  useEffect(() => setError(''), [mode, startDate, endDate, startTime, endTime, allDay, withTime])

  const chooseDate = (day: string) => {
    setDateEnabled(true)
    setClearConfirm(false)
    if (mode === 'date' || endpoint === 'start') {
      setStartDate(day)
      if (mode === 'duration' && day > endDate) setEndDate(day)
      if (mode === 'duration') setEndpoint('end')
    } else {
      setEndDate(day < startDate ? startDate : day)
    }
  }

  const apply = () => {
    const originalTimezone = value.timezone || runtimeTimeZone()
    if (dateOnly) {
      onApply(dateEnabled ? { ...buildAllDayPatch(startDate, originalTimezone), timezone: originalTimezone } : { ...clearTaskDatePatch(), timezone: originalTimezone })
      return
    }
    const repeatRule = buildRepeatRule(repeatDraft)
    if (!dateEnabled) {
      onApply({ ...clearTaskDatePatch(), timezone: originalTimezone, repeatRule: null, reminders: [] })
      return
    }
    const logicalDateChanged = mode !== initial.mode || startDate !== initial.startDate || endDate !== initial.endDate || startTime !== initial.startTime || endTime !== initial.endTime || allDay !== initial.allDay || withTime !== initial.withTime
    const timezone = logicalDateChanged ? runtimeTimeZone() : originalTimezone
    const metadata = { repeatRule, reminders }
    if (mode === 'date') {
      if (!withTime) onApply({ ...buildAllDayPatch(startDate, timezone), timezone, ...metadata })
      else onApply({ startAt: null, dueAt: fromDateTimeLocal(`${startDate}T${endTime}`), allDay: false, localDate: null, timezone, ...metadata })
      return
    }
    if (endDate < startDate || (!allDay && endDate === startDate && endTime <= startTime)) {
      setError('结束时间需要晚于开始时间')
      return
    }
    if (allDay) {
      onApply({ startAt: null, dueAt: localDateToEndIso(endDate, timezone), allDay: true, localDate: startDate, timezone, ...metadata })
      return
    }
    onApply({
      startAt: fromDateTimeLocal(`${startDate}T${startTime}`),
      dueAt: fromDateTimeLocal(`${endDate}T${endTime}`),
      allDay: false,
      localDate: null,
      timezone,
      ...metadata
    })
  }

  const clearDraft = () => {
    setDateEnabled(false)
    setRepeatDraft(emptyRepeatDraft())
    setReminders([])
    setExpandedRow(null)
    setClearConfirm(false)
    setError('')
  }

  const requestClear = () => {
    if (reminders.length || repeatDraft.frequency !== 'none') setClearConfirm(true)
    else clearDraft()
  }

  const setShortcut = (amount: number) => {
    const day = amount === 7 ? nextWeekStart(new Date(), weekStartsOn) : addDays(todayDateKey(), amount)
    setDateEnabled(true)
    setClearConfirm(false)
    setStartDate(day)
    setEndDate(day)
    setMonth(firstOfMonth(day))
    setEndpoint('start')
  }

  const addReminder = (reminder: Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>) => {
    const duplicate = reminders.some((item) => item.offsetMinutes === reminder.offsetMinutes && item.triggerAt === reminder.triggerAt)
    if (duplicate) { setError('这个提醒已经添加'); return }
    if (reminders.length >= 20) { setError('每个任务最多添加 20 个提醒'); return }
    setReminders([...reminders, reminder])
    setError('')
  }

  const currentRepeatRule = buildRepeatRule(repeatDraft)

  return (
    <FloatingMenu anchor={anchor} treeId={treeId} parentTreeId={parentTreeId} className="schedule-popover" label="日期与时间" role="dialog" autoFocus={false} onClose={onClose}>
      {!dateOnly && <div className="schedule-tabs" role="tablist" aria-label="日期模式">
        <button type="button" role="tab" aria-selected={mode === 'date'} className={mode === 'date' ? 'active' : ''} onClick={() => { setMode('date'); setExpandedRow(null) }}>日期</button>
        <button type="button" role="tab" aria-selected={mode === 'duration'} className={mode === 'duration' ? 'active' : ''} onClick={() => { setMode('duration'); setDateEnabled(true); setEndpoint('start'); setExpandedRow(null) }}>时间段</button>
      </div>}

      {mode === 'date' ? (
        <div className="schedule-shortcuts" aria-label="快捷日期">
          <button type="button" aria-label="今天" title="今天" onClick={() => setShortcut(0)}><Sun size={25} strokeWidth={1.45} /></button>
          <button type="button" aria-label="明天" title="明天" onClick={() => setShortcut(1)}><Sunrise size={25} strokeWidth={1.45} /></button>
          <button type="button" aria-label="下周" title="下周" onClick={() => setShortcut(7)}><span className="schedule-next-week"><CalendarPlus size={23} strokeWidth={1.45} /><small>7</small></span></button>
          {!dateOnly && <button type="button" aria-label="无日期" title="无日期" onClick={requestClear}><Moon size={25} strokeWidth={1.45} /></button>}
        </div>
      ) : (
        <div className="duration-fields">
          <ScheduleEndpoint label="开始" active={endpoint === 'start'} date={startDate} time={startTime} allDay={allDay} parentTreeId={treeId} onActivate={() => { setDateEnabled(true); setEndpoint('start'); setMonth(firstOfMonth(startDate)) }} onTime={(next) => { setDateEnabled(true); setStartTime(next) }} />
          <ScheduleEndpoint label="结束" active={endpoint === 'end'} date={endDate} time={endTime} allDay={allDay} parentTreeId={treeId} onActivate={() => { setDateEnabled(true); setEndpoint('end'); setMonth(firstOfMonth(endDate)) }} onTime={(next) => { setDateEnabled(true); setEndTime(next) }} />
          <label className="schedule-all-day"><span><Sun size={16} />全天</span><input type="checkbox" checked={allDay} onChange={(event) => { setDateEnabled(true); setAllDay(event.target.checked) }} /><i aria-hidden="true" /></label>
        </div>
      )}

      <CalendarGrid month={month} startDate={dateEnabled ? startDate : ''} endDate={dateEnabled && mode === 'duration' ? endDate : dateEnabled ? startDate : ''} range={dateEnabled && mode === 'duration'} weekStartsOn={weekStartsOn} onMonth={setMonth} onChoose={chooseDate} />

      {!dateOnly && <div className="schedule-property-list">
        {mode === 'date' && <SchedulePropertyRow icon={<Clock3 size={16} />} label="时间" value={withTime ? endTime : ''} expanded={expandedRow === 'time'} disabled={!dateEnabled} onClick={() => setExpandedRow(expandedRow === 'time' ? null : 'time')} />}
        {mode === 'date' && expandedRow === 'time' && <div className="schedule-inline-options schedule-time-options"><button type="button" className={!withTime ? 'selected' : ''} onClick={() => { setWithTime(false); setExpandedRow(null) }}>无</button><TimeSelect label="截止时间" value={endTime} parentTreeId={treeId} onChange={(next) => { setEndTime(next); setWithTime(true) }} /></div>}
        <SchedulePropertyRow icon={<AlarmClock size={16} />} label="提醒" value={reminderSummary(reminders, timeFormat)} expanded={expandedRow === 'reminder'} disabled={!dateEnabled} onClick={() => setExpandedRow(expandedRow === 'reminder' ? null : 'reminder')} />
        {expandedRow === 'reminder' && <div className="schedule-inline-options schedule-reminder-editor">
          {reminders.length > 0 && <div className="schedule-value-chips" aria-label="已添加提醒">{reminders.map((reminder, index) => <button type="button" key={reminderKey(reminder, index)} aria-label={`移除提醒：${reminderLabel(reminder, timeFormat)}`} onClick={() => setReminders(reminders.filter((_, itemIndex) => itemIndex !== index))}>{reminderLabel(reminder, timeFormat)} ×</button>)}</div>}
          <div className="schedule-option-grid">{REMINDER_OPTIONS.filter((item) => item.value !== null).map((item) => <button type="button" key={item.label} disabled={reminders.some((reminder) => reminder.offsetMinutes === item.value && !reminder.triggerAt)} onClick={() => addReminder({ offsetMinutes: item.value, triggerAt: null })}>{item.label}</button>)}</div>
          <label className="schedule-custom-value"><span>自定义提前</span><input type="number" min="0" max="525600" value={customOffset} placeholder="分钟" onChange={(event) => setCustomOffset(event.target.value)} /><button type="button" disabled={!customOffset} onClick={() => { addReminder({ offsetMinutes: -Math.abs(Number(customOffset)), triggerAt: null }); setCustomOffset('') }}>添加</button></label>
          <label className="schedule-custom-value"><span>指定时间</span><input type="datetime-local" value={customTriggerAt} onChange={(event) => setCustomTriggerAt(event.target.value)} /><button type="button" disabled={!customTriggerAt} onClick={() => { addReminder({ offsetMinutes: null, triggerAt: fromDateTimeLocal(customTriggerAt) }); setCustomTriggerAt('') }}>添加</button></label>
          {reminders.length > 0 && <button type="button" className="schedule-clear-values" onClick={() => setReminders([])}>清除全部提醒</button>}
        </div>}
        <SchedulePropertyRow icon={<Repeat2 size={16} />} label="重复" value={repeatSummary(currentRepeatRule)} expanded={expandedRow === 'repeat'} disabled={!dateEnabled} onClick={() => setExpandedRow(expandedRow === 'repeat' ? null : 'repeat')} />
        {expandedRow === 'repeat' && <RepeatDraftEditor value={repeatDraft} startDate={startDate} parentTreeId={treeId} onChange={setRepeatDraft} />}
        {showTimeZone && <div className="schedule-timezone-row"><Clock3 size={16} /><span>时区</span><small>{value.timezone || runtimeTimeZone()}</small></div>}
      </div>}

      {!dateOnly && clearConfirm && <div className="schedule-clear-confirm" role="alert"><span>清除日期将同时清除提醒和重复。</span><button type="button" onClick={clearDraft}>继续清除</button><button type="button" onClick={() => setClearConfirm(false)}>取消</button></div>}
      {error && <p className="schedule-error" role="alert">{error}</p>}
      <footer className="schedule-footer">
        <button type="button" className="schedule-confirm" onClick={apply}>确定</button>
        <button type="button" className="schedule-clear" onClick={requestClear}>清除</button>
      </footer>
    </FloatingMenu>
  )
}

function SchedulePropertyRow({ icon, label, value, expanded, disabled = false, onClick }: { icon: React.ReactNode; label: string; value?: string; expanded: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className="schedule-property-row" aria-expanded={expanded} disabled={disabled} onClick={onClick}>{icon}<span>{label}</span>{value && <small>{value}</small>}<ChevronRight size={14} /></button>
}

function RepeatDraftEditor({ value, startDate, parentTreeId, onChange }: { value: RepeatDraft; startDate: string; parentTreeId: string; onChange: (value: RepeatDraft) => void }) {
  const change = (patch: Partial<RepeatDraft>) => onChange({ ...value, ...patch })
  const choosePreset = (frequency: RepeatFrequency | 'WORKDAYS') => {
    if (frequency === 'none') { onChange(emptyRepeatDraft()); return }
    if (frequency === 'WORKDAYS') { change({ frequency: 'WEEKLY', interval: 1, byDay: ['MO', 'TU', 'WE', 'TH', 'FR'] }); return }
    change({ frequency, interval: 1, byDay: frequency === 'WEEKLY' ? [weekdayToken(startDate)] : [] })
  }
  return <div className="schedule-inline-options schedule-repeat-editor">
    <div className="schedule-option-grid">{REPEAT_OPTIONS.map((item) => <button type="button" className={item.value === 'WORKDAYS' ? value.frequency === 'WEEKLY' && value.byDay.join(',') === 'MO,TU,WE,TH,FR' ? 'selected' : '' : value.frequency === item.value ? 'selected' : ''} key={item.value} onClick={() => choosePreset(item.value)}>{item.label}</button>)}</div>
    {value.frequency !== 'none' && <>
      <label className="schedule-repeat-mode"><span>重复方式</span><SettingsSelect className="schedule-repeat-select" ariaLabel="重复方式" value={value.mode} parentTreeId={parentTreeId} onChange={(nextMode) => change({ mode: nextMode as RepeatRuleDTO['mode'] })} options={[{ value: 'scheduled', label: '到期重复' }, { value: 'completion', label: '完成重复' }]} /></label>
      <div className="schedule-repeat-interval"><span>每</span><input aria-label="重复间隔" type="number" min="1" max="999" value={value.interval} onChange={(event) => change({ interval: Math.min(999, Math.max(1, Number(event.target.value) || 1)) })} /><SettingsSelect className="schedule-repeat-select" ariaLabel="重复单位" value={value.frequency} parentTreeId={parentTreeId} onChange={(nextFrequency) => { const frequency = nextFrequency as Exclude<RepeatFrequency, 'none'>; change({ frequency, byDay: frequency === 'WEEKLY' ? value.byDay.length ? value.byDay : [weekdayToken(startDate)] : [] }) }} options={[{ value: 'DAILY', label: '天' }, { value: 'WEEKLY', label: '周' }, { value: 'MONTHLY', label: '月' }, { value: 'YEARLY', label: '年' }]} /></div>
      {value.frequency === 'WEEKLY' && <div className="schedule-repeat-weekdays" role="group" aria-label="重复星期">{RRULE_WEEKDAYS.map(([token, label]) => <button type="button" aria-pressed={value.byDay.includes(token)} className={value.byDay.includes(token) ? 'selected' : ''} key={token} onClick={() => { const next = value.byDay.includes(token) ? value.byDay.filter((day) => day !== token) : [...value.byDay, token]; if (next.length) change({ byDay: RRULE_WEEKDAYS.map(([day]) => day).filter((day) => next.includes(day)) }) }}>{label}</button>)}</div>}
      <label className="schedule-repeat-end"><span>结束</span><SettingsSelect className="schedule-repeat-select" ariaLabel="结束" value={value.endMode} parentTreeId={parentTreeId} onChange={(nextEndMode) => change({ endMode: nextEndMode as RepeatEndMode })} options={[{ value: 'never', label: '永不结束' }, { value: 'date', label: '按日期结束' }, { value: 'count', label: '按次数结束' }]} /></label>
      {value.endMode === 'date' && <label className="schedule-custom-value"><span>结束日期</span><input type="date" min={startDate} value={value.until || startDate} onChange={(event) => change({ until: event.target.value })} /></label>}
      {value.endMode === 'count' && <label className="schedule-custom-value"><span>重复次数</span><input type="number" min="1" max="9999" value={value.count} onChange={(event) => change({ count: Math.min(9999, Math.max(1, Number(event.target.value) || 1)) })} /></label>}
      {value.extras.length > 0 && <p className="schedule-repeat-preserved">已保留高级规则：{value.extras.join(';')}</p>}
    </>}
  </div>
}

function ScheduleEndpoint({ label, active, date, time, allDay, parentTreeId, onActivate, onTime }: {
  label: string
  active: boolean
  date: string
  time: string
  allDay: boolean
  parentTreeId: string
  onActivate: () => void
  onTime: (value: string) => void
}) {
  return <div className={`schedule-endpoint${active ? ' active' : ''}`} onClick={onActivate}>
    <span>{label}</span>
    <button type="button" onClick={onActivate}>{formatDateField(date)}</button>
    {!allDay && <TimeSelect label={`${label}时间`} value={time} parentTreeId={parentTreeId} onChange={onTime} />}
  </div>
}

function TimeSelect({ label, value, parentTreeId, onChange }: { label: string; value: string; parentTreeId: string; onChange: (value: string) => void }) {
  return <SettingsSelect className="schedule-time-select" ariaLabel={label} value={nearestTime(value)} parentTreeId={parentTreeId} onChange={onChange} options={TIMES.map((time) => ({ value: time, label: time }))} />
}

function CalendarGrid({ month, startDate, endDate, range, weekStartsOn, onMonth, onChoose }: {
  month: string
  startDate: string
  endDate: string
  range: boolean
  weekStartsOn: 0 | 1
  onMonth: (month: string) => void
  onChoose: (day: string) => void
}) {
  const cells = calendarCells(month, weekStartsOn)
  const [year, monthNumber] = month.split('-').map(Number)
  const today = todayDateKey()
  const weekdays = weekStartsOn === 1 ? [...WEEKDAYS.slice(1), WEEKDAYS[0]] : WEEKDAYS
  return <div className="schedule-calendar">
    <header>
      <strong>{year}年{monthNumber}月</strong>
      <span><button type="button" onClick={() => onMonth(shiftMonth(month, -1))} aria-label="上个月"><ChevronLeft size={17} /></button><button type="button" onClick={() => onMonth(shiftMonth(month, 1))} aria-label="下个月"><ChevronRight size={17} /></button></span>
    </header>
    <div className="schedule-weekdays">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
    <div className="schedule-days">{cells.map((day) => {
      const outside = day.slice(0, 7) !== month.slice(0, 7)
      const selectedStart = day === startDate
      const selectedEnd = range && day === endDate
      const inRange = range && day > startDate && day < endDate
      return <button
        type="button"
        key={day}
        className={`${outside ? 'outside ' : ''}${day === today ? 'today ' : ''}${selectedStart ? 'selected start ' : ''}${selectedEnd ? 'selected end ' : ''}${inRange ? 'in-range' : ''}`.trim()}
        aria-pressed={selectedStart || selectedEnd}
        aria-label={formatAccessibleDate(day)}
        onClick={() => onChoose(day)}
      ><span>{Number(day.slice(8))}<small>{lunarDay(day)}</small></span></button>
    })}</div>
  </div>
}

function scheduleDraft(value: TaskScheduleValue) {
  const today = todayDateKey()
  const startLocal = toDateTimeLocal(value.startAt)
  const dueLocal = toDateTimeLocal(value.dueAt)
  const startDate = value.localDate || startLocal.slice(0, 10) || dueLocal.slice(0, 10) || today
  const endDate = value.allDay ? dateKeyFromDue(value.dueAt, startDate) : dueLocal.slice(0, 10) || startDate
  return {
    mode: value.startAt || (value.allDay && endDate !== startDate) ? 'duration' as Mode : 'date' as Mode,
    startDate,
    endDate: endDate < startDate ? startDate : endDate,
    startTime: nearestTime(startLocal.slice(11, 16) || '09:00'),
    endTime: nearestTime(dueLocal.slice(11, 16) || '10:00'),
    allDay: value.allDay,
    withTime: !value.allDay && Boolean(value.dueAt),
    dateEnabled: Boolean(value.localDate || value.dueAt || value.startAt),
    repeatRule: value.repeatRule ?? null,
    reminders: (value.reminders ?? []).map(({ offsetMinutes, triggerAt }) => ({ offsetMinutes, triggerAt }))
  }
}

const REMINDER_OPTIONS = [
  { value: null, label: '无' }, { value: 0, label: '准时' }, { value: -10, label: '提前 10 分钟' },
  { value: -30, label: '提前 30 分钟' }, { value: -60, label: '提前 1 小时' }, { value: -1440, label: '提前 1 天' }
]

const REPEAT_OPTIONS = [
  { value: 'none', label: '不重复' }, { value: 'DAILY', label: '每天' }, { value: 'WEEKLY', label: '每周' },
  { value: 'MONTHLY', label: '每月' }, { value: 'YEARLY', label: '每年' }, { value: 'WORKDAYS', label: '工作日' }
] as const

const RRULE_WEEKDAYS = [['MO', '一'], ['TU', '二'], ['WE', '三'], ['TH', '四'], ['FR', '五'], ['SA', '六'], ['SU', '日']] as const

function reminderSummary(reminders: Array<Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>>, timeFormat: TimeFormat): string {
  if (!reminders.length) return ''
  if (reminders.length > 1) return `${reminders.length} 个`
  return reminderLabel(reminders[0], timeFormat)
}

function reminderLabel(reminder: Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>, timeFormat: TimeFormat): string {
  if (reminder.triggerAt) return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', ...timeFormatOptions(timeFormat) }).format(new Date(reminder.triggerAt))
  const offset = reminder.offsetMinutes
  if (offset === 0) return '准时'
  if (offset === -1440) return '提前 1 天'
  if (offset === -60) return '提前 1 小时'
  return offset === null ? '指定时间' : `提前 ${Math.abs(offset)} 分钟`
}

function reminderKey(reminder: Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>, index: number): string {
  return `${reminder.offsetMinutes ?? 'at'}:${reminder.triggerAt ?? ''}:${index}`
}

function repeatSummary(rule: RepeatRuleDTO | null): string {
  const frequency = rule?.rrule.match(/FREQ=([^;]+)/)?.[1]
  if (!frequency) return ''
  const interval = Number(rule?.rrule.match(/INTERVAL=(\d+)/)?.[1] ?? 1)
  const unit = ({ DAILY: '天', WEEKLY: '周', MONTHLY: '月', YEARLY: '年' } as Record<string, string>)[frequency]
  const base = interval === 1 ? ({ DAILY: '每天', WEEKLY: '每周', MONTHLY: '每月', YEARLY: '每年' } as Record<string, string>)[frequency] : `每 ${interval} ${unit}`
  return rule?.mode === 'completion' ? `${base} · 完成后` : base
}

function emptyRepeatDraft(): RepeatDraft {
  return { frequency: 'none', interval: 1, byDay: [], endMode: 'never', until: '', count: 1, mode: 'scheduled', extras: [] }
}

function parseRepeatDraft(rule: RepeatRuleDTO | null): RepeatDraft {
  if (!rule?.rrule) return emptyRepeatDraft()
  const parts = rule.rrule.replace(/^RRULE:/i, '').split(';').filter(Boolean)
  const values = new Map(parts.map((part) => { const separator = part.indexOf('='); return [part.slice(0, separator).toUpperCase(), part.slice(separator + 1)] }))
  const rawFrequency = values.get('FREQ')
  const frequency: RepeatFrequency = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(rawFrequency ?? '') ? rawFrequency as RepeatFrequency : 'none'
  const rawByDay = values.get('BYDAY')?.split(',').filter(Boolean) ?? []
  const simpleByDay = rawByDay.every((day) => RRULE_WEEKDAYS.some(([token]) => token === day)) ? rawByDay : []
  const rawUntil = values.get('UNTIL')?.match(/^(\d{4})(\d{2})(\d{2})/)
  const until = rawUntil ? `${rawUntil[1]}-${rawUntil[2]}-${rawUntil[3]}` : ''
  const count = Math.min(9999, Math.max(1, Number(values.get('COUNT') ?? 1) || 1))
  const known = new Set(['FREQ', 'INTERVAL', 'UNTIL', 'COUNT', ...(simpleByDay.length ? ['BYDAY'] : [])])
  return {
    frequency,
    interval: Math.min(999, Math.max(1, Number(values.get('INTERVAL') ?? 1) || 1)),
    byDay: simpleByDay,
    endMode: values.has('COUNT') ? 'count' : values.has('UNTIL') ? 'date' : 'never',
    until,
    count,
    mode: rule.mode,
    extras: parts.filter((part) => !known.has(part.slice(0, part.indexOf('=')).toUpperCase()))
  }
}

function buildRepeatRule(draft: RepeatDraft): RepeatRuleDTO | null {
  if (draft.frequency === 'none') return null
  const parts = [`FREQ=${draft.frequency}`, `INTERVAL=${Math.min(999, Math.max(1, draft.interval))}`]
  if (draft.frequency === 'WEEKLY' && draft.byDay.length && !draft.extras.some((part) => /^BYDAY=/i.test(part))) parts.push(`BYDAY=${draft.byDay.join(',')}`)
  if (draft.endMode === 'date' && draft.until) parts.push(`UNTIL=${draft.until.replaceAll('-', '')}T235959Z`)
  if (draft.endMode === 'count') parts.push(`COUNT=${Math.min(9999, Math.max(1, draft.count))}`)
  parts.push(...draft.extras)
  return { rrule: parts.join(';'), mode: draft.mode }
}

function weekdayToken(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(Date.UTC(year, month - 1, date, 12)).getUTCDay()]
}

const lunarFormatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { day: 'numeric' })
function lunarDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  try {
    return lunarFormatter.formatToParts(new Date(year, month - 1, date, 12)).find((part) => part.type === 'day')?.value ?? ''
  } catch { return '' }
}

function scheduleSummary(value: TaskScheduleValue, timeFormat: TimeFormat, emptyLabel = '日期') {
  if (!value.localDate && !value.dueAt && !value.startAt) return { date: emptyLabel, time: '时间', accessible: '无', active: false }
  const startLocal = toDateTimeLocal(value.startAt)
  const dueLocal = toDateTimeLocal(value.dueAt)
  const startDate = value.localDate || startLocal.slice(0, 10) || dueLocal.slice(0, 10)
  const date = formatShortDate(startDate)
  if (value.allDay) {
    const endDate = dateKeyFromDue(value.dueAt, startDate)
    const accessible = endDate !== startDate ? `${formatShortDate(startDate)} 至 ${formatShortDate(endDate)}` : date
    return { date: accessible, time: '全天', accessible, active: true }
  }
  const time = value.dueAt ? formatTime(value.dueAt, timeFormat) : '时间'
  const accessible = value.startAt ? `${date} ${formatTime(value.startAt, timeFormat)} 至 ${formatShortDate(dueLocal.slice(0, 10))} ${time}` : `${date} ${time}`
  return { date, time, accessible, active: true }
}

function dateKeyFromDue(dueAt: string | null, fallback: string): string {
  if (!dueAt) return fallback
  const date = new Date(dueAt)
  if (Number.isNaN(date.getTime())) return fallback
  date.setMilliseconds(date.getMilliseconds() + 1)
  date.setDate(date.getDate() - 1)
  return localDateKey(date)
}

function formatShortDate(day: string): string {
  if (!day) return '日期'
  if (day === todayDateKey()) return '今天'
  const tomorrow = addDays(todayDateKey(), 1)
  if (day === tomorrow) return '明天'
  const [, month, date] = day.split('-')
  return `${Number(month)}月${Number(date)}日`
}

function formatDateField(day: string): string {
  const [year, month, date] = day.split('-')
  return `${year}/${month}/${date}`
}

function formatAccessibleDate(day: string): string {
  const [year, month, date] = day.split('-')
  return `${year}年${Number(month)}月${Number(date)}日`
}

function calendarCells(month: string, weekStartsOn: 0 | 1): string[] {
  const [year, monthNumber] = month.split('-').map(Number)
  const first = new Date(Date.UTC(year, monthNumber - 1, 1, 12))
  const sundayOffset = (first.getUTCDay() - weekStartsOn + 7) % 7
  const firstCell = new Date(first)
  firstCell.setUTCDate(firstCell.getUTCDate() - sundayOffset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(firstCell)
    date.setUTCDate(firstCell.getUTCDate() + index)
    return utcDateKey(date)
  })
}

function firstOfMonth(day: string): string {
  return `${day.slice(0, 7)}-01`
}

function shiftMonth(day: string, amount: number): string {
  const [year, month] = day.split('-').map(Number)
  return utcDateKey(new Date(Date.UTC(year, month - 1 + amount, 1, 12)))
}

function addDays(day: string, amount: number): string {
  const [year, month, date] = day.split('-').map(Number)
  const value = new Date(Date.UTC(year, month - 1, date, 12))
  value.setUTCDate(value.getUTCDate() + amount)
  return utcDateKey(value)
}

function nearestTime(value: string): string {
  if (!/^\d{2}:\d{2}$/.test(value)) return '09:00'
  const [hour, minute] = value.split(':').map(Number)
  const rounded = Math.min(95, Math.max(0, Math.round((hour * 60 + minute) / 15)))
  return TIMES[rounded]
}

function utcDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
