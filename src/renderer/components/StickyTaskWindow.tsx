import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, Flag, Minus, X } from 'lucide-react'
import type { RichTextDocument, TaskDTO, TaskPatchInput } from '../../shared/types'
import { formatDate, unwrap } from '../api'

export default function StickyTaskWindow({ taskId }: { taskId: string }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const taskQuery = useQuery({
    queryKey: ['sticky-task', taskId],
    queryFn: async () => unwrap(await window.doit.tasks.get(taskId)),
    retry: false
  })
  const task = taskQuery.data

  useEffect(() => {
    document.body.classList.add('sticky-window-mode')
    return () => document.body.classList.remove('sticky-window-mode')
  }, [])
  useEffect(() => {
    if (!task) return
    setTitle(task.title)
    setDescription(task.descriptionText)
    document.title = `${task.title} · Doit 便签`
  }, [task?.id, task?.revision])
  useEffect(() => window.doit.events.onEntityChanged((event) => {
    if ((event.entity === 'task' && (!event.id || event.id === taskId)) || event.entity === 'list' || event.entity === 'tag') {
      void queryClient.invalidateQueries({ queryKey: ['sticky-task', taskId] })
    }
  }), [queryClient, taskId])

  const update = useMutation({
    mutationFn: async ({ current, patch }: { current: TaskDTO; patch: TaskPatchInput }) => unwrap(await window.doit.tasks.update(current.id, patch, current.revision)),
    onSuccess: (updated) => { setError(null); queryClient.setQueryData(['sticky-task', taskId], updated) },
    onError: (cause) => { setError(cause instanceof Error ? cause.message : '保存失败'); void taskQuery.refetch() }
  })

  const saveTitle = () => {
    const value = title.trim()
    if (!task || !value || value === task.title) { if (!value) setTitle(task?.title ?? ''); return }
    update.mutate({ current: task, patch: { title: value } })
  }
  const saveDescription = () => {
    if (!task || description === task.descriptionText) return
    update.mutate({ current: task, patch: { description: plainTextDocument(description), descriptionText: description } })
  }
  const toggleCompleted = async () => {
    if (!task) return
    try {
      const updated = task.status === 'active'
        ? unwrap(await window.doit.tasks.complete(task.id, null, true))
        : unwrap(await window.doit.tasks.restore(task.id))
      queryClient.setQueryData(['sticky-task', taskId], updated)
      setError(null)
    } catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败') }
  }

  if (taskQuery.isLoading) return <main className="sticky-task-window sticky-state">正在打开便签…</main>
  if (taskQuery.isError || !task) return <main className="sticky-task-window sticky-state"><strong>无法打开任务</strong><span>{taskQuery.error instanceof Error ? taskQuery.error.message : '任务不存在或已删除'}</span><button onClick={window.doit.window.close}>关闭</button></main>

  const dateLabel = formatDate(task.dueAt ?? task.startAt, task.localDate)
  return <main className="sticky-task-window">
    <header className="sticky-titlebar">
      <span className="sticky-brand"><span aria-hidden="true" />Doit 便签</span>
      <div className="sticky-window-controls">
        <button type="button" onClick={window.doit.window.minimize} aria-label="最小化便签"><Minus size={15} /></button>
        <button type="button" onClick={window.doit.window.close} aria-label="关闭便签"><X size={16} /></button>
      </div>
    </header>
    <section className="sticky-content">
      <div className="sticky-task-heading">
        <button type="button" className={`sticky-check ${task.status}`} onClick={() => void toggleCompleted()} aria-label={task.status === 'active' ? '完成任务' : '恢复任务'} aria-pressed={task.status !== 'active'}>{task.status !== 'active' && <Check size={15} />}</button>
        <input aria-label="任务标题" value={title} onChange={(event) => setTitle(event.target.value)} onBlur={saveTitle} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      </div>
      <div className="sticky-task-meta">
        {dateLabel && <span><CalendarDays size={14} />{dateLabel}</span>}
        {task.priority !== 'none' && <span className={`sticky-priority ${task.priority}`}><Flag size={14} fill="currentColor" />{priorityLabel(task.priority)}</span>}
      </div>
      <textarea aria-label="任务备注" placeholder="添加备注…" value={description} onChange={(event) => setDescription(event.target.value)} onBlur={saveDescription} />
      {error && <p className="sticky-error" role="alert">{error}</p>}
      {update.isPending && <span className="sticky-saving" role="status">正在保存…</span>}
    </section>
  </main>
}

function priorityLabel(priority: TaskDTO['priority']): string {
  return priority === 'high' ? '高优先级' : priority === 'medium' ? '中优先级' : priority === 'low' ? '低优先级' : ''
}

function plainTextDocument(value: string): RichTextDocument {
  return {
    type: 'doc',
    content: value.split('\n').map((line) => line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' })
  }
}
