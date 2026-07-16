import { Ban, BriefcaseBusiness, CalendarClock, Check, ChevronDown, ListTodo, Square } from 'lucide-react'
import type { ListDTO, SearchQuery, TagDTO, TaskDTO, TaskSearchQuery } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER, priorityClass } from '../../shared/priority'
import { formatDate } from '../api'
import ListIcon from './ListIcon'

interface TaskSearchFiltersProps {
  query: TaskSearchQuery
  lists: ListDTO[]
  tags: TagDTO[]
  onChange: (query: TaskSearchQuery) => void
}

export function TaskSearchFilters({ query, lists, tags, onChange }: TaskSearchFiltersProps) {
  return (
    <div className="task-search-filters" aria-label="任务筛选条件">
      <SelectFilter
        label="清单"
        value={query.listId ?? ''}
        options={lists.map((list) => ({ value: list.id, label: list.name }))}
        onChange={(listId) => onChange({ ...query, listId: listId || undefined })}
      />
      <SelectFilter
        label="标签"
        value={query.tagId ?? ''}
        options={tags.map((tag) => ({ value: tag.id, label: tag.name }))}
        onChange={(tagId) => onChange({ ...query, tagId: tagId || undefined })}
      />
      <SelectFilter
        label="日期"
        value={query.date ?? ''}
        options={[
          { value: 'overdue', label: '已逾期' },
          { value: 'today', label: '今天' },
          { value: 'tomorrow', label: '明天' },
          { value: 'next7', label: '未来 7 天' },
          { value: 'no-date', label: '无日期' }
        ]}
        onChange={(date) => onChange({ ...query, date: (date || undefined) as TaskSearchQuery['date'] })}
      />
      <SelectFilter
        label="优先级"
        value={query.priority ?? ''}
        options={PRIORITY_ORDER.map((priority) => ({ value: priority, label: PRIORITY_META[priority].label }))}
        onChange={(priority) => onChange({ ...query, priority: (priority || undefined) as TaskSearchQuery['priority'] })}
      />
      <SelectFilter
        label="状态"
        value={query.status ?? ''}
        options={[
          { value: 'active', label: '进行中' },
          { value: 'completed', label: '已完成' },
          { value: 'abandoned', label: '不会做' },
          { value: 'all', label: '全部状态' }
        ]}
        onChange={(status) => onChange({ ...query, status: (status || undefined) as TaskSearchQuery['status'] })}
      />
    </div>
  )
}

function SelectFilter({ label, value, options, onChange }: {
  label: string
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
}) {
  return (
    <label className={`search-filter-select${value ? ' active' : ''}`}>
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
        <option value="">{label}</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown size={12} aria-hidden="true" />
    </label>
  )
}

export function SearchTaskRow({ task, query, listName, selected, onSelect, onToggle }: {
  task: TaskDTO
  query: string
  listName?: string
  selected?: boolean
  onSelect: () => void
  onToggle?: () => void
}) {
  const date = formatDate(task.dueAt, task.localDate)
  return (
    <article className={`search-result-row task-search-result${selected ? ' selected' : ''}`}>
      {onToggle ? (
        <button
          className={`search-result-check status-${task.status} ${priorityClass(task.priority)}`}
          onClick={onToggle}
          aria-label={`${task.status === 'completed' || task.status === 'abandoned' ? `恢复任务：${task.title}` : `完成任务：${task.title}`}，${PRIORITY_META[task.priority].label}`}
        >
          {task.status === 'completed' ? <Check size={13} /> : task.status === 'abandoned' ? <Ban size={13} /> : <Square size={15} />}
        </button>
      ) : (
        <span className={`search-result-check status-${task.status} ${priorityClass(task.priority)}`} role="img" aria-label={PRIORITY_META[task.priority].label}>
          {task.status === 'completed' ? <Check size={13} /> : task.status === 'abandoned' ? <Ban size={13} /> : <Square size={15} />}
        </span>
      )}
      <button className="search-result-main" onClick={onSelect} aria-label={`打开任务：${task.title}`} aria-current={selected ? 'true' : undefined}>
        <span className="search-result-title">
          <strong title={task.title}><HighlightText text={task.title} query={query} /></strong>
          {task.parentPath.length > 0 && <small className="parent-path">{task.parentPath.map((parent) => parent.title).join(' › ')}</small>}
        </span>
        <span className="search-result-meta">
          {listName && <span><BriefcaseBusiness size={12} />{listName}</span>}
          {date && <span className="search-result-date"><CalendarClock size={12} />{date}</span>}
        </span>
      </button>
    </article>
  )
}

export function SearchListRow({ list, query, onSelect }: { list: ListDTO; query: string; onSelect: () => void }) {
  return (
    <button className="search-list-result" onClick={onSelect}>
      <ListIcon icon={list.icon} color={list.color} decorative size={17} className="search-list-icon" />
      <span>
        <strong><HighlightText text={list.name} query={query} /></strong>
        <small><ListTodo size={12} />{list.itemCount} 项内容</small>
      </span>
    </button>
  )
}

export function HighlightText({ text, query }: { text: string; query: string }) {
  const needle = query.trim()
  if (!needle) return text
  const source = text.toLocaleLowerCase()
  const target = needle.toLocaleLowerCase()
  const parts: React.ReactNode[] = []
  let offset = 0
  let index = source.indexOf(target, offset)
  while (index >= 0) {
    if (index > offset) parts.push(text.slice(offset, index))
    parts.push(<mark key={`${index}:${target}`}>{text.slice(index, index + needle.length)}</mark>)
    offset = index + needle.length
    index = source.indexOf(target, offset)
  }
  if (offset < text.length) parts.push(text.slice(offset))
  return <>{parts}</>
}

export function SearchEmptyIllustration() {
  return (
    <svg className="search-empty-art" viewBox="0 0 180 128" role="img" aria-label="使用望远镜搜索">
      <path d="M45 35c18-14 68-25 92-14 18 8 7 31-6 45-17 19-43 36-68 24-25-12-39-39-18-55Z" fill="var(--surface-muted)" />
      <path d="M63 50 50 72l14 15 17-25Z" fill="var(--primary)" />
      <path d="m117 50 13 22-14 15-17-25Z" fill="var(--primary)" />
      <path d="M76 49c4-10 23-10 28 0l13 35c4 12-4 24-16 24h-7c-4 0-7-3-7-7V75h-5v26c0 4-3 7-7 7h-6c-12 0-21-12-16-24l13-35Z" fill="var(--surface)" stroke="var(--text-secondary)" strokeWidth="1.5" strokeDasharray="2 2" />
      <circle cx="66" cy="53" r="17" fill="var(--surface)" stroke="var(--text)" strokeWidth="2" />
      <circle cx="112" cy="53" r="17" fill="var(--surface)" stroke="var(--text)" strokeWidth="2" />
      <circle cx="66" cy="53" r="11" fill="var(--text)" />
      <circle cx="112" cy="53" r="11" fill="var(--primary)" />
      <path d="M82 47c4-4 11-4 15 0v12c-4-4-11-4-15 0Z" fill="var(--surface)" stroke="var(--text)" strokeWidth="2" />
      <path d="m59 35 9-8m43 8-9-8" stroke="var(--text)" strokeWidth="2" strokeLinecap="round" />
      <path d="m139 70 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Zm-92 16 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill="var(--text)" />
    </svg>
  )
}

export function hasSearchCriteria(query: SearchQuery): boolean {
  if (query.kind === 'list') return query.text.trim().length > 0
  return Boolean(query.text?.trim() || query.listId || query.tagId || query.date || query.priority !== undefined || query.status)
}
