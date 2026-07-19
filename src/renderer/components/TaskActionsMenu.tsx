import { useRef, useState } from 'react'
import {
  Ban, CalendarDays, CalendarX, Check, ChevronRight, Copy, CornerUpLeft, FileText, Flag,
  FolderInput, Link2, ListPlus, Pin, PinOff, RotateCcw, Search, StickyNote, Sun, Sunrise, Tags, Timer, Trash2, X
} from 'lucide-react'
import type { ListDTO, RelocateTaskInput, SectionDTO, TagDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { PRIORITY_META, PRIORITY_ORDER } from '../../shared/priority'
import { addCalendarDays, dateKeyInTimeZone } from '../../shared/zonedDate'
import { buildDateShortcutPatch, clearTaskDatePatch, currentTaskOccurrenceKey } from '../taskDates'
import FloatingMenu, { type FloatingMenuCloseReason } from './FloatingMenu'
import ListIcon from './ListIcon'
import SettingsSelect from './SettingsSelect'
import TaskSchedulePicker from './TaskSchedulePicker'

interface Props {
  task: TaskDTO
  anchor: HTMLElement
  anchorPoint?: { x: number; y: number } | null
  lists: ListDTO[]
  tags: TagDTO[]
  weekStartsOn: 0 | 1
  timeZone: string
  focusMinutes?: number
  onLoadSections?: (listId: string) => Promise<SectionDTO[]>
  onClose: () => void
  onUpdate: (patch: TaskPatchInput) => Promise<unknown>
  onRelocate?: (patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<unknown>
  onComplete: () => Promise<unknown>
  onAbandon?: () => Promise<unknown>
  onSkipOccurrence?: (occurrenceKey: string) => Promise<unknown>
  onRestore: () => Promise<unknown>
  onRemove: () => Promise<unknown>
  onOpenSubtask: () => void
  onStartFocus?: (mode: 'pomodoro' | 'stopwatch') => Promise<unknown>
  onDuplicate?: () => Promise<unknown>
  onCopyLink?: () => Promise<unknown>
  onOpenStickyNote?: () => Promise<unknown>
  onConvertToNote?: () => Promise<unknown>
  onCreateTag?: (name: string) => Promise<TagDTO>
}

export function taskMenuDateSummary(
  task: Pick<TaskDTO, 'localDate' | 'dueAt' | 'startAt'>,
  timeZone: string,
  now = new Date()
): string {
  const timestamp = task.dueAt ?? task.startAt
  const day = task.localDate ?? (timestamp ? dateKeyInTimeZone(new Date(timestamp), timeZone) : null)
  if (!day) return ''
  const today = dateKeyInTimeZone(now, timeZone)
  if (day === today) return '今天'
  if (day === addCalendarDays(today, 1)) return '明天'
  const [year, month, date] = day.split('-').map(Number)
  const currentYear = Number(today.slice(0, 4))
  return year === currentYear ? `${month}月${date}日` : `${year}年${month}月${date}日`
}

export default function TaskActionsMenu(props: Props) {
  const [submenu, setSubmenu] = useState<'move' | 'move-section' | 'tags' | 'focus' | 'estimate' | null>(null)
  const [moveSearch, setMoveSearch] = useState('')
  const [moveSections, setMoveSections] = useState<Record<string, SectionDTO[]>>({})
  const [moveSectionsLoading, setMoveSectionsLoading] = useState(false)
  const [moveSectionsFailed, setMoveSectionsFailed] = useState<Set<string>>(() => new Set())
  const [moveSectionListId, setMoveSectionListId] = useState<string | null>(null)
  const [tagDraft, setTagDraft] = useState<string[]>([])
  const [tagSearch, setTagSearch] = useState('')
  const [createdTags, setCreatedTags] = useState<TagDTO[]>([])
  const [creatingTag, setCreatingTag] = useState(false)
  const [estimateMode, setEstimateMode] = useState<'pomodoro' | 'duration'>('pomodoro')
  const [estimateValue, setEstimateValue] = useState('0')
  const moveTrigger = useRef<HTMLButtonElement>(null)
  const moveListTriggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const tagTrigger = useRef<HTMLButtonElement>(null)
  const focusTrigger = useRef<HTMLButtonElement>(null)
  const treeId = `task-actions-${props.task.id}`

  const closeTree = () => { setSubmenu(null); props.onClose() }
  const handleClose = (_reason: FloatingMenuCloseReason) => closeTree()
  const run = async (action: () => Promise<unknown>) => { try { await action(); closeTree() } catch { /* App owns error feedback and query rollback. */ } }
  const update = (patch: TaskPatchInput) => run(() => props.onUpdate(patch))
  const loadMoveSections = async () => {
    if (!props.onLoadSections) return
    setMoveSectionsLoading(true)
    const eligible = props.lists.filter((list) => list.contentType === 'task' || list.contentType === 'mixed')
    const results = await Promise.all(eligible.map(async (list) => {
      try { return { listId: list.id, sections: await props.onLoadSections!(list.id) } }
      catch { return { listId: list.id, sections: null } }
    }))
    setMoveSections(Object.fromEntries(results.filter((result): result is { listId: string; sections: SectionDTO[] } => result.sections !== null).map((result) => [result.listId, result.sections])))
    setMoveSectionsFailed(new Set(results.filter((result) => result.sections === null).map((result) => result.listId)))
    setMoveSectionsLoading(false)
  }
  const openMovePicker = () => {
    if (submenu === 'move' || submenu === 'move-section') return
    setMoveSearch('')
    setMoveSectionListId(null)
    setMoveSectionsFailed(new Set())
    setSubmenu('move')
    void loadMoveSections()
  }
  const openMoveSectionPicker = (listId: string) => {
    setMoveSectionListId(listId)
    setSubmenu('move-section')
  }
  const openTagPicker = () => {
    if (submenu === 'tags') return
    setTagDraft(props.task.tags.map((tag) => tag.id))
    setTagSearch('')
    setSubmenu('tags')
  }
  const openFocusPicker = () => {
    if (submenu === 'focus' || submenu === 'estimate') return
    setSubmenu('focus')
  }
  const focusMinutes = Math.max(1, Math.round(props.focusMinutes ?? 25))
  const openEstimateEditor = () => {
    const minutes = props.task.estimatedFocusMinutes ?? 0
    const mode = minutes > 0 && minutes % focusMinutes !== 0 ? 'duration' : 'pomodoro'
    setEstimateMode(mode)
    setEstimateValue(String(mode === 'pomodoro' ? minutes / focusMinutes : minutes))
    setSubmenu('estimate')
  }
  const changeEstimateMode = (next: 'pomodoro' | 'duration') => {
    const current = Number(estimateValue)
    const minutes = Number.isFinite(current) ? (estimateMode === 'pomodoro' ? current * focusMinutes : current) : 0
    setEstimateMode(next)
    setEstimateValue(String(next === 'pomodoro' ? Math.max(0, Math.round(minutes / focusMinutes)) : Math.max(0, Math.round(minutes))))
  }
  const estimateNumber = Number(estimateValue)
  const estimateMinutes = estimateMode === 'pomodoro' ? estimateNumber * focusMinutes : estimateNumber
  const estimateValid = estimateValue !== '' && Number.isInteger(estimateNumber) && estimateNumber >= 0 && estimateMinutes <= 525600
  const saveEstimate = () => {
    if (!estimateValid) return
    void update({ estimatedFocusMinutes: estimateMinutes > 0 ? estimateMinutes : null })
  }
  const toggleTag = (tagId: string) => {
    setTagDraft((current) => current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId])
  }
  const removeTag = (tagId: string) => {
    setTagDraft((current) => current.filter((id) => id !== tagId))
  }
  const saveTags = () => {
    const selected = new Set(tagDraft)
    void update({ tags: availableTags.filter((tag) => selected.has(tag.id)).map((tag) => tag.id) })
  }
  const availableTags = [...props.tags, ...createdTags.filter((created) => !props.tags.some((tag) => tag.id === created.id))]
  const trimmedTagSearch = tagSearch.trim()
  const normalizedTagSearch = trimmedTagSearch.toLocaleLowerCase()
  const visibleTags = availableTags.filter((tag) => tag.name.toLocaleLowerCase().includes(normalizedTagSearch))
  const exactTag = availableTags.find((tag) => tag.name.toLocaleLowerCase() === normalizedTagSearch)
  const createTag = async () => {
    if (!props.onCreateTag || !trimmedTagSearch || creatingTag) return
    if (exactTag) {
      if (!tagDraft.includes(exactTag.id)) toggleTag(exactTag.id)
      setTagSearch('')
      return
    }
    setCreatingTag(true)
    try {
      const created = await props.onCreateTag(trimmedTagSearch)
      setCreatedTags((current) => current.some((tag) => tag.id === created.id) ? current : [...current, created])
      setTagDraft((current) => current.includes(created.id) ? current : [...current, created.id])
      setTagSearch('')
    } catch {
      // The parent surfaces the create error and the current tag draft remains editable.
    } finally { setCreatingTag(false) }
  }
  const visibleMoveLists = props.lists.filter((list) => {
    if (list.contentType !== 'task' && list.contentType !== 'mixed') return false
    return list.name.toLocaleLowerCase().includes(moveSearch.trim().toLocaleLowerCase())
  })
  const dateSummary = taskMenuDateSummary(props.task, props.timeZone)
  const occurrenceKey = currentTaskOccurrenceKey(props.task)

  return (
    <>
      <FloatingMenu anchor={props.anchor} anchorPoint={props.anchorPoint} anchorPointPlacement="below-point" treeId={treeId} className="task-actions-menu" label={`任务操作：${props.task.title}`} onClose={handleClose}>
        {props.task.status === 'active' && <>
          <div className={`task-menu-section task-menu-dates${props.task.startAt || props.task.dueAt || props.task.localDate ? ' has-date' : ''}`} aria-label="日期快捷方式">
            <div className="task-menu-date-heading"><span>日期</span>{dateSummary && <small>{dateSummary}</small>}</div>
            <div>
              <button role="menuitem" aria-label="今天" title="今天" onClick={() => void update(buildDateShortcutPatch('today', new Date(), props.weekStartsOn, props.timeZone))}><Sun size={20} /></button>
              <button role="menuitem" aria-label="明天" title="明天" onClick={() => void update(buildDateShortcutPatch('tomorrow', new Date(), props.weekStartsOn, props.timeZone))}><Sunrise size={20} /></button>
              <button role="menuitem" aria-label="下周" title="下周" onClick={() => void update(buildDateShortcutPatch('next-week', new Date(), props.weekStartsOn, props.timeZone))}><span className="task-menu-next-week-icon"><CalendarDays size={20} /><small>7</small></span></button>
              <TaskSchedulePicker
                variant="menu"
                parentTreeId={treeId}
                value={{ startAt: props.task.startAt, dueAt: props.task.dueAt, allDay: props.task.allDay, localDate: props.task.localDate, timezone: props.task.timezone, repeatRule: props.task.repeatRule, reminders: props.task.reminders }}
                weekStartsOn={props.weekStartsOn}
                onApply={(patch) => void update(patch)}
              />
              {(props.task.startAt || props.task.dueAt || props.task.localDate) && <button role="menuitem" aria-label="清除日期" title="清除日期" onClick={() => void update(clearTaskDatePatch())}><CalendarX size={20} /></button>}
            </div>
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
          {props.task.status === 'active' && <button role="menuitem" onClick={() => void run(props.onComplete)}><Check size={16} />完成</button>}
          {props.task.status === 'active' && <button role="menuitem" onClick={() => { props.anchor.focus(); props.onOpenSubtask(); closeTree() }}><ListPlus size={16} />添加子任务</button>}
          {props.task.status === 'active' && props.task.parentTaskId && <button role="menuitem" onClick={() => void run(() => props.onRelocate ? props.onRelocate({ parentTaskId: null }) : Promise.resolve())}><CornerUpLeft size={16} />移出父任务</button>}
          {props.task.status === 'active' && <button role="menuitem" onClick={() => void update({ pinned: !props.task.pinned })}>{props.task.pinned ? <PinOff size={16} /> : <Pin size={16} />}{props.task.pinned ? '取消置顶' : '置顶'}</button>}
          {props.task.status === 'active' && props.onAbandon && <button role="menuitem" onClick={() => void run(props.onAbandon!)}><Ban size={16} />放弃</button>}
          {props.task.status === 'active' && occurrenceKey && props.onSkipOccurrence && <button role="menuitem" onClick={() => void run(() => props.onSkipOccurrence!(occurrenceKey))}><CalendarX size={16} />跳过本次</button>}
          {(props.task.status === 'completed' || props.task.status === 'abandoned') && <button role="menuitem" onClick={() => void run(props.onRestore)}><RotateCcw size={16} />恢复</button>}
        </div>

        {props.task.status !== 'deleted' && <div className="task-menu-section task-menu-actions">
          <button ref={moveTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'move' || submenu === 'move-section'} onPointerEnter={openMovePicker} onClick={openMovePicker}><FolderInput size={16} />移动到<ChevronRight size={15} /></button>
          <button ref={tagTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="dialog" aria-expanded={submenu === 'tags'} onPointerEnter={openTagPicker} onClick={openTagPicker}><Tags size={16} />标签<ChevronRight size={15} /></button>
        </div>}

        {props.task.status === 'active' && props.onStartFocus && <div className="task-menu-section task-menu-actions"><button ref={focusTrigger} role="menuitem" data-submenu-trigger="true" aria-haspopup="menu" aria-expanded={submenu === 'focus' || submenu === 'estimate'} onPointerEnter={openFocusPicker} onClick={openFocusPicker}><Timer size={16} />开始专注<ChevronRight size={15} /></button></div>}

        {props.task.status === 'active' && (props.onDuplicate || props.onCopyLink) && <div className="task-menu-section task-menu-actions">
          {props.onDuplicate && <button role="menuitem" onClick={() => void run(props.onDuplicate!)}><Copy size={16} />创建副本</button>}
          {props.onCopyLink && <button role="menuitem" onClick={() => void run(props.onCopyLink!)}><Link2 size={16} />复制链接</button>}
        </div>}

        <div className="task-menu-section task-menu-actions">
          {props.task.status === 'active' && props.onOpenStickyNote && <button role="menuitem" onClick={() => void run(props.onOpenStickyNote!)}><StickyNote size={16} />打开便签</button>}
          {props.task.status === 'active' && props.onConvertToNote && <button role="menuitem" onClick={() => void run(props.onConvertToNote!)}><FileText size={16} />转换为笔记</button>}
          {props.task.status === 'deleted' ? <button role="menuitem" onClick={() => void run(props.onRestore)}><RotateCcw size={16} />恢复</button> : <button className="danger" role="menuitem" onClick={() => void run(props.onRemove)}><Trash2 size={16} />删除</button>}
        </div>
      </FloatingMenu>

      {(submenu === 'move' || submenu === 'move-section') && moveTrigger.current && <FloatingMenu anchor={moveTrigger.current} treeId={treeId} placement="right-start" className="task-move-picker" label="移动任务到清单" restoreFocus onClose={() => setSubmenu(null)}>
        <label className="task-move-search"><Search size={16} /><span className="sr-only">搜索移动目标</span><input value={moveSearch} onChange={(event) => setMoveSearch(event.target.value)} placeholder="搜索" aria-label="搜索移动目标" /></label>
        <div className="task-move-options">
          {moveSectionsFailed.size > 0 && <button type="button" className="task-move-retry" onClick={() => void loadMoveSections()}>部分栏目读取失败，重试</button>}
          {visibleMoveLists.length ? visibleMoveLists.map((list) => {
            const sections = moveSections[list.id] ?? []
            const failed = moveSectionsFailed.has(list.id)
            const hasSections = sections.length > 0
            const currentAtRoot = list.id === props.task.listId && !props.task.sectionId
            return <button ref={(node) => { moveListTriggers.current[list.id] = node }} key={list.id} role="menuitem" disabled={moveSectionsLoading || failed} aria-haspopup={hasSections ? 'menu' : undefined} aria-expanded={hasSections ? submenu === 'move-section' && moveSectionListId === list.id : undefined} aria-current={currentAtRoot ? 'true' : undefined} onPointerEnter={() => { if (hasSections) openMoveSectionPicker(list.id) }} onClick={() => {
              if (hasSections) { openMoveSectionPicker(list.id); return }
              void run(() => props.onRelocate ? props.onRelocate({ listId: list.id, sectionId: null, parentTaskId: null }) : Promise.resolve())
            }}><ListIcon icon={list.icon} color={list.color} decorative size={15} /><span>{list.name}</span>{hasSections ? <ChevronRight className="task-move-branch" size={14} /> : currentAtRoot && <Check className="task-move-current" size={14} />}</button>
          }) : <span className="task-menu-empty">没有匹配的清单</span>}
        </div>
      </FloatingMenu>}

      {submenu === 'move-section' && moveSectionListId && moveListTriggers.current[moveSectionListId] && <FloatingMenu anchor={moveListTriggers.current[moveSectionListId]!} treeId={treeId} placement="right-start" className="task-section-picker" label={`移动到${props.lists.find((list) => list.id === moveSectionListId)?.name ?? '清单'}栏目`} restoreFocus onClose={() => setSubmenu('move')}>
        <div className="task-move-options">
          <button role="menuitem" aria-current={moveSectionListId === props.task.listId && !props.task.sectionId ? 'true' : undefined} onClick={() => void run(() => props.onRelocate ? props.onRelocate({ listId: moveSectionListId, sectionId: null, parentTaskId: null }) : Promise.resolve())}><FolderInput size={15} /><span>未分组</span>{moveSectionListId === props.task.listId && !props.task.sectionId && <Check className="task-move-current" size={14} />}</button>
          {(moveSections[moveSectionListId] ?? []).map((section) => <button key={section.id} role="menuitem" aria-current={section.id === props.task.sectionId ? 'true' : undefined} onClick={() => void run(() => props.onRelocate ? props.onRelocate({ listId: moveSectionListId, sectionId: section.id, parentTaskId: null }) : Promise.resolve())}><span className="task-section-dot" /><span>{section.name}</span>{section.id === props.task.sectionId && <Check className="task-move-current" size={14} />}</button>)}
        </div>
      </FloatingMenu>}

      {submenu === 'tags' && tagTrigger.current && <FloatingMenu anchor={tagTrigger.current} treeId={treeId} placement="right-start" className="task-tag-picker" label="设置任务标签" role="dialog" restoreFocus onClose={() => setSubmenu(null)}>
        <div className="task-tag-search"><Search size={16} aria-hidden="true" />{availableTags.filter((tag) => tagDraft.includes(tag.id)).map((tag) => <span key={tag.id} className="task-tag-selected"><span>{tag.name}</span><button type="button" aria-label={`移除标签：${tag.name}`} onClick={() => removeTag(tag.id)}><X size={13} /></button></span>)}<input value={tagSearch} onChange={(event) => setTagSearch(event.target.value)} placeholder="输入标签" aria-label="搜索标签" onKeyDown={(event) => { if (event.key === 'Enter' && trimmedTagSearch) { event.preventDefault(); void createTag() } }} /></div>
        <div className="task-tag-options" role="group" aria-label="标签列表">
          {visibleTags.length ? visibleTags.map((tag) => {
            const selected = tagDraft.includes(tag.id)
            return <button key={tag.id} type="button" role="checkbox" aria-checked={selected} style={tag.parentTagId ? { paddingLeft: 24 } : undefined} onClick={() => toggleTag(tag.id)}><span className="tag-check">{selected && <Check size={13} />}</span><span className="tag-dot" style={{ background: tag.color }} /><span>{tag.name}</span></button>
          }) : <div className="task-tag-empty"><Tags size={46} strokeWidth={1.35} /><span>{availableTags.length ? '没有匹配的标签' : '没有标签'}</span></div>}
          {props.onCreateTag && trimmedTagSearch && !exactTag && <button type="button" className="task-tag-create" disabled={creatingTag} onClick={() => void createTag()}>{creatingTag ? '新建中…' : `新建标签“${trimmedTagSearch}”`}</button>}
        </div>
        <div className="task-tag-actions"><button type="button" className="primary-button" onClick={saveTags}>保存</button><button type="button" className="secondary-button" onClick={() => setSubmenu(null)}>取消</button></div>
      </FloatingMenu>}

      {submenu === 'focus' && focusTrigger.current && props.onStartFocus && <FloatingMenu anchor={focusTrigger.current} treeId={treeId} placement="right-start" className="task-focus-picker" label="选择专注模式" restoreFocus onClose={() => setSubmenu(null)}>
        <div className="task-focus-options">
          <button role="menuitem" onClick={() => void run(() => props.onStartFocus!('pomodoro'))}>开始番茄专注</button>
          <button role="menuitem" onClick={() => void run(() => props.onStartFocus!('stopwatch'))}>开始正计时</button>
          <button role="menuitem" onClick={openEstimateEditor}>预计番茄 / 时长</button>
        </div>
      </FloatingMenu>}

      {submenu === 'estimate' && focusTrigger.current && <FloatingMenu anchor={focusTrigger.current} treeId={treeId} placement="right-start" className="task-estimate-editor" label="设置预计专注" role="dialog" restoreFocus onClose={() => setSubmenu('focus')}>
        <SettingsSelect className="task-estimate-select" ariaLabel="预计专注类型" value={estimateMode} parentTreeId={treeId} onChange={(value) => changeEstimateMode(value as 'pomodoro' | 'duration')} options={[{ value: 'pomodoro', label: '预计番茄' }, { value: 'duration', label: '预计时长' }]} />
        <label><input type="number" min="0" max={estimateMode === 'pomodoro' ? Math.floor(525600 / focusMinutes) : 525600} step="1" value={estimateValue} onChange={(event) => setEstimateValue(event.target.value)} aria-label={estimateMode === 'pomodoro' ? '预计番茄数量' : '预计时长分钟'} /><span>{estimateMode === 'pomodoro' ? '个番茄' : '分钟'}</span></label>
        <div><button type="button" className="primary-button" disabled={!estimateValid} onClick={saveEstimate}>确定</button><button type="button" className="secondary-button" onClick={() => setSubmenu('focus')}>取消</button></div>
      </FloatingMenu>}
    </>
  )
}
