import { useState } from 'react'
import { Save, Search, X } from 'lucide-react'
import type { ListDTO, TagDTO, TaskDTO, TaskSearchQuery } from '../../shared/types'
import {
  hasSearchCriteria,
  SearchEmptyIllustration,
  SearchTaskRow,
  TaskSearchFilters
} from './SearchControls'

interface Props {
  query: TaskSearchQuery
  lists: ListDTO[]
  tags: TagDTO[]
  tasks: TaskDTO[]
  loading: boolean
  error: boolean
  selectedTaskId?: string
  onQueryChange: (query: TaskSearchQuery) => void
  onSelect: (taskId: string) => void
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onRetry: () => void
  onClose: () => void
  onSaveFilter?: (name: string) => Promise<void>
}

export default function SearchResultsView(props: Props) {
  const [savingFilter, setSavingFilter] = useState(false)
  const [filterSaving, setFilterSaving] = useState(false)
  const [filterName, setFilterName] = useState('')
  const [filterError, setFilterError] = useState('')
  const listNames = new Map(props.lists.map((list) => [list.id, list.name]))
  const canSearch = hasSearchCriteria(props.query)
  const saveFilter = async () => {
    const name = filterName.trim()
    if (!name || !props.onSaveFilter || filterSaving) return
    setFilterError('')
    setFilterSaving(true)
    try { await props.onSaveFilter(name); setFilterName(''); setSavingFilter(false) }
    catch { setFilterName(name); setFilterError('保存过滤器失败，请重试') }
    finally { setFilterSaving(false) }
  }
  return (
    <section className="search-page" aria-labelledby="search-page-title">
      <header className="search-page-header">
        <div className="search-page-title-row">
          <button className="search-page-close" onClick={props.onClose} aria-label="关闭搜索结果"><X size={18} /></button>
          <Search size={19} aria-hidden="true" />
          <h1 id="search-page-title" data-detail-focus-fallback tabIndex={-1}>搜索</h1>
          <input
            value={props.query.text ?? ''}
            onChange={(event) => props.onQueryChange({ ...props.query, text: event.target.value })}
            placeholder="输入关键词"
            aria-label="搜索关键词"
          />
          <span className="search-page-count">{props.tasks.length} 项</span>
          {canSearch && props.onSaveFilter && (savingFilter ? <form className="search-save-filter-form" onSubmit={(event) => { event.preventDefault(); void saveFilter() }}><input autoFocus aria-label="过滤器名称" value={filterName} disabled={filterSaving} onChange={(event) => setFilterName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape' && !filterSaving) { event.preventDefault(); setSavingFilter(false); setFilterName(''); setFilterError('') } }} placeholder="过滤器名称" /><button className="primary-button" type="submit" disabled={filterSaving || !filterName.trim()}><Save size={14} />{filterSaving ? '保存中…' : '保存'}</button><button type="button" disabled={filterSaving} aria-label="取消保存过滤器" onClick={() => { setSavingFilter(false); setFilterName(''); setFilterError('') }}><X size={14} /></button></form> : <button className="secondary-button" onClick={() => { setSavingFilter(true); setFilterError('') }}><Save size={14} />保存过滤器</button>)}
        </div>
        {filterError && <p className="search-save-filter-error" role="alert">{filterError}</p>}
        <TaskSearchFilters query={props.query} lists={props.lists} tags={props.tags} onChange={props.onQueryChange} />
      </header>

      <div className="search-page-results" aria-live="polite">
        {!canSearch ? (
          <div className="search-page-empty"><SearchEmptyIllustration /><p>输入关键词或选择筛选条件</p></div>
        ) : props.loading ? (
          <div className="search-loading"><span className="spinner" />正在搜索</div>
        ) : props.error ? (
          <div className="search-error"><p>搜索失败，请稍后重试</p><button onClick={props.onRetry}>重试</button></div>
        ) : props.tasks.length ? (
          <section className="search-page-section" aria-labelledby="search-page-task-results">
            <h2 id="search-page-task-results">任务</h2>
            {props.tasks.map((task) => (
              <SearchTaskRow
                key={task.id}
                task={task}
                query={props.query.text ?? ''}
                listName={listNames.get(task.listId)}
                selected={props.selectedTaskId === task.id}
                onSelect={() => props.onSelect(task.id)}
                onToggle={() => props.onToggleCompletion(task)}
              />
            ))}
          </section>
        ) : (
          <div className="no-results"><Search size={24} /><p>没有找到符合条件的任务</p><span>试试更短的关键词或减少筛选条件</span></div>
        )}
      </div>
    </section>
  )
}
