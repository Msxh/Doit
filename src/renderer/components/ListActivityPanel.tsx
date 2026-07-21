import { useEffect, useMemo, useRef, useState } from 'react'
import { Ban, Check, Plus, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react'
import type { ListActivityAction, ListActivityDTO } from '../../shared/types'
import { addCalendarDays, dateKeyInTimeZone } from '../../shared/zonedDate'
import { unwrap } from '../api'

interface Props {
  listId: string
  timeZone: string
  onClose: () => void
  onOpenTask: (taskId: string) => void
}

export default function ListActivityPanel({ listId, timeZone, onClose, onOpenTask }: Props) {
  const [items, setItems] = useState<ListActivityDTO[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const groups = useMemo(() => groupActivities(items, timeZone), [items, timeZone])

  const load = async (cursor?: string, append = false) => {
    append ? setLoadingMore(true) : setLoading(true)
    setError(null)
    try {
      const page = unwrap(await window.doit.activities.list(listId, cursor, 50))
      setItems((current) => append ? [...current, ...page.items] : page.items)
      setNextCursor(page.nextCursor)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '加载清单动态失败')
    } finally {
      append ? setLoadingMore(false) : setLoading(false)
    }
  }

  useEffect(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const timer = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('button')?.focus())
    return () => {
      cancelAnimationFrame(timer)
      const source = returnFocusRef.current
      requestAnimationFrame(() => source?.isConnected && source.focus())
    }
  }, [])

  useEffect(() => {
    setItems([])
    setNextCursor(null)
    void load()
  }, [listId])

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose() }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return <>
    <button type="button" className="list-activity-scrim" tabIndex={-1} aria-label="关闭清单动态" onClick={onClose} />
    <aside ref={panelRef} className="list-activity-panel" aria-labelledby="list-activity-title">
      <header><h2 id="list-activity-title">清单动态</h2><button type="button" aria-label="关闭清单动态" onClick={onClose}><X size={18} /></button></header>
      <div className="list-activity-scroll">
        {loading ? <div className="list-activity-state">正在加载动态…</div> : error ? <div className="list-activity-state error"><p>{error}</p><button type="button" onClick={() => void load()}><RefreshCw size={15} />重试</button></div> : items.length === 0 ? <div className="list-activity-state">这个清单还没有动态</div> : groups.map((group) => <section key={group.date} className="list-activity-day">
          <h3>{activityDateTitle(group.date, timeZone)}</h3>
          <div className="list-activity-timeline">
            {group.items.map((item) => <article key={item.id} className={`list-activity-item action-${item.action}`}>
              <span className="list-activity-icon" aria-hidden="true">{actionIcon(item.action)}</span>
              <div><p><strong>{item.actorName}</strong> {actionLabel(item.action)} {item.taskExists ? <button type="button" onClick={() => onOpenTask(item.taskId)}>{item.taskTitle}</button> : <span>{item.taskTitle}</span>}</p><time dateTime={item.occurredAt}>{new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(item.occurredAt))}</time></div>
            </article>)}
          </div>
        </section>)}
        {!loading && !error && nextCursor && <button className="list-activity-load-more" type="button" disabled={loadingMore} onClick={() => void load(nextCursor, true)}>{loadingMore ? '加载中…' : '加载更多'}</button>}
      </div>
    </aside>
  </>
}

function groupActivities(items: ListActivityDTO[], timeZone: string): Array<{ date: string; items: ListActivityDTO[] }> {
  const groups = new Map<string, ListActivityDTO[]>()
  for (const item of items) {
    const date = dateKeyInTimeZone(new Date(item.occurredAt), timeZone)
    groups.set(date, [...(groups.get(date) ?? []), item])
  }
  return [...groups].map(([date, values]) => ({ date, items: values }))
}

function activityDateTitle(localDate: string, timeZone: string, now = new Date()): string {
  const today = dateKeyInTimeZone(now, timeZone)
  if (localDate === today) return '今天'
  if (localDate === addCalendarDays(today, -1)) return '昨天'
  const date = new Date(`${localDate}T12:00:00Z`)
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(date)
}

function actionLabel(action: ListActivityAction): string {
  switch (action) {
    case 'created': return '创建了任务'
    case 'completed': return '完成了任务'
    case 'deleted': return '删除了任务'
    case 'restored': return '恢复了任务'
    case 'abandoned': return '放弃了任务'
  }
}

function actionIcon(action: ListActivityAction) {
  switch (action) {
    case 'created': return <Plus size={14} />
    case 'completed': return <Check size={14} />
    case 'deleted': return <Trash2 size={13} />
    case 'restored': return <RotateCcw size={13} />
    case 'abandoned': return <Ban size={13} />
  }
}
