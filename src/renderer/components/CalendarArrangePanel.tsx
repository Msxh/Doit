import { GripVertical, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { ListDTO, TaskDTO } from '../../shared/types'
import ListIcon from './ListIcon'

const ARRANGE_PANE_WIDTH_STORAGE_KEY = 'doit.calendar-arrange-pane-width'
const DEFAULT_ARRANGE_PANE_WIDTH = 286
const MIN_ARRANGE_PANE_WIDTH = 240
const MAX_ARRANGE_PANE_WIDTH = 520

function clampArrangePaneWidth(width: number) {
  return Math.round(Math.min(Math.max(width, MIN_ARRANGE_PANE_WIDTH), MAX_ARRANGE_PANE_WIDTH))
}

function readArrangePaneWidth() {
  try {
    const saved = Number(window.localStorage.getItem(ARRANGE_PANE_WIDTH_STORAGE_KEY))
    return Number.isFinite(saved) && saved > 0 ? clampArrangePaneWidth(saved) : DEFAULT_ARRANGE_PANE_WIDTH
  } catch {
    return DEFAULT_ARRANGE_PANE_WIDTH
  }
}

interface Props {
  tasks: TaskDTO[]
  lists: ListDTO[]
  loading: boolean
  error: boolean
  panelRef: RefObject<HTMLElement | null>
  onClose: () => void
  onRetry: () => void
  onSelectTask: (taskId: string) => void
}

export default function CalendarArrangePanel({ tasks, lists, loading, error, panelRef, onClose, onRetry, onSelectTask }: Props) {
  const [search, setSearch] = useState('')
  const [panelWidth, setPanelWidth] = useState(readArrangePaneWidth)
  const resizeStopRef = useRef<(() => void) | null>(null)
  const listById = useMemo(() => new Map(lists.map((list) => [list.id, list])), [lists])
  const visibleTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return query ? tasks.filter((task) => task.title.toLocaleLowerCase().includes(query)) : tasks
  }, [search, tasks])

  const savePanelWidth = (nextWidth: number) => {
    const clamped = clampArrangePaneWidth(nextWidth)
    setPanelWidth(clamped)
    try { window.localStorage.setItem(ARRANGE_PANE_WIDTH_STORAGE_KEY, String(clamped)) } catch { /* Storage is optional. */ }
  }

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    resizeStopRef.current?.()
    // Keep receiving pointer movement when the user drags into the calendar.
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const startX = event.clientX
    const startWidth = panelWidth
    const onMove = (moveEvent: PointerEvent) => savePanelWidth(startWidth + startX - moveEvent.clientX)
    const stop = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', stop)
      document.removeEventListener('pointercancel', stop)
      resizeStopRef.current = null
    }
    resizeStopRef.current = stop
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', stop)
    document.addEventListener('pointercancel', stop)
  }

  const onResizeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 12
    if (event.key === 'ArrowLeft') { event.preventDefault(); savePanelWidth(panelWidth + step) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); savePanelWidth(panelWidth - step) }
    else if (event.key === 'Home') { event.preventDefault(); savePanelWidth(MIN_ARRANGE_PANE_WIDTH) }
    else if (event.key === 'End') { event.preventDefault(); savePanelWidth(MAX_ARRANGE_PANE_WIDTH) }
  }

  useEffect(() => () => resizeStopRef.current?.(), [])

  return (
    <aside ref={panelRef} className="calendar-arrange-panel" aria-labelledby="calendar-arrange-title" style={{ '--calendar-arrange-width': `${panelWidth}px` } as CSSProperties}>
      <div className="calendar-arrange-resizer" role="separator" aria-label="调整待安排任务面板宽度" aria-orientation="vertical" aria-valuemin={MIN_ARRANGE_PANE_WIDTH} aria-valuemax={MAX_ARRANGE_PANE_WIDTH} aria-valuenow={panelWidth} tabIndex={0} onPointerDown={startResize} onKeyDown={onResizeKeyDown} />
      <header>
        <div><h2 id="calendar-arrange-title">安排任务</h2><span>{tasks.length} 个待安排</span></div>
        <button type="button" onClick={onClose} aria-label="关闭安排任务"><X size={16} /></button>
      </header>
      <label className="calendar-arrange-search"><Search size={14} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索未安排任务" aria-label="搜索未安排任务" /></label>
      <p className="calendar-arrange-hint">拖动任务到日历中的日期或时间段</p>
      <div className="calendar-arrange-list">
        {loading ? <div className="calendar-arrange-state">正在读取任务…</div> : error ? <div className="calendar-arrange-state"><span>任务加载失败</span><button type="button" onClick={onRetry}>重试</button></div> : visibleTasks.length === 0 ? <div className="calendar-arrange-state"><strong>{search ? '没有匹配的任务' : '所有任务都已安排'}</strong><span>{search ? '试试其他关键词' : '没有日期的任务会出现在这里'}</span></div> : visibleTasks.map((task) => {
          const list = listById.get(task.listId)
          return (
            <article key={task.id} className="calendar-unscheduled-task" data-task-id={task.id} data-task-title={task.title} tabIndex={0} aria-label={`拖动安排“${task.title}”`}>
              <GripVertical size={13} aria-hidden="true" />
              <button type="button" onClick={() => onSelectTask(task.id)}>
                <strong>{task.title}</strong>
                {list && <span><ListIcon icon={list.icon} color={list.color} size={11} decorative /><i style={{ background: list.color }} />{list.name}</span>}
              </button>
            </article>
          )
        })}
      </div>
    </aside>
  )
}
