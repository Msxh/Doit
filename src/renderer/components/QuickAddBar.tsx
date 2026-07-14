import { useEffect, useRef, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import type { EntityKind, ListContentType } from '../../shared/types'

interface Props {
  contentType: ListContentType
  focusSignal: number
  onCreateTask: (title: string) => Promise<unknown>
  onCreateNote: (title: string) => Promise<unknown>
}

export default function QuickAddBar({ contentType, focusSignal, onCreateTask, onCreateNote }: Props) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<EntityKind>(contentType === 'note' ? 'note' : 'task')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setKind(contentType === 'note' ? 'note' : 'task'), [contentType])
  useEffect(() => { if (focusSignal) inputRef.current?.focus() }, [focusSignal])

  const add = async () => {
    if (!title.trim() || submitting) return
    setSubmitting(true)
    try {
      if (kind === 'task') await onCreateTask(title.trim())
      else await onCreateNote(title.trim())
      setTitle('')
      inputRef.current?.focus()
    } finally { setSubmitting(false) }
  }

  return (
    <div className="quick-add">
      {contentType === 'mixed' && <div className="quick-kind" role="group" aria-label="新增类型"><button type="button" className={kind === 'task' ? 'active' : ''} onClick={() => setKind('task')}>任务</button><button type="button" className={kind === 'note' ? 'active' : ''} onClick={() => setKind('note')}>笔记</button></div>}
      <Plus size={17} aria-hidden="true" />
      <input ref={inputRef} value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void add() }} placeholder={kind === 'task' ? '添加任务，按 Enter 保存' : '添加一条笔记'} aria-label={kind === 'task' ? '新任务标题' : '新笔记标题'} />
      <button type="button" className="quick-submit" onClick={() => void add()} disabled={!title.trim() || submitting} aria-label="保存">{submitting ? <span className="spinner" /> : <Check size={17} />}</button>
    </div>
  )
}
