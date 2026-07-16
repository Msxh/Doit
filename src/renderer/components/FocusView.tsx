import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CirclePause, CirclePlay, Pencil, RotateCcw, Square, TimerReset, Trash2 } from 'lucide-react'
import type { CreateFocusRecordInput, FocusPhase, FocusRecordDTO, FocusSettingsDTO, HabitDTO, TaskDTO, TimeFormat } from '../../shared/types'
import { focusElapsedSeconds } from '../../shared/focusTime'
import { unwrap } from '../api'
import { trapModalKeyDown } from '../dialogFocus'
import { timeFormatOptions } from '../timeFormat'

interface FocusViewProps {
  tasks: TaskDTO[]
  habits: HabitDTO[]
  settings?: FocusSettingsDTO
  timeFormat?: TimeFormat
  onError: (message: string) => void
}

export default function FocusView({ tasks, habits, settings, timeFormat = 'system', onError }: FocusViewProps) {
  const queryClient = useQueryClient()
  const [now, setNow] = useState(Date.now())
  const [mode, setMode] = useState<'pomodoro' | 'stopwatch'>('pomodoro')
  const [phase, setPhase] = useState<FocusPhase>('focus')
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [manualOpen, setManualOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<FocusRecordDTO | null>(null)
  const currentQuery = useQuery({ queryKey: ['focus', 'current'], queryFn: async () => unwrap(await window.doit.focus.current()) })
  const monthStart = useMemo(() => { const date = new Date(); date.setDate(date.getDate() - 29); date.setHours(0, 0, 0, 0); return date.toISOString() }, [])
  const monthEnd = useMemo(() => { const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(0, 0, 0, 0); return date.toISOString() }, [])
  const recordsQuery = useQuery({ queryKey: ['focus', 'records', monthStart, monthEnd], queryFn: async () => unwrap(await window.doit.focus.records(monthStart, monthEnd)) })
  const statsQuery = useQuery({ queryKey: ['focus', 'stats', monthStart, monthEnd], queryFn: async () => unwrap(await window.doit.focus.stats(monthStart, monthEnd)) })
  const totalStatsQuery = useQuery({ queryKey: ['focus', 'stats', 'all'], queryFn: async () => unwrap(await window.doit.focus.stats('1970-01-01T00:00:00.000Z', monthEnd)) })
  const session = currentQuery.data ?? null
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  useEffect(() => { if (session) { setMode(session.mode); setPhase(session.phase) } }, [session?.id, session?.mode, session?.phase])
  useWhiteNoise(session?.status === 'running' ? settings?.whiteNoise ?? 'none' : 'none', settings?.whiteNoiseVolume ?? 35)

  const elapsed = session ? focusElapsedSeconds(session, now) : 0
  const idleTargetSeconds = mode === 'pomodoro'
    ? (phase === 'focus' ? settings?.focusMinutes ?? 25 : phase === 'long-break' ? settings?.longBreakMinutes ?? 15 : settings?.shortBreakMinutes ?? 5) * 60
    : 0
  const remaining = session
    ? session.targetSeconds === null ? elapsed : Math.max(0, session.targetSeconds - elapsed)
    : idleTargetSeconds
  const progress = session?.targetSeconds ? Math.min(1, elapsed / session.targetSeconds) : 0
  const todayKey = localDateKey(new Date())
  const todayStats = statsQuery.data?.daily.find((day) => day.date === todayKey)

  const refresh = async () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['focus'] }),
    queryClient.invalidateQueries({ queryKey: ['calendar'] })
  ])
  const run = async (action: () => Promise<unknown>) => { try { await action(); await refresh(); return true } catch (error) { onError(error instanceof Error ? error.message : '专注操作失败'); return false } }
  const start = () => run(async () => {
    const [linkKind, linkId] = link ? link.split(':') as ['task' | 'habit', string] : [undefined, undefined]
    unwrap(await window.doit.focus.start({ mode, phase: mode === 'pomodoro' ? phase : 'focus', linkKind, linkId, note: note.trim() || undefined }))
    setNote('')
  })

  return (
    <section className="focus-view" aria-labelledby="focus-title">
      <header className="module-header focus-header"><h1 id="focus-title">番茄专注</h1><div className="focus-mode-tabs" role="tablist" aria-label="专注模式">
        <button role="tab" aria-selected={mode === 'pomodoro'} tabIndex={mode === 'pomodoro' ? 0 : -1} className={mode === 'pomodoro' ? 'active' : ''} disabled={Boolean(session)} onClick={() => setMode('pomodoro')}>番茄计时</button>
        <button role="tab" aria-selected={mode === 'stopwatch'} tabIndex={mode === 'stopwatch' ? 0 : -1} className={mode === 'stopwatch' ? 'active' : ''} disabled={Boolean(session)} onClick={() => setMode('stopwatch')}>正计时</button>
      </div><button className="focus-header-action" type="button" onClick={() => { setEditingRecord(null); setManualOpen(true) }} aria-label="补录专注"><TimerReset size={20} /><span>补录</span></button></header>
      <div className="focus-layout">
        <div className="focus-timer-card">
          {!session && <details className="focus-setup-disclosure"><summary>{link ? linkedName(link, tasks, habits) : mode === 'pomodoro' ? phaseLabel(phase) : '专注'} <span>›</span></summary><div className="focus-setup-panel">
            {mode === 'pomodoro' && <div className="focus-phase-picker" role="group" aria-label="计时阶段">{([['focus', '专注'], ['short-break', '短休息'], ['long-break', '长休息']] as const).map(([value, label]) => <button key={value} className={phase === value ? 'active' : ''} onClick={() => setPhase(value)}>{label}</button>)}</div>}
            <div className="focus-setup"><label><span>关联</span><select value={link} onChange={(event) => setLink(event.target.value)}><option value="">不关联</option><optgroup label="任务">{tasks.filter((task) => task.status === 'active').map((task) => <option key={task.id} value={`task:${task.id}`}>{task.title}</option>)}</optgroup><optgroup label="习惯">{habits.filter((habit) => !habit.archivedAt).map((habit) => <option key={habit.id} value={`habit:${habit.id}`}>{habit.name}</option>)}</optgroup></select></label><label><span>专注笔记</span><input value={note} onChange={(event) => setNote(event.target.value)} maxLength={5000} placeholder="这一轮准备完成什么？" /></label></div>
          </div></details>}
          <div className="focus-clock" style={{ '--focus-progress': `${progress * 360}deg` } as React.CSSProperties}>
            <div><strong>{formatFocusSeconds(remaining)}</strong><span>{session ? phaseLabel(session.phase) : mode === 'pomodoro' ? phaseLabel(phase) : '准备开始'}</span></div>
          </div>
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
          <h3>专注记录</h3>
          <div className="focus-records">{(recordsQuery.data ?? []).map((record) => <article key={record.id}><div><strong>{record.linkedTitle ?? '自由专注'}</strong><span>{new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', ...timeFormatOptions(timeFormat) }).format(new Date(record.startedAt))} · {formatDuration(record.durationSeconds)}</span></div><span className="focus-record-actions"><button type="button" aria-label={`编辑专注记录：${record.linkedTitle ?? '自由专注'}`} onClick={() => { setEditingRecord(record); setManualOpen(true) }}><Pencil size={14} /></button><button type="button" aria-label={`删除专注记录：${record.linkedTitle ?? '自由专注'}`} onClick={() => void run(async () => unwrap(await window.doit.focus.removeRecord(record.id)))}><Trash2 size={14} /></button></span></article>)}{recordsQuery.data?.length === 0 && <p>完成第一轮专注后，统计会显示在这里。</p>}</div>
          <div className="focus-bars" aria-label="每日专注统计">{(statsQuery.data?.daily ?? []).slice(-14).map((day) => <div key={day.date} title={`${day.date} ${formatDuration(day.seconds)}`}><i style={{ height: `${Math.max(6, Math.min(100, day.seconds / 36))}%` }} /><span>{day.date.slice(8)}</span></div>)}</div>
        </aside>
      </div>
      {manualOpen && <ManualFocusForm key={editingRecord?.id ?? 'new'} initial={editingRecord} tasks={tasks} habits={habits} onClose={() => { setManualOpen(false); setEditingRecord(null) }} onSave={async (input) => {
        const saved = await run(async () => editingRecord ? unwrap(await window.doit.focus.updateRecord(editingRecord.id, input)) : unwrap(await window.doit.focus.addRecord(input)))
        if (saved) { setManualOpen(false); setEditingRecord(null) }
      }} />}
    </section>
  )
}

function ManualFocusForm({ initial, tasks, habits, onClose, onSave }: { initial: FocusRecordDTO | null; tasks: TaskDTO[]; habits: HabitDTO[]; onClose: () => void; onSave: (input: CreateFocusRecordInput) => Promise<void> }) {
  const defaultEnd = initial ? new Date(initial.endedAt) : new Date(); const defaultStart = initial ? new Date(initial.startedAt) : new Date(defaultEnd.getTime() - 25 * 60_000)
  const initialLink = initial?.linkedKind && initial.linkedId ? `${initial.linkedKind}:${initial.linkedId}` : ''
  const initialLinkUnavailable = Boolean(initialLink) && (initial?.linkedKind === 'task'
    ? !tasks.some((task) => task.id === initial.linkedId)
    : !habits.some((habit) => habit.id === initial?.linkedId))
  const [mode, setMode] = useState<'pomodoro' | 'stopwatch'>(initial?.mode ?? 'stopwatch')
  const [link, setLink] = useState(initialLink)
  const [startedAt, setStartedAt] = useState(toLocalInput(defaultStart)); const [endedAt, setEndedAt] = useState(toLocalInput(defaultEnd)); const [note, setNote] = useState(initial?.note ?? ''); const [error, setError] = useState(''); const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const title = initial ? '编辑专注记录' : '补录专注'
  const close = () => { if (!savingRef.current) onClose() }
  return <div className="module-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><form className="module-dialog focus-record-dialog" role="dialog" aria-modal="true" aria-label={title} aria-busy={saving || undefined} onKeyDown={(event) => trapModalKeyDown(event, close)} onSubmit={async (event) => {
    event.preventDefault(); const started = new Date(startedAt); const ended = new Date(endedAt); const durationSeconds = Math.round((ended.getTime() - started.getTime()) / 1000)
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) { setError('结束时间必须晚于开始时间'); return }
    const [linkedKind, linkedId] = link ? link.split(':') as ['task' | 'habit', string] : [null, null]
    const linkedTitle = linkedKind === 'task'
      ? tasks.find((task) => task.id === linkedId)?.title ?? initial?.linkedTitle ?? null
      : linkedKind === 'habit'
        ? habits.find((habit) => habit.id === linkedId)?.name ?? initial?.linkedTitle ?? null
        : null
    if (savingRef.current) return
    setError(''); savingRef.current = true; setSaving(true)
    try { await onSave({ mode, linkedKind, linkedId, linkedTitle, startedAt: started.toISOString(), endedAt: ended.toISOString(), durationSeconds, note: note.trim() }) }
    finally { savingRef.current = false; setSaving(false) }
  }}><h2>{title}</h2><label>模式<select value={mode} disabled={saving} onChange={(event) => setMode(event.target.value as 'pomodoro' | 'stopwatch')} autoFocus><option value="pomodoro">番茄专注</option><option value="stopwatch">正向计时</option></select></label><label>关联<select value={link} disabled={saving} onChange={(event) => setLink(event.target.value)}><option value="">不关联</option>{initialLinkUnavailable && <option value={initialLink}>{initial?.linkedTitle ?? '原关联项目'}（历史）</option>}<optgroup label="任务">{tasks.filter((task) => task.status === 'active' || task.id === initial?.linkedId).map((task) => <option key={task.id} value={`task:${task.id}`}>{task.title}</option>)}</optgroup><optgroup label="习惯">{habits.filter((habit) => !habit.archivedAt || habit.id === initial?.linkedId).map((habit) => <option key={habit.id} value={`habit:${habit.id}`}>{habit.name}</option>)}</optgroup></select></label><label>开始<input type="datetime-local" value={startedAt} disabled={saving} onChange={(event) => setStartedAt(event.target.value)} required /></label><label>结束<input type="datetime-local" value={endedAt} disabled={saving} onChange={(event) => setEndedAt(event.target.value)} required /></label><label>笔记<textarea value={note} disabled={saving} maxLength={5000} onChange={(event) => setNote(event.target.value)} /></label>{error && <p className="form-error" role="alert">{error}</p>}<footer><button type="button" disabled={saving} onClick={close}>取消</button><button className="primary-button" type="submit" disabled={saving}>{saving ? '保存中…' : '保存'}</button></footer></form></div>
}

function Stat({ value, label }: { value: string; label: string }) { return <div><strong>{value}</strong><span>{label}</span></div> }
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
function toLocalInput(date: Date): string { const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 16) }
function localDateKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
function linkedName(link: string, tasks: TaskDTO[], habits: HabitDTO[]): string { const [kind, id] = link.split(':'); return kind === 'task' ? tasks.find((task) => task.id === id)?.title ?? '专注' : habits.find((habit) => habit.id === id)?.name ?? '专注' }

function useWhiteNoise(type: FocusSettingsDTO['whiteNoise'], volume: number): void {
  const contextRef = useRef<AudioContext | null>(null)
  useEffect(() => {
    if (type === 'none') return
    const Context = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return
    const context = new Context(); contextRef.current = context
    const seconds = 2; const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate); const data = buffer.getChannelData(0)
    let brown = 0
    for (let index = 0; index < data.length; index += 1) { const white = Math.random() * 2 - 1; brown = (brown + 0.02 * white) / 1.02; data[index] = type === 'brown' || type === 'water' ? brown * 3.5 : type === 'pink' || type === 'rain' ? white * 0.6 + brown : white }
    const source = context.createBufferSource(); source.buffer = buffer; source.loop = true
    const filter = context.createBiquadFilter(); filter.type = type === 'cafe' ? 'bandpass' : type === 'water' ? 'lowpass' : 'allpass'; filter.frequency.value = type === 'cafe' ? 850 : 1600
    const gain = context.createGain(); gain.gain.value = Math.max(0, Math.min(1, volume / 100)) * 0.12
    source.connect(filter).connect(gain).connect(context.destination); source.start()
    return () => { source.stop(); void context.close(); contextRef.current = null }
  }, [type, volume])
}
