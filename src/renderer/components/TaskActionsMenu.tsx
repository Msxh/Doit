import { useRef, useState } from 'react'
import {
  CalendarDays, CalendarX, Check, CheckCircle2, ChevronRight, Flag, FolderInput,
  ListPlus, Pin, PinOff, RotateCcw, Tags, Trash2
} from 'lucide-react'
import type { ListDTO, TagDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import { buildAllDayPatch, buildDateShortcutPatch, clearTaskDatePatch } from '../taskDates'
import FloatingMenu, { type FloatingMenuCloseReason } from './FloatingMenu'

interface Props {
  task: TaskDTO
  anchor: HTMLElement
  lists: ListDTO[]
  tags: TagDTO[]
  weekStartsOn: 0 | 1
  timeZone: string
  onClose: () => void
  onUpdate: (patch: TaskPatchInput) => Promise<unknown>
  onComplete: () => Promise<unknown>
  onRestore: () => Promise<unknown>
  onRemove: () => Promise<unknown>
  onOpenSubtask: () => void
}

export default function TaskActionsMenu(props: Props) {
  const [submenu, setSubmenu] = useState<'move' | 'tags' | null>(null)
  const moveTrigger = useRef<HTMLButtonElement>(null)
  const tagTrigger = useRef<HTMLButtonElement>(null)
  const treeId = `task-actions-${props.task.id}`

  const closeTree = () => { setSubmenu(null); props.onClose() }
  const handleClose = (_reason: FloatingMenuCloseReason) => closeTree()
  const run = async (action: () => Promise<unknown>) => { try { await action(); closeTree() } catch { /* App owns error feedback and query rollback. */ } }
  const update = (patch: TaskPatchInput) => run(() => props.onUpdate(patch))

  return (
    <>
      <FloatingMenu anchor={props.anchor} treeId={treeId} label={`任务操作：${props.task.title}`} onClose={handleClose}>
        {props.task.status === 'active' && <>
          <div className="task-menu-section task-menu-dates" aria-label="日期快捷方式">
            <button role="menuitem" onClick={() => void update(buildDateShortcutPatch('today', new Date(), props.weekStartsOn, props.timeZone))}>今天</button>
            <button role="menuitem" onClick={() => void update(buildDateShortcutPatch('tomorrow', new Date(), props.weekStartsOn, props.timeZone))}>明天</button>
            <button role="menuitem" onClick={() => void update(buildDateShortcutPatch('next-week', new Date(), props.weekStartsOn, props.timeZone))}>下周</button>
            <label className="task-menu-date-picker"><CalendarDays size={15} /><span>选择日期</span><input type="date" aria-label="选择任务日期" onChange={(event) => { if (event.target.value) void update(buildAllDayPatch(event.target.value, props.timeZone)) }} /></label>
            <button role="menuitem" onClick={() => void update(clearTaskDatePatch())}><CalendarX size={15} />清除日期</button>
          </div>
        </>}

        {props.task.status !== 'deleted' && (
          <div className="task-menu-section priority-menu-section" aria-label="优先级">
            <span>优先级</span>
            <div>
              {PRIORITY_ORDER.map((priority) => <button key={priority} role="menuitemradio" aria-checked={props.task.priority === priority} className={`priority-flag priority-${priority}`} title={PRIORITY_META[priority].label} aria-label={PRIORITY_META[priority].label} onClick={() => void update({ priority })}><Flag size={17} fill={props.task.priority === priority ? 'currentColor' : 'none'} /></button>)}
            </div>
          </div>
        )}

        <div className="task-menu-section task-menu-actions">
          {props.task.status === 'active' && <button role="menuitem" onClick={() => { props.anchor.focus(); props.onOpenSubtask(); closeTree() }}><ListPlus size={16} />添加子任务</button>}
          {props.task.status === 'active' && <button role="menuitem" onClick={() => void run(props.onComplete)}><CheckCircle2 size={16} />完成</button>}
          {props.task.status === 'completed' && <button role="menuitem" onClick={() => void run(props.onRestore)}><RotateCcw size={16} />恢复</button>}
          {props.task.status === 'active' && <button role="menuitem" onClick={() => void update({ pinned: !props.task.pinned })}>{props.task.pinned ? <PinOff size={16} /> : <Pin size={16} />}{props.task.pinned ? '取消置顶' : '置顶'}</button>}
          {props.task.status !== 'deleted' && <button ref={moveTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'move'} onClick={() => setSubmenu('move')}><FolderInput size={16} />移动到<ChevronRight size={15} /></button>}
          {props.task.status !== 'deleted' && <button ref={tagTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'tags'} onClick={() => setSubmenu('tags')}><Tags size={16} />标签<ChevronRight size={15} /></button>}
          {props.task.status === 'deleted' ? <button role="menuitem" onClick={() => void run(props.onRestore)}><RotateCcw size={16} />恢复</button> : <button className="danger" role="menuitem" onClick={() => { if (window.confirm('将此任务移至回收站？')) void run(props.onRemove) }}><Trash2 size={16} />移至回收站</button>}
        </div>
      </FloatingMenu>

      {submenu === 'move' && moveTrigger.current && <FloatingMenu anchor={moveTrigger.current} treeId={treeId} placement="right-start" label="移动任务到清单" restoreFocus onClose={() => setSubmenu(null)}>
        <div className="task-menu-section task-submenu-list">
          {props.lists.filter((list) => list.contentType === 'task' || list.contentType === 'mixed').map((list) => <button key={list.id} role="menuitem" onClick={() => void update({ listId: list.id })}>{list.id === props.task.listId && <Check size={14} />}{list.name}</button>)}
        </div>
      </FloatingMenu>}

      {submenu === 'tags' && tagTrigger.current && <FloatingMenu anchor={tagTrigger.current} treeId={treeId} placement="right-start" label="设置任务标签" restoreFocus onClose={() => setSubmenu(null)}>
        <div className="task-menu-section task-submenu-list">
          {props.tags.length ? props.tags.map((tag) => {
            const selected = props.task.tags.some((item) => item.id === tag.id)
            const next = selected ? props.task.tags.filter((item) => item.id !== tag.id).map((item) => item.id) : [...props.task.tags.map((item) => item.id), tag.id]
            return <button key={tag.id} role="menuitem" onClick={() => void update({ tags: next })}>{selected && <Check size={14} />}<span className="tag-dot" style={{ background: tag.color }} />{tag.name}</button>
          }) : <span className="task-menu-empty">暂无标签</span>}
        </div>
      </FloatingMenu>}
    </>
  )
}
