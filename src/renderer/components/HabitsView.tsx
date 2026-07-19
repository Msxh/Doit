import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Check, ChevronDown, Flame, LayoutGrid, MoreHorizontal, Pencil, Plus, RotateCcw, SmilePlus, Trash2, X, Zap } from 'lucide-react'
import type { CreateHabitInput, HabitCheckInDTO, HabitDTO } from '../../shared/types'
import { isHabitScheduledOn } from '../../shared/habitSchedule'
import { addCalendarDays } from '../../shared/zonedDate'
import { unwrap } from '../api'
import { trapModalKeyDown } from '../dialogFocus'
import { localDayKey as localDateKey, useLocalDayKey } from '../useLocalDay'
import { useConfirmDialog } from './ConfirmDialog'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'

interface HabitsViewProps { onError: (message: string) => void }
type HabitFormTarget = { mode: 'create' } | { mode: 'edit'; habit: HabitDTO }
export type HabitCheckInTarget = { habit: HabitDTO; localDate: string; existing: HabitCheckInDTO | null }

export default function HabitsView({ onError }: HabitsViewProps) {
  const queryClient = useQueryClient()
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [formTarget, setFormTarget] = useState<HabitFormTarget | null>(null)
  const [checkInTarget, setCheckInTarget] = useState<HabitCheckInTarget | null>(null)
  const [month, setMonth] = useState(() => new Date())
  const [emptySelectedDate, setEmptySelectedDate] = useState<string | null>(null)
  const [selectedCheckInDate, setSelectedCheckInDate] = useState<string | null>(null)
  const [headerMenu, setHeaderMenu] = useState<'scope' | 'view' | 'more' | null>(null)
  const scopeMenuTrigger = useRef<HTMLButtonElement>(null)
  const viewMenuTrigger = useRef<HTMLButtonElement>(null)
  const moreMenuTrigger = useRef<HTMLButtonElement>(null)
  const habitsQuery = useQuery({ queryKey: ['habits', showArchived], queryFn: async () => unwrap(await window.doit.habits.list(showArchived)) })
  const habits = habitsQuery.data ?? []
  const isTickTickEmpty = !habitsQuery.isLoading && !habitsQuery.isError && habits.length === 0
  const today = useLocalDayKey()
  const [listDate, setListDate] = useState(today)
  const activeHabits = habits.filter((habit) => !habit.archivedAt && habit.showInToday)
  const dateHabits = activeHabits.filter((habit) => isHabitScheduledOn(habit.frequency, listDate))
  const visibleHabits = showArchived ? habits.filter((habit) => habit.archivedAt) : dateHabits
  const selected = visibleHabits.find((habit) => habit.id === selectedId) ?? null
  const weekHabit = selected ?? (showArchived ? visibleHabits[0] : activeHabits[0]) ?? null
  const nextListDate = addCalendarDays(listDate, 1)
  const listDateQuery = useQuery({ queryKey: ['habit-checkins', 'list-date', listDate, habits.map((habit) => habit.id)], queryFn: async () => (await Promise.all(habits.map(async (habit) => unwrap(await window.doit.habitCheckIns.list(habit.id, listDate, nextListDate))))).flat(), enabled: habits.length > 0 })
  const listDateByHabit = new Map((listDateQuery.data ?? []).map((item) => [item.habitId, item]))
  const statsYear = month.getFullYear()
  const yearStart = `${statsYear}-01-01`
  const yearEnd = `${statsYear + 1}-01-01`
  const detailCheckInRange = habitDetailCheckInRange(yearStart, yearEnd, today)
  const checkInsQuery = useQuery({ queryKey: ['habit-checkins', weekHabit?.id, detailCheckInRange.start, detailCheckInRange.end], queryFn: async () => unwrap(await window.doit.habitCheckIns.list(weekHabit!.id, detailCheckInRange.start, detailCheckInRange.end)), enabled: Boolean(weekHabit) })
  const statsQuery = useQuery({ queryKey: ['habit-stats', selected?.id, yearStart, yearEnd], queryFn: async () => unwrap(await window.doit.habits.stats(selected!.id, yearStart, yearEnd)), enabled: Boolean(selected) })
  const checkIns = checkInsQuery.data ?? []
  const monthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const monthCheckIns = checkIns.filter((item) => item.localDate.startsWith(monthPrefix) && item.completed)
  const scheduledMonthDays = selected ? scheduledDaysInMonth(selected, month, today) : 0
  const monthCompletionRate = scheduledMonthDays > 0 ? Math.round(monthCheckIns.length / scheduledMonthDays * 100) : 0
  const refresh = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['habits'] }),
    queryClient.invalidateQueries({ queryKey: ['habit-checkins'] }),
    queryClient.invalidateQueries({ queryKey: ['habit-stats'] }),
    queryClient.invalidateQueries({ queryKey: ['habit-list-stats'] }),
    queryClient.invalidateQueries({ queryKey: ['calendar'] })
  ])
  const run = async <T,>(action: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> => {
    try { const value = await action(); await refresh(); return { ok: true, value } }
    catch (error) { onError(error instanceof Error ? error.message : '习惯操作失败'); return { ok: false } }
  }
  const openCheckIn = (habit: HabitDTO, localDate = today) => {
    setSelectedCheckInDate(localDate)
    const existing = localDate === listDate ? listDateByHabit.get(habit.id) ?? null : checkIns.find((item) => item.habitId === habit.id && item.localDate === localDate) ?? null
    if (!habit.logsEnabled && habit.checkInMode !== 'manual') {
      if (habit.checkInMode === 'complete' && existing?.completed) void run(async () => unwrap(await window.doit.habitCheckIns.remove(habit.id, localDate)))
      else void run(async () => unwrap(await window.doit.habitCheckIns.set(habit.id, localDate, habit.checkInMode === 'auto' ? (existing?.amount ?? 0) + 1 : habit.targetAmount, existing?.note ?? '', existing?.mood ?? null)))
      return
    }
    setCheckInTarget({ habit, localDate, existing })
  }
  const selectHabit = (habitId: string) => {
    if (habitId !== selected?.id) setSelectedCheckInDate(null)
    setSelectedId(habitId)
  }

  return <section className={`habits-view${isTickTickEmpty ? ' habits-view-empty' : ''}`} aria-labelledby="habits-title">
    <header className="module-header habit-workspace-header"><div><h1 id="habits-title"><button ref={scopeMenuTrigger} className={`habit-scope-trigger${headerMenu === 'scope' ? ' active' : ''}`} type="button" aria-label="习惯范围" aria-haspopup="menu" aria-expanded={headerMenu === 'scope'} onClick={() => setHeaderMenu((menu) => menu === 'scope' ? null : 'scope')}>习惯<ChevronDown size={16} strokeWidth={1.7} aria-hidden="true" /></button></h1></div><div><button ref={viewMenuTrigger} className={`habit-header-icon${headerMenu === 'view' ? ' active' : ''}`} type="button" aria-label="习惯视图" aria-haspopup="menu" aria-expanded={headerMenu === 'view'} onClick={() => setHeaderMenu((menu) => menu === 'view' ? null : 'view')}><LayoutGrid size={17} /></button><button className="habit-header-icon" type="button" aria-label="新习惯" disabled={habitsQuery.isLoading || habitsQuery.isError} onClick={() => setFormTarget({ mode: 'create' })}><Plus size={20} /></button><button ref={moreMenuTrigger} className={`habit-header-icon${headerMenu === 'more' ? ' active' : ''}`} type="button" aria-label={showArchived ? '隐藏已归档' : '显示已归档'} aria-haspopup="menu" aria-expanded={headerMenu === 'more'} onClick={() => setHeaderMenu((menu) => menu === 'more' ? null : 'more')}><MoreHorizontal size={20} /></button></div></header>
    {headerMenu === 'scope' && scopeMenuTrigger.current && <FloatingMenu anchor={scopeMenuTrigger.current} treeId="habit-header-scope" placement="bottom-start" className="habit-scope-menu" label="习惯范围" onClose={() => setHeaderMenu(null)}><div className="task-focus-options"><button type="button" role="menuitemradio" aria-checked={!showArchived} onClick={() => { setShowArchived(false); setHeaderMenu(null) }}><span>坚持中</span>{!showArchived && <Check size={15} aria-hidden="true" />}</button><button type="button" role="menuitemradio" aria-checked={showArchived} onClick={() => { setShowArchived(true); setHeaderMenu(null) }}><span>已归档</span>{showArchived && <Check size={15} aria-hidden="true" />}</button></div></FloatingMenu>}
    {headerMenu === 'view' && viewMenuTrigger.current && <FloatingMenu anchor={viewMenuTrigger.current} treeId="habit-header-view" className="habit-header-menu" label="习惯视图" onClose={() => setHeaderMenu(null)}><div className="task-focus-options"><button type="button" role="menuitemradio" aria-checked={!showArchived} onClick={() => { setShowArchived(false); setHeaderMenu(null) }}><LayoutGrid size={16} />今日习惯</button><button type="button" role="menuitemradio" aria-checked={showArchived} onClick={() => { setShowArchived(true); setHeaderMenu(null) }}><Archive size={16} />已归档</button></div></FloatingMenu>}
    {headerMenu === 'more' && moreMenuTrigger.current && <FloatingMenu anchor={moreMenuTrigger.current} treeId="habit-header-more" className="habit-header-menu" label="更多习惯操作" onClose={() => setHeaderMenu(null)}><div className="task-focus-options"><button type="button" role="menuitem" onClick={() => { setFormTarget({ mode: 'create' }); setHeaderMenu(null) }}><Plus size={16} />新习惯</button><button type="button" role="menuitem" onClick={() => { setShowArchived((value) => !value); setHeaderMenu(null) }}><Archive size={16} />{showArchived ? '返回今日习惯' : '查看已归档'}</button></div></FloatingMenu>}
    {isTickTickEmpty ? <TickTickHabitEmpty today={today} selectedDate={emptySelectedDate ?? today} onSelectDate={setEmptySelectedDate} /> : <div className="habits-layout">
      <div className="habit-list-card">
        {weekHabit && <HabitWeekStrip habit={weekHabit} checkIns={checkIns} today={today} selectedDate={listDate} onSelectDate={setListDate} />}
        {!showArchived && <div className="habit-filter-date"><span>{habitDateLabel(listDate)}</span><button type="button" aria-label="回到今天" onClick={() => setListDate(today)} disabled={listDate === today}><X size={12} /></button></div>}
        {habitsQuery.isLoading && <div className="habit-query-state"><span className="spinner" />正在读取习惯</div>}
        {habitsQuery.isError && <div className="habit-query-state error" role="alert"><span>习惯读取失败</span><button type="button" onClick={() => void habitsQuery.refetch()}>重试</button></div>}
        {!habitsQuery.isLoading && !habitsQuery.isError && visibleHabits.map((habit) => <HabitListItem key={habit.id} habit={habit} active={habit.id === selected?.id} checkIn={listDateByHabit.get(habit.id) ?? null} statsYear={statsYear} onSelect={() => selectHabit(habit.id)} onCheckIn={() => openCheckIn(habit, listDate)} />)}
        {!habitsQuery.isLoading && !habitsQuery.isError && habits.length === 0 && <div className="habit-empty"><SmilePlus size={32} /><strong>从一个小习惯开始</strong><span>每天打卡，Doit 会为你保存连续记录。</span><button className="primary-button" onClick={() => setFormTarget({ mode: 'create' })}>创建习惯</button></div>}
      </div>

      {selected && <div className="habit-detail-card">
        <>
          <header><div className="habit-detail-title" style={{ '--habit-color': selected.color } as React.CSSProperties}><span>{selected.icon}</span><div><h2>{selected.name}</h2><p>{selected.encouragement || '坚持今天这一小步'}</p></div></div><div><button type="button" title="编辑习惯" aria-label="编辑习惯" onClick={() => setFormTarget({ mode: 'edit', habit: selected })}><Pencil size={16} /></button>{selected.archivedAt ? <button type="button" title="恢复习惯" aria-label="恢复习惯" onClick={() => void run(async () => unwrap(await window.doit.habits.restore(selected.id)))}><RotateCcw size={16} /></button> : <button type="button" title="归档习惯" aria-label="归档习惯" onClick={() => void run(async () => unwrap(await window.doit.habits.archive(selected.id)))}><Archive size={16} /></button>}<button type="button" title="删除习惯" aria-label="删除习惯" onClick={() => void (async () => { if (await confirmAction({ title: '删除习惯', message: `删除“${selected.name}”会同时永久删除全部打卡记录。`, confirmLabel: '删除', tone: 'danger' })) await run(async () => { unwrap(await window.doit.habits.remove(selected.id)); setSelectedId(null) }) })()}><Trash2 size={16} /></button></div></header>
          <div className="habit-stats"><div><Check size={17} /><span>月打卡</span><strong>{monthCheckIns.length} 天</strong></div><div><Zap size={17} /><span>累计量</span><strong>{statsQuery.data?.totalAmount ?? 0} <small>{selected.unit}</small></strong></div><div><span>月完成率</span><strong>{monthCompletionRate} <small>%</small></strong></div><div><Flame size={17} /><span>当前连续</span><strong>{statsQuery.data?.currentStreak ?? 0} 天</strong></div></div>
          <div className="habit-goal-card"><div><strong>{monthCheckIns.length}/{scheduledMonthDays || '—'}</strong><span>本月目标进度</span></div><span>{scheduledMonthDays > monthCheckIns.length ? `距离达成还有 ${scheduledMonthDays - monthCheckIns.length} 天` : '本月目标已完成'}</span></div>
          <HabitMonth habit={selected} month={month} checkIns={checkIns} today={today} selectedDate={selectedCheckInDate ?? today} onMonthChange={setMonth} onSelectDate={(date) => openCheckIn(selected, date)} />
          <HabitHeatmap year={statsYear} checkIns={checkIns} color={selected.color} target={selected.targetAmount} />
          <div className="habit-log-list"><h3>最近日志</h3>{checkIns.filter((item) => item.note || item.mood).slice(-6).reverse().map((item) => <article key={item.id}><time>{item.localDate}</time><span>{item.mood ? `${moodEmoji(item.mood)} ` : ''}{item.note || '已打卡'}</span></article>)}{!checkIns.some((item) => item.note || item.mood) && <p>打卡时可以写下感受和进展。</p>}</div>
        </>
      </div>}
    </div>}
    {formTarget && <HabitForm key={formTarget.mode === 'edit' ? formTarget.habit.id : 'create'} initial={formTarget.mode === 'edit' ? formTarget.habit : null} onClose={() => setFormTarget(null)} onSave={async (input) => {
      const result = await run(async () => formTarget.mode === 'edit' ? unwrap(await window.doit.habits.update(formTarget.habit.id, input)) : unwrap(await window.doit.habits.create(input)))
      if (result.ok) { setSelectedId(result.value.id); setFormTarget(null) }
    }} />}
    {checkInTarget && <HabitCheckInDialog target={checkInTarget} onClose={() => setCheckInTarget(null)} onSave={async (amount, note, mood) => {
      const result = await run(async () => unwrap(await window.doit.habitCheckIns.set(checkInTarget.habit.id, checkInTarget.localDate, amount, note, mood)))
      if (result.ok) setCheckInTarget(null)
    }} onRemove={checkInTarget.existing ? async () => {
      const result = await run(async () => unwrap(await window.doit.habitCheckIns.remove(checkInTarget.habit.id, checkInTarget.localDate)))
      if (result.ok) setCheckInTarget(null)
    } : undefined} />}
    {confirmDialog}
  </section>
}

export function habitDetailCheckInRange(yearStart: string, yearEnd: string, today: string): { start: string; end: string } {
  const weekStart = habitWeekStart(today)
  const tomorrow = addCalendarDays(today, 1)
  return { start: weekStart < yearStart ? weekStart : yearStart, end: tomorrow > yearEnd ? tomorrow : yearEnd }
}

function habitWeekStart(today: string) {
  const current = new Date(`${today}T00:00:00`)
  return addCalendarDays(today, -((current.getDay() + 6) % 7))
}

function TickTickHabitEmpty({ today, selectedDate, onSelectDate }: { today: string; selectedDate: string; onSelectDate: (date: string) => void }) {
  const weekStart = new Date(`${habitWeekStart(today)}T00:00:00`)
  const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + index)
    const key = localDateKey(date)
    return { label: weekdays[index], date: date.getDate(), key, selected: key === selectedDate }
  })
  const selected = new Date(`${selectedDate}T00:00:00`)
  const selectedLabel = `${selected.getMonth() + 1}月${selected.getDate()}日`

  return <div className="ticktick-habit-empty" data-testid="ticktick-habit-empty">
    <div className="ticktick-habit-week" aria-label="习惯周视图">{days.map((day) => <button key={`${day.label}-${day.date}`} type="button" className={day.selected ? 'today' : ''} aria-label={`${day.label} ${day.date}日`} aria-pressed={day.selected} onClick={() => onSelectDate(day.key)}><span>{day.label}</span><strong>{day.date}</strong><i aria-hidden="true" /></button>)}</div>
    <div className="ticktick-habit-selected-date"><span aria-hidden="true">⌁</span><span>{selectedLabel}</span><button type="button" aria-label="回到今天" onClick={() => onSelectDate(today)}><X size={12} /></button></div>
    <div className="ticktick-habit-empty-content"><TickTickHabitArtwork /><strong>你这一天没有习惯</strong><span>坚持让我们闪闪发光</span></div>
  </div>
}

function TickTickHabitArtwork() {
  return <svg className="ticktick-habit-artwork" viewBox="0 0 176 132" aria-hidden="true">
    <path d="M13 51c13-31 47-41 81-31 24 7 45 2 60 21 18 24-4 59-38 64-24 4-37 25-63 14-22-10-53-38-40-68Z" fill="#f8eef0" />
    <rect x="18" y="36" width="58" height="37" rx="6" fill="#fff" stroke="#603646" strokeWidth="2" />
    <circle cx="35" cy="51" r="8" fill="#f4a9b7" /><path d="M35 46v5l4 2" stroke="#8e4557" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M49 47h18M49 55h12" stroke="#ea8194" strokeWidth="3" strokeLinecap="round" />
    <circle cx="122" cy="79" r="31" fill="#f19cac" /><circle cx="122" cy="79" r="25" fill="#fff" stroke="#6b3345" strokeWidth="3" />
    <path d="M122 62v18l10 8" stroke="#6b3345" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m101 55-9-11M143 54l9-11M92 89l-10 8M151 91l10 7" stroke="#f19cac" strokeWidth="7" strokeLinecap="round" />
    <path d="m82 24 3 5 5 2-5 3-3 5-2-5-5-3 5-2ZM76 82l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="#63374a" />
  </svg>
}

function HabitWeekStrip({ habit, checkIns, today, selectedDate, onSelectDate }: { habit: HabitDTO; checkIns: HabitCheckInDTO[]; today: string; selectedDate: string; onSelectDate: (date: string) => void }) {
  const byDate = new Map(checkIns.map((item) => [item.localDate, item]))
  const weekStart = new Date(`${habitWeekStart(today)}T00:00:00`)
  const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + index)
    const key = localDateKey(date)
    const checkIn = byDate.get(key)
    return { key, day: date.getDate(), weekday: weekdays[index], completed: Boolean(checkIn?.completed), enabled: isHabitScheduledOn(habit.frequency, key) && !habit.archivedAt }
  })
  return <div className="habit-week-strip" aria-label="习惯本周打卡">{days.map((day) => <button key={day.key} type="button" disabled={!day.enabled} className={`${day.key === today ? ' today' : ''}${day.key === selectedDate ? ' selected' : ''}${day.completed ? ' completed' : ''}`} aria-label={`本周打卡日期 ${day.key}`} aria-pressed={day.key === selectedDate} onClick={() => onSelectDate(day.key)}><span>{day.weekday}</span><strong>{day.day}</strong><i aria-hidden="true">{day.completed ? <Check size={14} strokeWidth={2.5} /> : ''}</i></button>)}</div>
}

function HabitListItem({ habit, active, checkIn, statsYear, onSelect, onCheckIn }: { habit: HabitDTO; active: boolean; checkIn: HabitCheckInDTO | null; statsYear: number; onSelect: () => void; onCheckIn: () => void }) {
  const statsQuery = useQuery({ queryKey: ['habit-list-stats', habit.id, statsYear], queryFn: async () => unwrap(await window.doit.habits.stats(habit.id, `${statsYear}-01-01`, `${statsYear + 1}-01-01`)) })
  const completed = Boolean(checkIn?.completed)
  const completion = completed && habit.checkedStyle === 'icon' ? habit.icon : completed ? <Check size={12} strokeWidth={2.7} /> : checkIn ? `${checkIn.amount}` : ''
  return <article className={`habit-row${active ? ' selected' : ''}${habit.archivedAt ? ' archived' : ''}`} onClick={onSelect}>
    <button type="button" className="habit-icon" style={{ '--habit-color': habit.color } as React.CSSProperties} aria-label={`选择${habit.name}`}><span>{habit.icon}</span></button>
    <div className="habit-row-copy"><strong>{habit.name}</strong><div className="habit-row-metrics"><span aria-label={`累计打卡 ${statsQuery.data?.completedDays ?? 0}天`}><Zap size={12} />{statsQuery.data?.completedDays ?? 0}天</span><span aria-label={`当前连续 ${statsQuery.data?.currentStreak ?? 0}天`}><Flame size={12} />{statsQuery.data?.currentStreak ?? 0}天</span></div></div>
    {!habit.archivedAt && <button type="button" className={`habit-check${completed ? ' completed' : ''}`} aria-label={`打卡 ${habit.name}`} onClick={(event) => { event.stopPropagation(); onCheckIn() }}>{completion}</button>}
  </article>
}

function habitDateLabel(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00`)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function scheduledDaysInMonth(habit: HabitDTO, month: Date, today: string) {
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(month.getFullYear(), month.getMonth(), index + 1)
    const key = localDateKey(date)
    return key <= today && isHabitScheduledOn(habit.frequency, key)
  }).filter(Boolean).length
}

function HabitMonth({ habit, month, checkIns, today, selectedDate, onMonthChange, onSelectDate }: { habit: HabitDTO; month: Date; checkIns: HabitCheckInDTO[]; today: string; selectedDate: string; onMonthChange: (date: Date) => void; onSelectDate: (date: string) => void }) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1)
  const gridStart = new Date(start); gridStart.setDate(1 - ((start.getDay() + 6) % 7))
  const byDate = new Map(checkIns.map((item) => [item.localDate, item]))
  return <div className="habit-month"><header><button type="button" aria-label="上个月" onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><strong>{month.getFullYear()}年{month.getMonth() + 1}月</strong><button type="button" aria-label="下个月" onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button></header><div className="habit-month-weekdays">{['一', '二', '三', '四', '五', '六', '日'].map((day) => <span key={day}>{day}</span>)}</div><div className="habit-month-grid">{Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart); date.setDate(gridStart.getDate() + index)
    const key = localDateKey(date); const item = byDate.get(key); const outside = date.getMonth() !== month.getMonth()
    const enabled = key <= today && isHabitScheduledOn(habit.frequency, key) && !habit.archivedAt
    return <button key={key} type="button" disabled={!enabled} className={`${outside ? 'outside' : ''}${key === today ? ' today' : ''}${item?.completed ? ' completed' : ''}${key === selectedDate ? ' selected' : ''}`} style={item?.completed ? { '--habit-color': habit.color } as React.CSSProperties : undefined} aria-label={`打卡日期 ${key}`} aria-pressed={key === selectedDate} title={item ? `${item.amount}${habit.unit}` : key} onClick={() => onSelectDate(key)}><span>{date.getDate()}</span>{item?.completed && <i><Check size={10} strokeWidth={2.8} /></i>}</button>
  })}</div></div>
}

function HabitHeatmap({ year, checkIns, color, target }: { year: number; checkIns: HabitCheckInDTO[]; color: string; target: number }) {
  const byDate = new Map(checkIns.map((item) => [item.localDate, item]))
  const start = new Date(year, 0, 1)
  const days = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000)
  return <div className="habit-heatmap"><header><h3>{year} 年热力图</h3><span>少 <i /><i /><i /><i /> 多</span></header><div style={{ '--habit-color': color } as React.CSSProperties}>{Array.from({ length: days }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); const item = byDate.get(localDateKey(date)); const level = item?.amount ? Math.min(4, Math.max(1, Math.ceil(item.amount / Math.max(target, .01) * 4))) : 0; return <i key={index} className={`level-${level}`} title={`${localDateKey(date)} ${item?.amount ?? 0}`} /> })}</div></div>
}

function HabitForm({ initial, onClose, onSave }: { initial: HabitDTO | null; onClose: () => void; onSave: (input: CreateHabitInput) => Promise<void> }) {
  const today = localDateKey(new Date())
  const [name, setName] = useState(initial?.name ?? '')
  const [encouragement, setEncouragement] = useState(initial?.encouragement ?? '')
  const [icon, setIcon] = useState(initial?.icon ?? '🙂')
  const [color, setColor] = useState(initial?.color ?? '#5B8FF9')
  const [frequency, setFrequency] = useState<CreateHabitInput['frequency']>(initial?.frequency ?? { type: 'daily', target: 1, daysOfWeek: [], startDate: today, endDate: null })
  const [mode, setMode] = useState<NonNullable<CreateHabitInput['checkInMode']>>(initial?.checkInMode ?? 'complete')
  const [target, setTarget] = useState(initial?.targetAmount ?? 1)
  const [unit, setUnit] = useState(initial?.unit ?? '次')
  const [section, setSection] = useState<NonNullable<CreateHabitInput['section']>>(initial?.section ?? 'other')
  const [reminders, setReminders] = useState<string[]>(initial?.reminderTimes ?? [])
  const [showInToday, setShowInToday] = useState(initial?.showInToday ?? true)
  const [showInNext7, setShowInNext7] = useState(initial?.showInNext7 ?? true)
  const [logsEnabled, setLogsEnabled] = useState(initial?.logsEnabled ?? true)
  const [checkedStyle, setCheckedStyle] = useState<NonNullable<CreateHabitInput['checkedStyle']>>(initial?.checkedStyle ?? 'check')
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const endMode = frequency?.endDate ? 'date' : 'forever'
  const updateFrequency = (patch: Partial<NonNullable<CreateHabitInput['frequency']>>) => setFrequency({ ...(frequency ?? { type: 'daily', target: 1, daysOfWeek: [] }), ...patch })
  const close = () => { if (!savingRef.current) onClose() }

  return <div className="module-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><form className="module-dialog habit-form" role="dialog" aria-modal="true" aria-label={initial ? '编辑习惯' : '添加习惯'} aria-busy={saving} onKeyDown={(event) => trapModalKeyDown(event, close)} onSubmit={(event) => {
    event.preventDefault()
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    void onSave({ name, encouragement, icon, color, frequency, checkInMode: mode, targetAmount: target, unit, section, reminderTimes: reminders, showInToday, showInNext7, logsEnabled, checkedStyle }).finally(() => {
      savingRef.current = false
      setSaving(false)
    })
  }}>
    <h2>{initial ? '编辑习惯' : '添加习惯'}</h2>
    <div className="habit-form-identity"><div><input aria-label="图标" value={icon} maxLength={64} disabled={saving} onChange={(event) => setIcon(event.target.value)} /><input aria-label="颜色" type="color" value={color} disabled={saving} onChange={(event) => setColor(event.target.value)} /></div><div><input aria-label="习惯名称" value={name} disabled={saving} onChange={(event) => setName(event.target.value)} placeholder="每天进步一点点" required autoFocus /><input aria-label="鼓励语" value={encouragement} disabled={saving} onChange={(event) => setEncouragement(event.target.value)} placeholder="给自己一句鼓励（可选）" /></div></div>
    <label><span>频率</span><SettingsSelect className="habit-form-select" ariaLabel="频率" value={frequency?.type ?? 'daily'} disabled={saving} onChange={(value) => {
      const type = value as NonNullable<CreateHabitInput['frequency']>['type']
      updateFrequency({ type, target: 1, daysOfWeek: type === 'specific-days' ? [1, 2, 3, 4, 5] : [], intervalDays: type === 'interval' ? frequency?.intervalDays ?? 2 : undefined, startDate: type === 'interval' ? frequency?.startDate ?? today : frequency?.startDate })
    }} options={[{ value: 'daily', label: '每天' }, { value: 'weekly', label: '每周目标' }, { value: 'specific-days', label: '指定星期' }, { value: 'interval', label: '按时间间隔' }]} /></label>
    {frequency?.type === 'weekly' && <label><span>每周次数</span><input type="number" min="1" max="7" value={frequency.target} disabled={saving} onChange={(event) => updateFrequency({ target: Number(event.target.value) })} /></label>}
    {frequency?.type === 'specific-days' && <div className="habit-week-picker" aria-label="指定星期">{['日', '一', '二', '三', '四', '五', '六'].map((day, index) => <button type="button" disabled={saving} className={frequency.daysOfWeek.includes(index) ? 'active' : ''} key={day} onClick={() => updateFrequency({ daysOfWeek: frequency.daysOfWeek.includes(index) ? frequency.daysOfWeek.filter((item) => item !== index) : [...frequency.daysOfWeek, index] })}>{day}</button>)}</div>}
    {frequency?.type === 'interval' && <label><span>每隔天数</span><input aria-label="时间间隔天数" type="number" min="1" max="3650" value={frequency.intervalDays ?? 2} disabled={saving} onChange={(event) => updateFrequency({ intervalDays: Number(event.target.value) })} /></label>}
    <label><span>目标</span><SettingsSelect className="habit-form-select" ariaLabel="目标" value={mode} disabled={saving} onChange={(value) => setMode(value as NonNullable<CreateHabitInput['checkInMode']>)} options={[{ value: 'complete', label: '当天完成打卡' }, { value: 'auto', label: '每次点击累计' }, { value: 'manual', label: '手动记录数量' }]} /></label>
    <div className="habit-target"><label><span>目标值</span><input type="number" min="0.1" step="0.1" value={target} disabled={saving} onChange={(event) => setTarget(Number(event.target.value))} /></label><label><span>单位</span><input value={unit} disabled={saving} onChange={(event) => setUnit(event.target.value)} /></label></div>
    <label><span>开始日期</span><input type="date" value={frequency?.startDate ?? today} disabled={saving} onChange={(event) => updateFrequency({ startDate: event.target.value })} /></label>
    <label><span>坚持天数</span><SettingsSelect className="habit-form-select" ariaLabel="坚持天数" value={endMode} disabled={saving} onChange={(value) => updateFrequency({ endDate: value === 'forever' ? null : frequency?.endDate ?? frequency?.startDate ?? today })} options={[{ value: 'forever', label: '永远' }, { value: 'date', label: '截止日期' }]} /></label>
    {endMode === 'date' && <label><span>截止日期</span><input type="date" min={frequency?.startDate ?? today} value={frequency?.endDate ?? today} disabled={saving} onChange={(event) => updateFrequency({ endDate: event.target.value })} /></label>}
    <label><span>所属分组</span><SettingsSelect className="habit-form-select" ariaLabel="所属分组" value={section} disabled={saving} onChange={(value) => setSection(value as NonNullable<CreateHabitInput['section']>)} options={[{ value: 'morning', label: '早晨' }, { value: 'afternoon', label: '下午' }, { value: 'evening', label: '晚上' }, { value: 'other', label: '其他' }]} /></label>
    <label><span>提醒</span><input type="time" aria-label="添加提醒时间" disabled={saving} onChange={(event) => { if (event.target.value && !reminders.includes(event.target.value)) setReminders([...reminders, event.target.value].sort()) }} /></label>
    {reminders.length > 0 && <div className="habit-reminder-chips">{reminders.map((time) => <button type="button" disabled={saving} key={time} onClick={() => setReminders(reminders.filter((item) => item !== time))}>{time} ×</button>)}</div>}
    <div className="habit-form-options"><label><input type="checkbox" checked={logsEnabled} disabled={saving} onChange={(event) => setLogsEnabled(event.target.checked)} />自动弹出打卡日志</label><label><input type="checkbox" checked={showInToday} disabled={saving} onChange={(event) => setShowInToday(event.target.checked)} />显示在今天</label><label><input type="checkbox" checked={showInNext7} disabled={saving} onChange={(event) => setShowInNext7(event.target.checked)} />显示在最近7天</label><div className="habit-completion-style"><span>完成样式</span><SettingsSelect className="habit-form-select" ariaLabel="完成样式" value={checkedStyle} disabled={saving} onChange={(value) => setCheckedStyle(value as NonNullable<CreateHabitInput['checkedStyle']>)} options={[{ value: 'check', label: '勾选' }, { value: 'icon', label: '习惯图标' }]} /></div></div>
    <footer><button className="primary-button" type="submit" disabled={saving}>{saving ? '保存中…' : '保存'}</button><button type="button" disabled={saving} onClick={close}>取消</button></footer>
  </form></div>
}

export function HabitCheckInDialog({ target, onClose, onSave, onRemove }: { target: HabitCheckInTarget; onClose: () => void; onSave: (amount: number, note: string, mood: HabitCheckInDTO['mood']) => Promise<void>; onRemove?: () => Promise<void> }) {
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const { habit, localDate, existing } = target
  const [amount, setAmount] = useState(() => habit.checkInMode === 'auto'
    ? (existing?.amount ?? 0) + 1
    : existing?.amount ?? habit.targetAmount)
  const [note, setNote] = useState(existing?.note ?? '')
  const [mood, setMood] = useState<HabitCheckInDTO['mood']>(existing?.mood ?? null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const close = () => { if (!busyRef.current) onClose() }
  const save = async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try { await onSave(amount, note, mood) }
    finally { busyRef.current = false; setBusy(false) }
  }
  const remove = async () => {
    if (!onRemove || busyRef.current || !await confirmAction({ title: '删除打卡记录', message: `${localDate} 的打卡记录将被永久删除。`, confirmLabel: '删除', tone: 'danger' })) return
    busyRef.current = true
    setBusy(true)
    try { await onRemove() }
    finally { busyRef.current = false; setBusy(false) }
  }
  return <><div className="module-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><form className="module-dialog habit-checkin-dialog" role="dialog" aria-modal="true" aria-label={`打卡 ${habit.name}`} aria-busy={busy} onKeyDown={(event) => trapModalKeyDown(event, close)} onSubmit={(event) => { event.preventDefault(); void save() }}>
    <header style={{ '--habit-color': habit.color } as React.CSSProperties}><span>{habit.icon}</span><div><h2>{habit.name}</h2><p>{localDate}</p></div></header>
    {habit.checkInMode === 'manual' && <label>记录数量<div><input autoFocus type="number" min="0" step="0.1" value={amount} disabled={busy} onChange={(event) => setAmount(Number(event.target.value))} /><span>{habit.unit}</span></div></label>}
    {habit.checkInMode === 'auto' && <p className="habit-auto-copy">本次打卡将累计 +1 {habit.unit}</p>}
    {habit.logsEnabled && <label>打卡日志<textarea autoFocus={habit.checkInMode !== 'manual'} value={note} maxLength={5000} disabled={busy} onChange={(event) => setNote(event.target.value)} placeholder="记录今天的感受和进展" /></label>}
    <fieldset disabled={busy}><legend>今天感觉如何？</legend><div className="habit-mood-picker">{(['great', 'good', 'neutral', 'bad'] as const).map((value, index) => <button type="button" autoFocus={habit.checkInMode !== 'manual' && !habit.logsEnabled && index === 0} key={value} className={mood === value ? 'active' : ''} aria-pressed={mood === value} onClick={() => setMood(mood === value ? null : value)}><span>{moodEmoji(value)}</span>{moodLabel(value)}</button>)}</div></fieldset>
    <footer>{onRemove && <button className="danger-button" type="button" disabled={busy} onClick={() => void remove()}>删除记录</button>}<span /><button className="primary-button" type="submit" disabled={busy}>{busy ? '保存中…' : '保存'}</button><button type="button" disabled={busy} onClick={close}>取消</button></footer>
  </form></div>{confirmDialog}</>
}

function moodEmoji(mood: NonNullable<HabitCheckInDTO['mood']>): string { return mood === 'great' ? '😄' : mood === 'good' ? '🙂' : mood === 'neutral' ? '😐' : '😔' }
function moodLabel(mood: NonNullable<HabitCheckInDTO['mood']>): string { return mood === 'great' ? '很好' : mood === 'good' ? '不错' : mood === 'neutral' ? '一般' : '低落' }
