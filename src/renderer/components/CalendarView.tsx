import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import zhCnLocale from '@fullcalendar/core/locales/zh-cn'
import { CalendarDays, X } from 'lucide-react'
import type { UpdateTaskOccurrenceInput } from '../../shared/types'
import { unwrap } from '../api'

interface PendingChange {
  input: Omit<UpdateTaskOccurrenceInput, 'scope'>
  revert: () => void
}

export default function CalendarView({ onSelect }: { onSelect: (taskId: string) => void }) {
  const queryClient = useQueryClient()
  const [range, setRange] = useState(() => ({ start: new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString(), end: new Date(new Date().getFullYear(), new Date().getMonth() + 2, 1).toISOString() }))
  const [pending, setPending] = useState<PendingChange | null>(null)
  const calendarQuery = useQuery({ queryKey: ['calendar', range.start, range.end], queryFn: async () => unwrap(await window.doit.calendar.range(range.start, range.end)) })

  const commit = async (scope: 'occurrence' | 'series') => {
    if (!pending) return
    try { unwrap(await window.doit.calendar.updateOccurrence({ ...pending.input, scope })); await queryClient.invalidateQueries({ queryKey: ['calendar'] }) }
    catch { pending.revert() }
    finally { setPending(null) }
  }

  const requestChange = (info: any) => {
    const event = info.event
    const input = {
      taskId: String(event.extendedProps.taskId),
      occurrenceKey: event.extendedProps.occurrenceKey as string | null,
      startAt: event.start?.toISOString() ?? new Date().toISOString(),
      dueAt: event.end?.toISOString() ?? null,
      allDay: Boolean(event.allDay),
      localDate: event.allDay && event.start ? event.start.toLocaleDateString('sv-SE') : null
    }
    if (input.occurrenceKey) setPending({ input, revert: info.revert })
    else window.doit.calendar.updateOccurrence({ ...input, scope: 'series' }).then(() => queryClient.invalidateQueries({ queryKey: ['calendar'] }))
  }

  const events = (calendarQuery.data ?? []).map((item) => ({
    id: item.id, title: item.title, start: item.start, end: item.end ?? undefined, allDay: item.allDay,
    editable: !item.completed, classNames: [`calendar-priority-${item.priority}`, item.completed ? 'calendar-completed' : ''],
    extendedProps: { taskId: item.taskId, occurrenceKey: item.occurrenceKey }
  }))

  return (
    <section className="feature-view calendar-view" aria-labelledby="calendar-title">
      <header className="feature-header calendar-feature-header"><div><span className="eyebrow"><CalendarDays size={14} />时间规划</span><h1 id="calendar-title">日历</h1><p>拖动调整日期，拉伸任务改变持续时间。</p></div></header>
      <div className="calendar-card">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          locale={zhCnLocale}
          initialView="dayGridMonth"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay' }}
          buttonText={{ today: '今天', month: '月', week: '周', day: '日' }}
          height="100%"
          firstDay={1}
          nowIndicator
          editable
          selectable
          dayMaxEvents={4}
          eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          events={events}
          datesSet={(info) => setRange({ start: info.start.toISOString(), end: info.end.toISOString() })}
          eventClick={(info) => onSelect(String(info.event.extendedProps.taskId))}
          eventDrop={requestChange}
          eventResize={requestChange}
        />
      </div>
      {pending && (
        <div className="modal-layer" role="presentation">
          <div className="modal compact-modal" role="dialog" aria-modal="true" aria-labelledby="series-dialog-title">
            <button className="modal-close" onClick={() => { pending.revert(); setPending(null) }} aria-label="取消"><X size={18} /></button>
            <h2 id="series-dialog-title">修改重复任务</h2><p>这次时间调整应用到哪里？</p>
            <div className="modal-actions"><button className="secondary-button" onClick={() => commit('occurrence')}>仅本次</button><button className="primary-button" onClick={() => commit('series')}>整个系列</button></div>
          </div>
        </div>
      )}
    </section>
  )
}
