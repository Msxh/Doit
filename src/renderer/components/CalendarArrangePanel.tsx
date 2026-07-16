import { GripVertical, Search, X } from 'lucide-react'
import { useMemo, useState, type RefObject } from 'react'
import type { ListDTO, TaskDTO } from '../../shared/types'
import ListIcon from './ListIcon'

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
  const listById = useMemo(() => new Map(lists.map((list) => [list.id, list])), [lists])
  const visibleTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return query ? tasks.filter((task) => task.title.toLocaleLowerCase().includes(query)) : tasks
  }, [search, tasks])

  return (
    <aside ref={panelRef} className="calendar-arrange-panel" aria-labelledby="calendar-arrange-title">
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
