import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChartPie, ChevronDown, ChevronLeft, ChevronRight, CirclePause, CirclePlay, Link2, Maximize2, Minimize2, MoreHorizontal, Pencil, Plus, RotateCcw, Scan, SlidersHorizontal, Square, Trash2, X } from 'lucide-react'
import type { CreateFocusRecordInput, FocusPhase, FocusPresetDTO, FocusRecordDTO, FocusSettingsDTO, FocusStatsDTO, HabitDTO, TaskDTO, TimeFormat } from '../../shared/types'
import { focusElapsedSeconds } from '../../shared/focusTime'
import { unwrap } from '../api'
import { trapModalKeyDown } from '../dialogFocus'
import { timeFormatOptions } from '../timeFormat'
import { localMonthWindow, useLocalDayKey } from '../useLocalDay'
import FloatingMenu from './FloatingMenu'
import SettingsSelect from './SettingsSelect'

interface FocusViewProps {
  tasks: TaskDTO[]
  habits: HabitDTO[]
  settings?: FocusSettingsDTO
  timeFormat?: TimeFormat
  onError: (message: string) => void
  onOpenSettings?: () => void
  onFocusMinutesChange?: (minutes: number) => Promise<void>
  onFocusSettingsChange?: (patch: Partial<FocusSettingsDTO>) => Promise<void>
}

export default function FocusView({ tasks, habits, settings, timeFormat = 'system', onError, onOpenSettings, onFocusMinutesChange, onFocusSettingsChange }: FocusViewProps) {
  const queryClient = useQueryClient()
  const [now, setNow] = useState(Date.now())
  const [mode, setMode] = useState<'pomodoro' | 'stopwatch'>('pomodoro')
  const [phase, setPhase] = useState<FocusPhase>('focus')
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [manualOpen, setManualOpen] = useState(false)
  const [commonFocusOpen, setCommonFocusOpen] = useState(false)
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null)
  const [editingRecord, setEditingRecord] = useState<FocusRecordDTO | null>(null)
  const [moreAnchor, setMoreAnchor] = useState<HTMLButtonElement | null>(null)
  const [immersive, setImmersive] = useState(false)
  const [miniMode, setMiniMode] = useState(false)
  const [statisticsOpen, setStatisticsOpen] = useState(false)
  const [durationEditorOpen, setDurationEditorOpen] = useState(false)
  const [durationDraft, setDurationDraft] = useState('25')
  const [durationError, setDurationError] = useState('')
  const durationTriggerRef = useRef<HTMLButtonElement>(null)
  const todayKey = useLocalDayKey()
  const currentQuery = useQuery({ queryKey: ['focus', 'current'], queryFn: async () => unwrap(await window.doit.focus.current()) })
  const { start: monthStart, end: monthEnd } = useMemo(() => localMonthWindow(todayKey), [todayKey])
  const recordsQuery = useQuery({ queryKey: ['focus', 'records', monthStart, monthEnd], queryFn: async () => unwrap(await window.doit.focus.records(monthStart, monthEnd)) })
  const statsQuery = useQuery({ queryKey: ['focus', 'stats', monthStart, monthEnd], queryFn: async () => unwrap(await window.doit.focus.stats(monthStart, monthEnd)) })
  const totalStatsQuery = useQuery({ queryKey: ['focus', 'stats', 'all'], queryFn: async () => unwrap(await window.doit.focus.stats('1970-01-01T00:00:00.000Z', monthEnd)) })
  const session = currentQuery.data ?? null
  const commonFocusPresets = settings?.commonFocusPresets ?? []
  const selectedPreset = commonFocusPresets.find((preset) => preset.id === selectedPresetId) ?? null
  const recentDailyStats = (statsQuery.data?.daily ?? []).slice(-14)
  const hasRecentFocusStats = recentDailyStats.some((day) => day.seconds > 0)
  const previousSessionRef = useRef<typeof session>(null)
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  useEffect(() => {
    const previousSession = previousSessionRef.current
    if (session) {
      setMode(session.mode)
      setPhase(session.phase)
    } else if (previousSession?.mode === 'pomodoro' && previousSession.phase !== 'focus') {
      setMode('pomodoro')
      setPhase('focus')
    }
    previousSessionRef.current = session
  }, [session?.id, session?.mode, session?.phase])

  const elapsed = session ? focusElapsedSeconds(session, now) : 0
  const idleTargetSeconds = mode === 'pomodoro'
    ? (phase === 'focus' ? selectedPreset?.mode === 'pomodoro' && selectedPreset.minutes ? selectedPreset.minutes : settings?.focusMinutes ?? 25 : phase === 'long-break' ? settings?.longBreakMinutes ?? 15 : settings?.shortBreakMinutes ?? 5) * 60
    : 0
  const remaining = session
    ? session.targetSeconds === null ? elapsed : Math.max(0, session.targetSeconds - elapsed)
    : idleTargetSeconds
  const progress = session?.targetSeconds ? Math.min(1, elapsed / session.targetSeconds) : 0
  const todayStats = statsQuery.data?.daily.find((day) => day.date === todayKey)
  const canEditDuration = !session && mode === 'pomodoro' && phase === 'focus' && Boolean(onFocusMinutesChange)

  const refresh = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['focus'] }),
    queryClient.invalidateQueries({ queryKey: ['calendar'] })
  ])
  const run = async (action: () => Promise<unknown>) => { try { await action(); await refresh(); return true } catch (error) { onError(error instanceof Error ? error.message : '专注操作失败'); return false } }
  const start = () => run(async () => {
    const [linkKind, linkId] = link ? link.split(':') as ['task' | 'habit', string] : [undefined, undefined]
    const targetSeconds = mode === 'pomodoro' && phase === 'focus' && selectedPreset?.mode === 'pomodoro' && selectedPreset.minutes ? selectedPreset.minutes * 60 : undefined
    unwrap(await window.doit.focus.start({ mode, phase: mode === 'pomodoro' ? phase : 'focus', linkKind, linkId, targetSeconds, note: note.trim() || undefined }))
    setNote('')
  })
  const openDurationEditor = () => {
    setDurationDraft(String(settings?.focusMinutes ?? 25))
    setDurationError('')
    setDurationEditorOpen(true)
  }
  const saveDuration = async (event: React.FormEvent) => {
    event.preventDefault()
    const minutes = Number(durationDraft)
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180) { setDurationError('请输入 5–180 分钟'); return }
    try {
      await onFocusMinutesChange?.(minutes)
      setSelectedPresetId(null)
      setDurationEditorOpen(false)
    } catch (error) {
      setDurationError(error instanceof Error ? error.message : '保存专注时长失败')
    }
  }

  return (
    <section className="focus-view" aria-labelledby="focus-title">
      <header className="module-header focus-header"><h1 id="focus-title">番茄专注</h1><div className="focus-mode-tabs" role="tablist" aria-label="专注模式">
        <button role="tab" aria-selected={mode === 'pomodoro'} tabIndex={mode === 'pomodoro' ? 0 : -1} className={mode === 'pomodoro' ? 'active' : ''} disabled={Boolean(session)} onClick={() => { setMode('pomodoro'); setSelectedPresetId(null) }}>番茄计时</button>
        <button role="tab" aria-selected={mode === 'stopwatch'} tabIndex={mode === 'stopwatch' ? 0 : -1} className={mode === 'stopwatch' ? 'active' : ''} disabled={Boolean(session)} onClick={() => { setMode('stopwatch'); setSelectedPresetId(null) }}>正计时</button>
      </div><div className="focus-header-actions"><button className="focus-header-action" type="button" onClick={() => setCommonFocusOpen(true)} aria-label="添加常用专注"><Plus size={20} /></button><button className="focus-header-action focus-more" type="button" onClick={(event) => setMoreAnchor(moreAnchor ? null : event.currentTarget)} aria-label="更多专注操作" aria-haspopup="menu" aria-expanded={Boolean(moreAnchor)}><MoreHorizontal size={20} /></button></div></header>
      {moreAnchor && <FloatingMenu anchor={moreAnchor} treeId="focus-more" className="focus-more-menu" label="专注更多操作" onClose={() => setMoreAnchor(null)}>
        <button type="button" role="menuitem" onClick={() => { setMoreAnchor(null); setImmersive(true) }}><Scan size={16} />沉浸模式</button>
        <button type="button" role="menuitem" onClick={() => { setMoreAnchor(null); setMiniMode(true) }}><Minimize2 size={16} />Mini 模式</button>
        <button type="button" role="menuitem" onClick={() => { setMoreAnchor(null); setStatisticsOpen(true) }}><ChartPie size={16} />统计</button>
        <button type="button" role="menuitem" onClick={() => { setMoreAnchor(null); onOpenSettings?.() }}><SlidersHorizontal size={16} />专注设置</button>
      </FloatingMenu>}
      <div className="focus-layout">
        <div className="focus-timer-card">
          {!session && <details className="focus-setup-disclosure"><summary>{link ? linkedName(link, tasks, habits) : selectedPreset?.name ?? (mode === 'pomodoro' ? phaseLabel(phase) : '专注')} <span>›</span></summary><div className="focus-setup-panel">
            {mode === 'pomodoro' && <div className="focus-phase-picker" role="group" aria-label="计时阶段">{([['focus', '专注'], ['short-break', '短休息'], ['long-break', '长休息']] as const).map(([value, label]) => <button key={value} className={phase === value ? 'active' : ''} onClick={() => { setPhase(value); setSelectedPresetId(null) }}>{label}</button>)}</div>}
            <div className="focus-setup"><div className="focus-setup-row"><span>关联</span><SettingsSelect className="focus-link-select" ariaLabel="关联任务或习惯" value={link} options={[{ value: '', label: '不关联' }, ...tasks.filter((task) => task.status === 'active').map((task) => ({ value: `task:${task.id}`, label: task.title, group: '任务' })), ...habits.filter((habit) => !habit.archivedAt).map((habit) => ({ value: `habit:${habit.id}`, label: habit.name, group: '习惯' }))]} onChange={setLink} /></div><label><span>专注笔记</span><input value={note} onChange={(event) => setNote(event.target.value)} maxLength={5000} placeholder="这一轮准备完成什么？" /></label></div>
          </div></details>}
          {!session && commonFocusPresets.length > 0 && <div className="focus-common-presets" role="group" aria-label="常用专注">{commonFocusPresets.map((preset) => <button type="button" key={preset.id} className={`focus-common-preset${selectedPreset?.id === preset.id ? ' active' : ''}`} aria-pressed={selectedPreset?.id === preset.id} onClick={() => { setMode(preset.mode); setPhase('focus'); setSelectedPresetId(preset.id) }}><span>{preset.icon}</span><span>{preset.name}</span>{preset.mode === 'pomodoro' && <small>{preset.minutes} 分钟</small>}</button>)}</div>}
          <div className="focus-clock" style={{ '--focus-progress': `${progress * 360}deg` } as React.CSSProperties}>
            <div>{canEditDuration ? <button ref={durationTriggerRef} className="focus-duration-trigger" type="button" aria-label="调整番茄专注时长" onClick={openDurationEditor}><strong>{formatFocusSeconds(remaining)}</strong></button> : <strong>{formatFocusSeconds(remaining)}</strong>}<span>{session ? phaseLabel(session.phase) : mode === 'pomodoro' ? phaseLabel(phase) : '准备开始'}</span></div>
          </div>
          {durationEditorOpen && durationTriggerRef.current && <FloatingMenu anchor={durationTriggerRef.current} treeId="focus-duration-editor" className="focus-duration-editor" label="调整番茄专注时长" role="dialog" autoFocus={false} onClose={() => setDurationEditorOpen(false)}><form onSubmit={(event) => void saveDuration(event)}><label><input autoFocus type="number" min="5" max="180" step="1" value={durationDraft} onChange={(event) => { setDurationDraft(event.target.value); setDurationError('') }} aria-label="番茄专注分钟" /><span>分钟</span></label><p>可选范围：5–180 分钟</p>{durationError && <p className="form-error" role="alert">{durationError}</p>}<footer><button className="primary-button" type="submit">确定</button><button type="button" onClick={() => setDurationEditorOpen(false)}>取消</button></footer></form></FloatingMenu>}
          {session ? (
            <div className="focus-running-copy"><strong>{session.linkedTitle ?? '未关联任务'}</strong><span>{session.status === 'paused' ? '已暂停' : session.targetSeconds && elapsed >= session.targetSeconds ? '本轮已完成' : '专注中'}</span></div>
          ) : null}
          <div className="focus-controls">
            {!session ? <div className="focus-start-state"><button className="primary-button focus-start" type="button" disabled={currentQuery.isLoading || currentQuery.isError} onClick={() => void start()}><CirclePlay size={19} />{currentQuery.isLoading ? '正在恢复…' : '开始'}</button>{currentQuery.isError && <p className="focus-recovery-error" role="alert">无法恢复当前计时<button type="button" onClick={() => void currentQuery.refetch()}>重试</button></p>}</div> : <>
              <button className="focus-control" type="button" aria-label={session.status === 'paused' ? '继续' : '暂停'} onClick={() => void run(async () => unwrap(await (session.status === 'paused' ? window.doit.focus.resume() : window.doit.focus.pause())))}>{session.status === 'paused' ? <CirclePlay /> : <CirclePause />}</button>
              <button className="focus-control primary" type="button" aria-label="完成本轮" onClick={() => void run(async () => unwrap(await window.doit.focus.finish()))}><Square /></button>
              <button className="focus-control" type="button" aria-label="放弃本轮" onClick={() => void run(async () => unwrap(await window.doit.focus.cancel()))}><RotateCcw /></button>
            </>}
          </div>
        </div>

        <aside className="focus-stats-card">
          <h2>概览</h2>
          <div className="focus-stat-grid"><Stat value={String(todayStats?.sessions ?? 0)} label="今日番茄" /><Stat value={formatCompactDuration(todayStats?.seconds ?? 0)} label="今日专注时长" /><Stat value={String(totalStatsQuery.data?.sessionCount ?? 0)} label="总番茄" /><Stat value={formatCompactDuration(totalStatsQuery.data?.totalSeconds ?? 0)} label="总专注时长" /></div>
          <div className="focus-records-heading"><h3>专注记录</h3><button type="button" aria-label="添加专注记录" onClick={() => { setEditingRecord(null); setManualOpen(true) }}><Plus size={18} /></button></div>
          <div className="focus-records">{(recordsQuery.data ?? []).map((record) => <article key={record.id}><div><strong>{record.linkedTitle ?? '自由专注'}</strong><span>{new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', ...timeFormatOptions(timeFormat) }).format(new Date(record.startedAt))} · {formatDuration(record.durationSeconds)}{record.mode === 'pomodoro' ? ` · ${record.pomodoroCount} 个番茄` : ''}</span></div><span className="focus-record-actions"><button type="button" aria-label={`编辑专注记录：${record.linkedTitle ?? '自由专注'}`} onClick={() => { setEditingRecord(record); setManualOpen(true) }}><Pencil size={14} /></button><button type="button" aria-label={`删除专注记录：${record.linkedTitle ?? '自由专注'}`} onClick={() => void run(async () => unwrap(await window.doit.focus.removeRecord(record.id)))}><Trash2 size={14} /></button></span></article>)}{recordsQuery.data?.length === 0 && <FocusRecordsEmptyState />}</div>
          {hasRecentFocusStats && <div className="focus-bars" aria-label="每日专注统计">{recentDailyStats.map((day) => <div key={day.date} title={`${day.date} ${formatDuration(day.seconds)}`}><i style={{ height: `${Math.max(6, Math.min(100, day.seconds / 36))}%` }} /><span>{day.date.slice(8)}</span></div>)}</div>}
        </aside>
      </div>
      {manualOpen && <ManualFocusForm key={editingRecord?.id ?? 'new'} initial={editingRecord} tasks={tasks} habits={habits} onClose={() => { setManualOpen(false); setEditingRecord(null) }} onSave={async (input) => {
        const saved = await run(async () => editingRecord ? unwrap(await window.doit.focus.updateRecord(editingRecord.id, input)) : unwrap(await window.doit.focus.addRecord(input)))
        if (saved) { setManualOpen(false); setEditingRecord(null) }
      }} />}
      {commonFocusOpen && <CommonFocusDialog defaultMinutes={settings?.focusMinutes ?? 25} onClose={() => setCommonFocusOpen(false)} onSave={async (preset) => {
        await onFocusSettingsChange?.({ commonFocusPresets: [...commonFocusPresets, preset] })
        setSelectedPresetId(preset.id)
        setCommonFocusOpen(false)
      }} />}
      {immersive && <FocusImmersive time={formatFocusSeconds(remaining)} running={session?.status === 'running'} paused={session?.status === 'paused'} disabled={currentQuery.isLoading || currentQuery.isError} onStart={() => void start()} onPause={() => void run(async () => unwrap(await window.doit.focus.pause()))} onResume={() => void run(async () => unwrap(await window.doit.focus.resume()))} onFinish={() => void run(async () => unwrap(await window.doit.focus.finish()))} onExit={() => setImmersive(false)} />}
      {miniMode && <FocusMini time={formatFocusSeconds(remaining)} running={session?.status === 'running'} paused={session?.status === 'paused'} disabled={currentQuery.isLoading || currentQuery.isError} onStart={() => void start()} onPause={() => void run(async () => unwrap(await window.doit.focus.pause()))} onResume={() => void run(async () => unwrap(await window.doit.focus.resume()))} onExit={() => setMiniMode(false)} />}
      {statisticsOpen && <FocusStatisticsDialog totalSeconds={totalStatsQuery.data?.totalSeconds ?? 0} sessionCount={totalStatsQuery.data?.sessionCount ?? 0} focusedDays={totalStatsQuery.data?.focusedDays ?? 0} daily={statsQuery.data?.daily ?? []} byEntity={totalStatsQuery.data?.byEntity ?? []} onClose={() => setStatisticsOpen(false)} />}
    </section>
  )
}

function FocusImmersive({ time, running, paused, disabled, onStart, onPause, onResume, onFinish, onExit }: { time: string; running: boolean; paused: boolean; disabled: boolean; onStart: () => void; onPause: () => void; onResume: () => void; onFinish: () => void; onExit: () => void }) {
  const [minutes, seconds] = time.split(':').slice(-2)
  const actionLabel = !running && !paused ? '开始' : paused ? '继续' : '暂停'
  const action = !running && !paused ? onStart : paused ? onResume : onPause
  return <div className="focus-immersive" role="dialog" aria-modal="true" aria-label="沉浸模式" tabIndex={-1} onKeyDown={(event) => trapModalKeyDown(event, onExit)}>
    <div className="focus-immersive-content">
      <div className="focus-flip-clock" aria-label={`剩余时间 ${time}`}><strong>{minutes}</strong><strong>{seconds}</strong></div>
      <p>{running ? '正在专注' : paused ? '已暂停专注' : '准备好开始专注吧'}</p>
      <div className="focus-immersive-actions"><button className="primary-button" type="button" autoFocus disabled={disabled} onClick={action}>{actionLabel}</button>{(running || paused) && <button className="focus-immersive-finish" type="button" onClick={onFinish}>完成本轮</button>}</div>
    </div>
    <span className="focus-immersive-pages" aria-hidden="true"><i /><i /></span>
    <button className="focus-immersive-exit" type="button" aria-label="退出沉浸模式" onClick={onExit}><Maximize2 size={20} /></button>
  </div>
}

function FocusMini({ time, running, paused, disabled, onStart, onPause, onResume, onExit }: { time: string; running: boolean; paused: boolean; disabled: boolean; onStart: () => void; onPause: () => void; onResume: () => void; onExit: () => void }) {
  const actionLabel = !running && !paused ? '开始' : paused ? '继续' : '暂停'
  const action = !running && !paused ? onStart : paused ? onResume : onPause
  return <div className="focus-mini" role="dialog" aria-modal="false" aria-label="Mini 模式"><button type="button" aria-label="关闭 Mini 模式" onClick={onExit}><X size={15} /></button><strong>{time}</strong><button className="primary-button" type="button" disabled={disabled} onClick={action}>{actionLabel}</button></div>
}

function FocusStatisticsDialog({ totalSeconds, sessionCount, focusedDays, daily, byEntity, onClose }: { totalSeconds: number; sessionCount: number; focusedDays: number; daily: FocusStatsDTO['daily']; byEntity: FocusStatsDTO['byEntity']; onClose: () => void }) {
  const recentDaily = daily.slice(-14)
  const maxDailySeconds = Math.max(1, ...recentDaily.map((day) => day.seconds))
  const topEntities = byEntity.slice(0, 5)
  return <div className="module-dialog-backdrop focus-statistics-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="module-dialog focus-statistics-dialog" role="dialog" aria-modal="true" aria-label="专注统计" onKeyDown={(event) => trapModalKeyDown(event, onClose)}><header><h2>专注统计</h2><button type="button" autoFocus aria-label="关闭专注统计" onClick={onClose}><X size={18} /></button></header><div><strong>{formatCompactDuration(totalSeconds)}</strong><span>累计专注时长</span></div><div><strong>{sessionCount}</strong><span>累计番茄</span></div><div><strong>{focusedDays}</strong><span>专注天数</span></div><div style={{ gridColumn: '1 / -1', minHeight: 'auto', alignContent: 'start' }}><span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>本月趋势</span>{recentDaily.length ? <div role="list" aria-label="本月每日专注趋势" style={{ display: 'flex', alignItems: 'end', gap: 5, height: 74 }}>{recentDaily.map((day) => <span key={day.date} role="listitem" title={`${day.date} ${formatDuration(day.seconds)}`} style={{ minWidth: 0, flex: '1 1 0', display: 'grid', justifyItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-muted)' }}><i aria-hidden="true" style={{ display: 'block', width: '100%', height: `${Math.max(5, Math.round(day.seconds / maxDailySeconds * 48))}px`, borderRadius: 2, background: 'var(--primary)' }} /><span>{day.date.slice(8)}</span></span>)}</div> : <span>本月还没有专注记录</span>}</div><div style={{ gridColumn: '1 / -1', minHeight: 'auto', alignContent: 'start' }}><span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>累计关联</span>{topEntities.length ? <ol aria-label="专注关联排行" style={{ display: 'grid', gap: 6, margin: 0, padding: 0, listStyle: 'none' }}>{topEntities.map((entity) => <li key={`${entity.kind}:${entity.id ?? 'unlinked'}`} style={{ display: 'flex', minWidth: 0, justifyContent: 'space-between', gap: 12 }}><span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entity.title}</span><span style={{ flex: '0 0 auto', color: 'var(--text-muted)' }}>{formatCompactDuration(entity.seconds)}</span></li>)}</ol> : <span>还没有关联任务或习惯</span>}</div></section></div>
}

function ManualFocusForm({ initial, tasks, habits, onClose, onSave }: { initial: FocusRecordDTO | null; tasks: TaskDTO[]; habits: HabitDTO[]; onClose: () => void; onSave: (input: CreateFocusRecordInput) => Promise<void> }) {
  const initialStartedAtInput = initial ? toLocalInput(new Date(initial.startedAt)) : ''
  const initialEndedAtInput = initial ? toLocalInput(new Date(initial.endedAt)) : ''
  const initialLink = initial?.linkedKind && initial.linkedId ? `${initial.linkedKind}:${initial.linkedId}` : ''
  const initialLinkUnavailable = Boolean(initialLink) && (initial?.linkedKind === 'task'
    ? !tasks.some((task) => task.id === initial.linkedId)
    : !habits.some((habit) => habit.id === initial?.linkedId))
  const [mode, setMode] = useState<'pomodoro' | 'stopwatch'>(initial?.mode ?? 'pomodoro')
  const [pomodoroCount, setPomodoroCount] = useState(initial?.pomodoroCount ?? 0)
  const [link, setLink] = useState(initialLink)
  const [startedAt, setStartedAt] = useState(initialStartedAtInput); const [endedAt, setEndedAt] = useState(initialEndedAtInput); const [note, setNote] = useState(initial?.note ?? ''); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const title = initial ? '编辑专注记录' : '添加专注记录'
  const linkOptions = [
    { value: '', label: '不关联' },
    ...(initialLinkUnavailable ? [{ value: initialLink, label: `${initial?.linkedTitle ?? '原关联项目'}（历史）` }] : []),
    ...tasks.filter((task) => task.status === 'active' || task.id === initial?.linkedId).map((task) => ({ value: `task:${task.id}`, label: task.title, group: '任务' })),
    ...habits.filter((habit) => !habit.archivedAt || habit.id === initial?.linkedId).map((habit) => ({ value: `habit:${habit.id}`, label: habit.name, group: '习惯' }))
  ]
  const close = () => { if (!savingRef.current) onClose() }
  return <div className="module-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><form className="module-dialog focus-record-dialog" role="dialog" aria-modal="true" aria-label={title} aria-busy={saving || undefined} onKeyDown={(event) => trapModalKeyDown(event, close)} onSubmit={async (event) => {
    event.preventDefault(); const started = new Date(startedAt); const ended = new Date(endedAt)
    if (!Number.isFinite(started.getTime()) || !Number.isFinite(ended.getTime()) || ended.getTime() <= started.getTime()) { setError('结束时间必须晚于开始时间'); return }
    const nextStartedAt = initial && startedAt === initialStartedAtInput ? initial.startedAt : started.toISOString()
    const nextEndedAt = initial && endedAt === initialEndedAtInput ? initial.endedAt : ended.toISOString()
    const timesUnchanged = Boolean(initial) && nextStartedAt === initial?.startedAt && nextEndedAt === initial?.endedAt
    const durationSeconds = timesUnchanged ? initial!.durationSeconds : Math.round((Date.parse(nextEndedAt) - Date.parse(nextStartedAt)) / 1000)
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) { setError('结束时间必须晚于开始时间'); return }
    if (mode === 'pomodoro' && (!Number.isInteger(pomodoroCount) || pomodoroCount < 0 || pomodoroCount > 10_000)) { setError('番茄个数必须是 0 到 10000 的整数'); return }
    const [linkedKind, linkedId] = link ? link.split(':') as ['task' | 'habit', string] : [null, null]
    const linkedTitle = linkedKind === 'task'
      ? tasks.find((task) => task.id === linkedId)?.title ?? initial?.linkedTitle ?? null
      : linkedKind === 'habit'
        ? habits.find((habit) => habit.id === linkedId)?.name ?? initial?.linkedTitle ?? null
        : null
    if (savingRef.current) return
    setError(''); savingRef.current = true; setSaving(true)
    try { await onSave({ mode, linkedKind, linkedId, linkedTitle, startedAt: nextStartedAt, endedAt: nextEndedAt, durationSeconds, pomodoroCount: mode === 'pomodoro' ? pomodoroCount : 0, note: note.trim() }) }
    finally { savingRef.current = false; setSaving(false) }
  }}><h2>{title}</h2><div className="focus-record-row"><span>专注任务</span><SettingsSelect className="focus-record-select" ariaLabel="专注任务" value={link} disabled={saving} onChange={setLink} options={linkOptions} /></div><FocusRecordDateField label="开始时间" value={startedAt} disabled={saving} onChange={setStartedAt} /><FocusRecordDateField label="结束时间" value={endedAt} disabled={saving} onChange={setEndedAt} /><div className="focus-record-row"><span>类型</span><SettingsSelect className="focus-record-select" ariaLabel="类型" value={mode} disabled={saving} onChange={(value) => setMode(value as 'pomodoro' | 'stopwatch')} options={[{ value: 'pomodoro', label: `番茄计时 · ${pomodoroCount} 个番茄` }, { value: 'stopwatch', label: '正计时' }]} /></div>{mode === 'pomodoro' && <label className="focus-record-count">番茄个数<input type="number" min="0" max="10000" step="1" value={pomodoroCount} disabled={saving} onChange={(event) => setPomodoroCount(Number(event.target.value))} /></label>}<div className="focus-record-row focus-record-note"><span>专注笔记</span><textarea aria-label="专注笔记" value={note} disabled={saving} maxLength={5000} onChange={(event) => setNote(event.target.value)} placeholder="记录你的想法…" /></div>{error && <p className="form-error" role="alert">{error}</p>}<footer><button className="primary-button" type="submit" disabled={saving || !startedAt || !endedAt}>{saving ? '保存中…' : '保存'}</button><button type="button" disabled={saving} onClick={close}>取消</button></footer></form></div>
}

function FocusRecordDateField({ label, value, disabled, onChange }: { label: '开始时间' | '结束时间'; value: string; disabled: boolean; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  return <div className="focus-record-row focus-record-date-field"><span>{label}</span><div className="focus-record-date-control"><input className="sr-only" tabIndex={-1} aria-label={label} type="datetime-local" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} /><button type="button" aria-label={`${label}选择器`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>{value ? formatFocusRecordDateTime(value) : '设置时间'}<ChevronDown size={14} /></button>{open && <FocusRecordDatePicker label={label} value={value} onClose={() => setOpen(false)} onApply={(next) => { onChange(next); setOpen(false) }} />}</div></div>
}

function FocusRecordDatePicker({ label, value, onClose, onApply }: { label: string; value: string; onClose: () => void; onApply: (value: string) => void }) {
  const initial = focusRecordDateParts(value)
  const [day, setDay] = useState(initial.day)
  const [time, setTime] = useState(initial.time)
  const [month, setMonth] = useState(initial.day.slice(0, 7))
  const cells = useMemo(() => focusRecordCalendarCells(month), [month])
  const [year, monthNumber] = month.split('-').map(Number)
  const today = focusRecordDayKey(new Date())
  const apply = () => {
    const normalizedTime = normalizeFocusRecordTime(time)
    if (!normalizedTime) return
    onApply(`${day}T${normalizedTime}`)
  }
  return <section className="focus-record-date-picker" role="dialog" aria-modal="false" aria-label={`${label}选择器`}><header><strong>{year}年{monthNumber}月</strong><span><button type="button" aria-label="上个月" onClick={() => setMonth(shiftFocusRecordMonth(month, -1))}><ChevronLeft size={15} /></button><button type="button" aria-label="下个月" onClick={() => setMonth(shiftFocusRecordMonth(month, 1))}><ChevronRight size={15} /></button></span></header><div className="focus-record-weekdays">{['日', '一', '二', '三', '四', '五', '六'].map((weekday) => <span key={weekday}>{weekday}</span>)}</div><div className="focus-record-days">{cells.map((item) => <button type="button" key={item.day} aria-label={item.day} aria-pressed={item.day === day} className={`${item.day.slice(0, 7) !== month ? 'outside ' : ''}${item.day === today ? 'today ' : ''}${item.day === day ? 'selected' : ''}`.trim()} onClick={() => setDay(item.day)}>{item.date}</button>)}</div><input className="focus-record-picker-time" aria-label={`${label}时刻`} value={time} inputMode="numeric" placeholder="1:00" onChange={(event) => setTime(event.target.value)} /><footer><button className="primary-button" type="button" disabled={!normalizeFocusRecordTime(time)} onClick={apply}>确定</button><button type="button" onClick={onClose}>取消</button></footer></section>
}

function CommonFocusDialog({ defaultMinutes, onClose, onSave }: { defaultMinutes: number; onClose: () => void; onSave: (preset: FocusPresetDTO) => Promise<void> }) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('🙂')
  const [mode, setMode] = useState<FocusPresetDTO['mode']>('pomodoro')
  const [minutes, setMinutes] = useState(String(defaultMinutes))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const trimmedName = name.trim()
  const minuteValue = Number(minutes)
  const validMinutes = Number.isInteger(minuteValue) && minuteValue >= 5 && minuteValue <= 180
  const cycleIcon = () => {
    const icons = ['🙂', '🍅', '🎯', '📚', '💻']
    setIcon(icons[(icons.indexOf(icon) + 1) % icons.length])
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!trimmedName || (mode === 'pomodoro' && !validMinutes) || saving) return
    setSaving(true)
    setError('')
    try {
      await onSave({ id: newFocusPresetId(), name: trimmedName, icon, mode, minutes: mode === 'pomodoro' ? minuteValue : null })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存常用专注失败')
      setSaving(false)
    }
  }
  return <div className="module-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}><form className="module-dialog focus-common-dialog" role="dialog" aria-modal="true" aria-label="添加常用专注" aria-busy={saving || undefined} onKeyDown={(event) => trapModalKeyDown(event, onClose)} onSubmit={(event) => void submit(event)}><h2>添加常用专注</h2><div className="focus-common-identity"><button className="focus-common-icon" type="button" aria-label="切换常用专注图标" disabled={saving} onClick={cycleIcon}><span>{icon}</span><Pencil aria-hidden="true" /></button><label className="focus-common-name-wrap"><span className="sr-only">名称</span><input className="focus-common-name" autoFocus aria-label="名称" value={name} maxLength={120} disabled={saving} onChange={(event) => setName(event.target.value)} placeholder="名称" /><Link2 size={16} aria-hidden="true" /></label></div><fieldset className="focus-common-mode"><legend>计时模式</legend><div className="focus-common-mode-choice"><label><input type="radio" name="common-focus-mode" checked={mode === 'pomodoro'} disabled={saving} onChange={() => setMode('pomodoro')} />番茄计时</label>{mode === 'pomodoro' && <><input className="focus-common-minutes" type="number" aria-label="番茄计时分钟" min="5" max="180" step="1" value={minutes} disabled={saving} onChange={(event) => setMinutes(event.target.value)} /><span>分钟</span></>}</div><label className="focus-common-mode-choice"><input type="radio" name="common-focus-mode" checked={mode === 'stopwatch'} disabled={saving} onChange={() => setMode('stopwatch')} />正计时</label></fieldset>{error && <p className="form-error" role="alert">{error}</p>}<footer><button className="primary-button" type="submit" disabled={saving || !trimmedName || (mode === 'pomodoro' && !validMinutes)}>{saving ? '保存中…' : '保存'}</button><button type="button" disabled={saving} onClick={onClose}>取消</button></footer></form></div>
}

function newFocusPresetId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  return `focus-preset-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function Stat({ value, label }: { value: string; label: string }) { return <div><strong>{value}</strong><span>{label}</span></div> }
function FocusRecordsEmptyState() { return <div className="focus-record-empty"><div className="focus-record-empty-art" aria-hidden="true"><span className="focus-record-empty-bottle"><i><CirclePlay size={18} /></i></span><span className="focus-record-empty-dot" /></div><p>还没有专注记录</p></div> }
export function formatFocusSeconds(seconds: number): string {
  const value = Math.max(0, seconds)
  const hours = Math.floor(value / 3600)
  const minutes = Math.floor((value % 3600) / 60)
  const clock = `${String(minutes).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
  return hours > 0 ? `${String(hours).padStart(2, '0')}:${clock}` : clock
}
function formatDuration(seconds: number): string { const minutes = Math.round(seconds / 60); return minutes >= 60 ? `${Math.floor(minutes / 60)}小时${minutes % 60 ? `${minutes % 60}分` : ''}` : `${minutes}分钟` }
function formatCompactDuration(seconds: number): string { const minutes = Math.round(seconds / 60); return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m` }
function phaseLabel(phase: FocusPhase): string { return phase === 'focus' ? '专注' : phase === 'short-break' ? '短休息' : '长休息' }
function focusRecordDayKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
function focusRecordDateParts(value: string): { day: string; time: string } { const now = new Date(); return value ? { day: value.slice(0, 10), time: value.slice(11, 16) } : { day: focusRecordDayKey(now), time: `${String(now.getHours()).padStart(2, '0')}:00` } }
function shiftFocusRecordMonth(month: string, delta: number): string { const [year, monthNumber] = month.split('-').map(Number); const date = new Date(year, monthNumber - 1 + delta, 1); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` }
function focusRecordCalendarCells(month: string): Array<{ day: string; date: number }> { const [year, monthNumber] = month.split('-').map(Number); const first = new Date(year, monthNumber - 1, 1); first.setDate(first.getDate() - first.getDay()); return Array.from({ length: 42 }, (_, index) => { const date = new Date(first); date.setDate(first.getDate() + index); return { day: focusRecordDayKey(date), date: date.getDate() } }) }
function normalizeFocusRecordTime(value: string): string | null { const matched = /^(\d{1,2}):(\d{2})$/.exec(value.trim()); if (!matched) return null; const hours = Number(matched[1]); const minutes = Number(matched[2]); return hours >= 0 && hours < 24 && minutes >= 0 && minutes < 60 ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}` : null }
function formatFocusRecordDateTime(value: string): string { const parts = focusRecordDateParts(value); const [year, month, date] = parts.day.split('-').map(Number); return `${year}/${month}/${date} ${parts.time}` }
function toLocalInput(date: Date): string { const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 16) }
function linkedName(link: string, tasks: TaskDTO[], habits: HabitDTO[]): string { const [kind, id] = link.split(':'); return kind === 'task' ? tasks.find((task) => task.id === id)?.title ?? '专注' : habits.find((habit) => habit.id === id)?.name ?? '专注' }
