import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckSquare2, CircleX, Command, Search, Tag, X } from 'lucide-react'
import type { ListDTO, SearchQuery, TagDTO, TaskSearchQuery } from '../../shared/types'
import { unwrap } from '../api'
import {
  hasSearchCriteria,
  SearchEmptyIllustration,
  SearchListRow,
  SearchTaskRow,
  TaskSearchFilters
} from './SearchControls'

interface Props {
  open: boolean
  lists: ListDTO[]
  tags: TagDTO[]
  initialQuery: TaskSearchQuery
  onClose: () => void
  onOpenTask: (query: TaskSearchQuery, taskId?: string) => void
  onOpenList: (listId: string) => void
  onOpenTag?: (tagId: string) => void
  commands?: SearchCommand[]
}

export interface SearchCommand {
  id: string
  label: string
  description: string
  keywords?: string[]
  shortcut?: string
  run: () => void
}

type DialogSearchQuery = SearchQuery | { kind: 'tag'; text: string }

export default function SearchDialog({ open, lists, tags, initialQuery, onClose, onOpenTask, onOpenList, onOpenTag, commands = [] }: Props) {
  const [query, setQuery] = useState<DialogSearchQuery>(initialQuery)
  const [taskFiltersOpen, setTaskFiltersOpen] = useState(hasTaskFilters(initialQuery))
  const inputRef = useRef<HTMLInputElement>(null)
  const deferredQuery = useDeferredValue(query)
  const canShowCommands = deferredQuery.kind === 'task' && !hasTaskFilters(deferredQuery)
  const commandText = canShowCommands ? deferredQuery.text?.trim() ?? '' : ''
  const commandMode = commandText.startsWith('>')
  const commandNeedle = (commandMode ? commandText.slice(1) : commandText).trim().toLocaleLowerCase()
  const matchingCommands = canShowCommands
    ? commands.filter((command) => [command.label, command.description, ...(command.keywords ?? [])].join(' ').toLocaleLowerCase().includes(commandNeedle)).slice(0, 9)
    : []
  const remoteQuery = deferredQuery.kind === 'tag' ? null : deferredQuery
  const canSearch = Boolean(remoteQuery && hasSearchCriteria(remoteQuery) && !commandMode)
  const searchQuery = useQuery({
    queryKey: ['search', 'dialog', deferredQuery],
    queryFn: async () => unwrap(await window.doit.search.query(remoteQuery!)),
    enabled: open && canSearch,
    staleTime: 10_000
  })

  useEffect(() => {
    if (!open) return
    setQuery(initialQuery)
    setTaskFiltersOpen(hasTaskFilters(initialQuery))
    const timer = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(timer)
  }, [open])

  if (!open) return null

  const text = query.text ?? ''
  const results = searchQuery.data
  const listNames = new Map(lists.map((list) => [list.id, list.name]))
  const matchingTags = query.kind === 'tag'
    ? tags.filter((tag) => !text.trim() || tag.name.toLocaleLowerCase().includes(text.trim().toLocaleLowerCase()))
    : []

  const setText = (value: string) => {
    if (query.kind === 'tag') setQuery({ kind: 'tag', text: value })
    else if (query.kind === 'list') setQuery({ kind: 'list', text: value })
    else setQuery({ ...query, text: value })
  }

  const openTaskSearch = () => {
    const taskQuery: TaskSearchQuery = query.kind === 'task' ? query : { kind: 'task', text: query.text }
    setQuery(taskQuery)
    setTaskFiltersOpen(true)
  }

  const openListSearch = () => {
    setQuery({ kind: 'list', text })
    setTaskFiltersOpen(false)
  }

  const openTagSearch = () => {
    setQuery({ kind: 'tag', text })
    setTaskFiltersOpen(false)
  }

  const executeCommand = (command: SearchCommand) => {
    onClose()
    command.run()
  }

  const submit = () => {
    if (query.kind === 'tag') {
      const first = matchingTags[0]
      if (first) onOpenTag?.(first.id)
      return
    }
    if (matchingCommands[0] && (commandMode || !canSearch)) {
      executeCommand(matchingCommands[0])
      return
    }
    if (!remoteQuery || !hasSearchCriteria(remoteQuery)) return
    if (remoteQuery.kind === 'list') {
      const first = results?.lists[0]
      if (first) onOpenList(first.id)
      return
    }
    onOpenTask(remoteQuery)
  }

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
    if (event.key !== 'Tab') return
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return (
    <div className="modal-layer search-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="search-dialog" role="dialog" aria-modal="true" aria-label="搜索任务和清单" onKeyDown={trapFocus}>
        <div className="search-input-wrap">
          <Search size={20} strokeWidth={1.7} aria-hidden="true" />
          <input
            ref={inputRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') submit() }}
            placeholder="搜索"
            aria-label="搜索关键词"
          />
          {text && <button onClick={() => setText('')} aria-label="清除搜索关键词"><CircleX size={16} /></button>}
          <button onClick={onClose} aria-label="关闭搜索"><X size={19} /></button>
        </div>

        <div className="search-filter-bar">
          {query.kind === 'task' && taskFiltersOpen ? (
            <>
              <button className="search-kind-active" onClick={() => { setQuery({ kind: 'task', text }); setTaskFiltersOpen(false) }} aria-label="清除并收起任务筛选">
                <CheckSquare2 size={13} />任务<X size={12} />
              </button>
              <TaskSearchFilters query={query} lists={lists} tags={tags} onChange={setQuery} />
            </>
          ) : (
            <div className="search-kind-switch" role="group" aria-label="搜索类型">
              <button className={query.kind === 'task' ? 'active' : ''} onClick={openTaskSearch} aria-pressed={query.kind === 'task'}>任务</button>
              <button className={query.kind === 'tag' ? 'active' : ''} onClick={openTagSearch} aria-pressed={query.kind === 'tag'}>标签</button>
              <button className={query.kind === 'list' ? 'active' : ''} onClick={openListSearch} aria-pressed={query.kind === 'list'}>清单</button>
            </div>
          )}
        </div>

        <div className="search-results" aria-live="polite">
          {matchingCommands.length > 0 && <section className="search-result-section search-command-section" aria-labelledby="dialog-command-results">
            <h2 id="dialog-command-results">快捷命令</h2>
            {matchingCommands.map((command) => <button className="search-command-row" type="button" key={command.id} onClick={() => executeCommand(command)}>
              <span><Command size={15} aria-hidden="true" /></span><span><strong>{command.label}</strong><small>{command.description}</small></span>{command.shortcut && <kbd>{command.shortcut}</kbd>}
            </button>)}
          </section>}
          {query.kind === 'tag' ? (
            matchingTags.length ? <section className="search-result-section" aria-labelledby="dialog-tag-results">
              <h2 id="dialog-tag-results">标签</h2>
              {matchingTags.map((tag) => <button key={tag.id} className="search-tag-result" type="button" aria-label={`搜索标签：${tag.name}`} onClick={() => onOpenTag?.(tag.id)}><Tag size={15} aria-hidden="true" /><span>{tag.name}</span><i style={{ backgroundColor: tag.color }} aria-hidden="true" /></button>)}
            </section> : <div className="no-results"><Tag size={23} /><p>没有匹配的标签</p><span>试试更短的关键词</span></div>
          ) : commandMode ? (
            matchingCommands.length === 0 ? <div className="no-results"><Command size={23} /><p>没有匹配的命令</p><span>试试“&gt;今天”或“&gt;设置”</span></div> : null
          ) : !canSearch ? (
            matchingCommands.length > 0 ? <p className="search-command-hint">输入关键词搜索任务，输入 “&gt;” 仅查看命令</p> :
            <div className="search-hint"><SearchEmptyIllustration /><p>输入关键词即可搜索</p></div>
          ) : searchQuery.isLoading ? (
            <div className="search-loading"><span className="spinner" />正在搜索</div>
          ) : searchQuery.isError ? (
            <div className="search-error"><p>搜索失败，请稍后重试</p><button onClick={() => searchQuery.refetch()}>重试</button></div>
          ) : deferredQuery.kind === 'task' && results?.tasks.length ? (
            <section className="search-result-section" aria-labelledby="dialog-task-results">
              <h2 id="dialog-task-results">任务</h2>
              {results.tasks.map((task) => (
                <SearchTaskRow
                  key={task.id}
                  task={task}
                  query={deferredQuery.text ?? ''}
                  listName={listNames.get(task.listId)}
                  onSelect={() => onOpenTask(deferredQuery, task.id)}
                />
              ))}
              <p className="search-dialog-footer">按 Enter 查看完整搜索结果</p>
            </section>
          ) : deferredQuery.kind === 'list' && results?.lists.length ? (
            <section className="search-result-section" aria-labelledby="dialog-list-results">
              <h2 id="dialog-list-results">清单</h2>
              {results.lists.map((list) => <SearchListRow key={list.id} list={list} query={deferredQuery.text} onSelect={() => onOpenList(list.id)} />)}
            </section>
          ) : (
            <div className="no-results"><Search size={23} /><p>没有找到“{deferredQuery.text || '符合条件的任务'}”</p><span>试试更短的关键词或减少筛选条件</span></div>
          )}
        </div>
      </div>
    </div>
  )
}

function hasTaskFilters(query: TaskSearchQuery): boolean {
  return Boolean(query.listId || query.tagId || query.date || query.priority !== undefined || query.status)
}
