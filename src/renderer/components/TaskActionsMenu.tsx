import { useRef, useState } from 'react'
import {
  Ban, CalendarDays, CalendarX, Check, ChevronRight, Copy, CornerUpLeft, FileText, Flag,
  FolderInput, Link2, ListPlus, Pin, PinOff, RotateCcw, StickyNote, Sun, Sunrise, Tags, Timer, TimerReset, Trash2
} from 'lucide-react'
import type { ListDTO, RelocateTaskInput, TagDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import { buildAllDayPatch, buildDateShortcutPatch, clearTaskDatePatch } from '../taskDates'
import FloatingMenu, { type FloatingMenuCloseReason } from './FloatingMenu'

interface Props {
  task: TaskDTO
  anchor: HTMLElement
  anchorPoint?: { x: number; y: number } | null
  lists: ListDTO[]
  tags: TagDTO[]
  weekStartsOn: 0 | 1
  timeZone: string
  onClose: () => void
  onUpdate: (patch: TaskPatchInput) => Promise<unknown>
  onRelocate?: (patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<unknown>
  onComplete: () => Promise<unknown>
  onAbandon?: () => Promise<unknown>
  onRestore: () => Promise<unknown>
  onRemove: () => Promise<unknown>
  onOpenSubtask: () => void
  onStartFocus?: (mode: 'pomodoro' | 'stopwatch') => Promise<unknown>
  onDuplicate?: () => Promise<unknown>
  onCopyLink?: () => Promise<unknown>
  onOpenStickyNote?: () => Promise<unknown>
  onConvertToNote?: () => Promise<unknown>
}

export default function TaskActionsMenu(props: Props) {
  const [submenu, setSubmenu] = useState<'move' | 'tags' | 'focus' | null>(null)
  const moveTrigger = useRef<HTMLButtonElement>(null)
  const tagTrigger = useRef<HTMLButtonElement>(null)
  const focusTrigger = useRef<HTMLButtonElement>(null)
  const treeId = `task-actions-${props.task.id}`

  const closeTree = () => { setSubmenu(null); props.onClose() }
  const handleClose = (_reason: FloatingMenuCloseReason) => closeTree()
  const run = async (action: () => Promise<unknown>) => { try { await action(); closeTree() } catch { /* App owns error feedback and query rollback. */ } }
  const update = (patch: TaskPatchInput) => run(() => props.onUpdate(patch))

  return (
    <>
      <FloatingMenu anchor={props.anchor} anchorPoint={props.anchorPoint} treeId={treeId} className="task-actions-menu" label={`任务操作：${props.task.title}`} onClose={handleClose}>
        {props.task.status === 'active' && <>
          <div className="task-menu-section task-menu-dates" aria-label="日期快捷方式">
            <span>日期</span>
            <div>
              <button role="menuitem" aria-label="今天" title="今天" onClick={() => void update(buildDateShortcutPatch('today', new Date(), props.weekStartsOn, props.timeZone))}><Sun size={20} /></button>
              <button role="menuitem" aria-label="明天" title="明天" onClick={() => void update(buildDateShortcutPatch('tomorrow', new Date(), props.weekStartsOn, props.timeZone))}><Sunrise size={20} /></button>
              <button role="menuitem" aria-label="下周" title="下周" onClick={() => void update(buildDateShortcutPatch('next-week', new Date(), props.weekStartsOn, props.timeZone))}><span className="task-menu-next-week-icon"><CalendarDays size={20} /><small>7</small></span></button>
              <label className="task-menu-date-picker" title="选择日期"><CalendarDays size={20} /><span className="sr-only">选择日期</span><input type="date" aria-label="选择任务日期" onChange={(event) => { if (event.target.value) void update(buildAllDayPatch(event.target.value, props.timeZone)) }} /></label>
            </div>
            {(props.task.startAt || props.task.dueAt || props.task.localDate) && <button className="task-menu-clear-date" role="menuitem" onClick={() => void update(clearTaskDatePatch())}><CalendarX size={15} />清除日期</button>}
          </div>
        </>}

        {props.task.status !== 'deleted' && (
          <div className="task-menu-section priority-menu-section" aria-label="优先级">
            <span>优先级</span>
            <div>
              {PRIORITY_ORDER.map((priority) => <button key={priority} role="menuitemradio" aria-checked={props.task.priority === priority} className={`priority-flag priority-${priority}`} title={PRIORITY_META[priority].label} aria-label={PRIORITY_META[priority].label} onClick={() => void update({ priority })}><Flag size={17} fill={priority === 'none' ? 'none' : 'currentColor'} /></button>)}
            </div>
          </div>
        )}

        <div className="task-menu-section task-menu-actions">
          {props.task.status === 'active' && <button role="menuitem" onClick={() => { props.anchor.focus(); props.onOpenSubtask(); closeTree() }}><ListPlus size={16} />添加子任务</button>}
          {props.task.status === 'active' && props.task.parentTaskId && <button role="menuitem" onClick={() => void run(() => props.onRelocate ? props.onRelocate({ parentTaskId: null }) : Promise.resolve())}><CornerUpLeft size={16} />移出父任务</button>}
          {props.task.status === 'active' && <button role="menuitem" onClick={() => void update({ pinned: !props.task.pinned })}>{props.task.pinned ? <PinOff size={16} /> : <Pin size={16} />}{props.task.pinned ? '取消置顶' : '置顶'}</button>}
          {props.task.status === 'active' && props.onAbandon && <button role="menuitem" onClick={() => void run(props.onAbandon!)}><Ban size={16} />放弃</button>}
          {(props.task.status === 'completed' || props.task.status === 'abandoned') && <button role="menuitem" onClick={() => void run(props.onRestore)}><RotateCcw size={16} />恢复</button>}
        </div>

        {props.task.status !== 'deleted' && <div className="task-menu-section task-menu-actions">
          {props.task.status !== 'deleted' && <button ref={moveTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'move'} onClick={() => setSubmenu('move')}><FolderInput size={16} />移动到<ChevronRight size={15} /></button>}
          {props.task.status !== 'deleted' && <button ref={tagTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'tags'} onClick={() => setSubmenu('tags')}><Tags size={16} />标签<ChevronRight size={15} /></button>}
        </div>}

        {props.task.status === 'active' && props.onStartFocus && <div className="task-menu-section task-menu-actions"><button ref={focusTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'focus'} onClick={() => setSubmenu('focus')}><Timer size={16} />开始专注<ChevronRight size={15} /></button></div>}

        {props.task.status === 'active' && (props.onDuplicate || props.onCopyLink) && <div className="task-menu-section task-menu-actions">
          {props.onDuplicate && <button role="menuitem" onClick={() => void run(props.onDuplicate!)}><Copy size={16} />创建副本</button>}
          {props.onCopyLink && <button role="menuitem" onClick={() => void run(props.onCopyLink!)}><Link2 size={16} />复制链接</button>}
        </div>}

        <div className="task-menu-section task-menu-actions">
          {props.task.status === 'active' && props.onOpenStickyNote && <button role="menuitem" onClick={() => void run(props.onOpenStickyNote!)}><StickyNote size={16} />打开便签</button>}
          {props.task.status === 'active' && props.onConvertToNote && <button role="menuitem" onClick={() => { if (window.confirm('转换后原任务将保留在回收站，继续吗？')) void run(props.onConvertToNote!) }}><FileText size={16} />转换为笔记</button>}
          {props.task.status === 'deleted' ? <button role="menuitem" onClick={() => void run(props.onRestore)}><RotateCcw size={16} />恢复</button> : <button className="danger" role="menuitem" onClick={() => { if (window.confirm('将此任务移至回收站？')) void run(props.onRemove) }}><Trash2 size={16} />删除</button>}
        </div>
      </FloatingMenu>

      {submenu === 'move' && moveTrigger.current && <FloatingMenu anchor={moveTrigger.current} treeId={treeId} placement="right-start" label="移动任务到清单" restoreFocus onClose={() => setSubmenu(null)}>
        <div className="task-menu-section task-submenu-list">
          {props.lists.filter((list) => list.contentType === 'task' || list.contentType === 'mixed').map((list) => <button key={list.id} role="menuitem" onClick={() => void run(() => props.onRelocate ? props.onRelocate({ listId: list.id, sectionId: null, parentTaskId: null }) : Promise.resolve())}>{list.id === props.task.listId && <Check size={14} />}{list.name}</button>)}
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

      {submenu === 'focus' && focusTrigger.current && props.onStartFocus && <FloatingMenu anchor={focusTrigger.current} treeId={treeId} placement="right-start" label="选择专注模式" restoreFocus onClose={() => setSubmenu(null)}>
        <div className="task-menu-section task-submenu-list">
          <button role="menuitem" onClick={() => void run(() => props.onStartFocus!('pomodoro'))}><Timer size={16} />番茄专注</button>
          <button role="menuitem" onClick={() => void run(() => props.onStartFocus!('stopwatch'))}><TimerReset size={16} />正向计时</button>
        </div>
      </FloatingMenu>}
    </>
  )
}
