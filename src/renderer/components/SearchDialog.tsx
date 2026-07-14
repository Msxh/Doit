import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckSquare2, FileText, Search, X } from 'lucide-react'
import type { EntityKind } from '../../shared/types'
import { unwrap } from '../api'

interface Props {
  open: boolean
  onClose: () => void
  onSelect: (selection: { kind: EntityKind; id: string }) => void
}

export default function SearchDialog({ open, onClose, onSelect }: Props) {
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const searchQuery = useQuery({ queryKey: ['search', text], queryFn: async () => unwrap(await window.doit.search.query(text.trim())), enabled: open && text.trim().length > 0, staleTime: 30_000 })
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 20); else setText('') }, [open])
  if (!open) return null
  const results = searchQuery.data
  return (
    <div className="modal-layer search-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="search-dialog" role="dialog" aria-modal="true" aria-label="搜索任务和笔记">
        <div className="search-input-wrap"><Search size={20} /><input ref={inputRef} value={text} onChange={(event) => setText(event.target.value)} placeholder="搜索任务、笔记、标签…" aria-label="搜索关键词" /><kbd>Esc</kbd><button onClick={onClose} aria-label="关闭搜索"><X size={17} /></button></div>
        <div className="search-results">
          {!text.trim() ? <SearchHint /> : searchQuery.isLoading ? <div className="search-loading"><span className="spinner" />正在搜索</div> : results && results.tasks.length + results.notes.length > 0 ? (
            <>
              {results.tasks.map((task) => <button key={task.id} onClick={() => onSelect({ kind: 'task', id: task.id })}><CheckSquare2 size={17} /><span><strong>{task.title}</strong><small>{task.descriptionText || '任务'}</small></span></button>)}
              {results.notes.map((note) => <button key={note.id} onClick={() => onSelect({ kind: 'note', id: note.id })}><FileText size={17} /><span><strong>{note.title}</strong><small>{note.contentText || '笔记'}</small></span></button>)}
            </>
          ) : <div className="no-results"><Search size={22} /><p>没有找到“{text}”</p><span>试试更短的关键词</span></div>}
        </div>
      </div>
    </div>
  )
}

function SearchHint() {
  return <div className="search-hint"><p>快速定位任何内容</p><div><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 打开</span></div></div>
}

