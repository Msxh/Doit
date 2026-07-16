import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { CreateTaskInput, TimeFormat } from '../../shared/types'
import { localDateKey, type CalendarCreateDraft } from '../calendarDates'
import { formatTime } from '../timeFormat'

interface CalendarQuickCreateProps {
  draft: CalendarCreateDraft
  timeFormat?: TimeFormat
  onSubmit: (input: CreateTaskInput) => Promise<void>
  onCancel: () => void
}

function draftSummary(draft: CalendarCreateDraft, timeFormat: TimeFormat): string {
  if (draft.allDay && draft.localDate && !draft.dueAt) return `${draft.localDate} · 全天`
  if (draft.allDay && draft.localDate && draft.dueAt) {
    const nextDay = new Date(`${draft.localDate}T00:00:00`)
    nextDay.setDate(nextDay.getDate() + 1)
    if (localDateKey(new Date(draft.dueAt)) === localDateKey(nextDay)) return `${draft.localDate} · 全天`
  }
  const start = draft.startAt ? new Date(draft.startAt) : draft.localDate ? new Date(`${draft.localDate}T00:00:00`) : null
  if (!start) return '未设置日期'
  const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' }).format(start)
  if (draft.allDay) return `${date} · 跨日全天`
  const time = (value: string | null) => value ? formatTime(value, timeFormat) : ''
  return `${date} · ${time(draft.startAt)}–${time(draft.dueAt)}`
}

export default function CalendarQuickCreate({ draft, timeFormat = 'system', onSubmit, onCancel }: CalendarQuickCreateProps) {
  const [title, setTitle] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = title.trim()
    if (!value || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit({ title: value, ...draft })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '创建失败，请重试')
      setSubmitting(false)
    }
  }

  const trapFocus = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); return }
    if (event.key !== 'Tab') return
    const focusable = [...(formRef.current?.querySelectorAll<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])') ?? [])]
      .filter((element) => !element.hasAttribute('disabled') && !element.hidden)
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = event.target instanceof HTMLElement ? event.target : document.activeElement
    if (event.shiftKey && (active === first || document.activeElement === first)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (active === last || document.activeElement === last)) { event.preventDefault(); first.focus() }
  }

  return (
    <div className="calendar-quick-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <form ref={formRef} className="calendar-quick-create" role="dialog" aria-modal="true" aria-labelledby="calendar-quick-title" onSubmit={submit} onKeyDown={trapFocus}>
        <button className="calendar-quick-close" type="button" aria-label="取消新建" onClick={onCancel}><X size={16} /></button>
        <h2 id="calendar-quick-title">新建任务</h2>
        <p>{draftSummary(draft, timeFormat)}</p>
        <input ref={inputRef} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="任务标题" aria-label="任务标题" maxLength={500} />
        {error && <div className="calendar-quick-error" role="alert">{error}</div>}
        <div className="calendar-quick-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>取消</button>
          <button className="primary-button" type="submit" disabled={!title.trim() || submitting}>{submitting ? '创建中…' : '创建'}</button>
        </div>
      </form>
    </div>
  )
}
