import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, NotebookTabs, PanelRightOpen, Plus, Printer, Settings2, X } from 'lucide-react'
import { CALENDAR_MENU_VIEWS, CALENDAR_VIEWS, type CalendarViewId } from '../calendarDates'
import type { CalendarColorMode, CalendarContentStyle, CalendarHabitColorMode, ListDTO } from '../../shared/types'
import ColorPalettePicker from './ColorPalettePicker'
import FloatingMenu from './FloatingMenu'
import ListIcon from './ListIcon'
import SettingsSelect from './SettingsSelect'

interface CalendarToolbarProps {
  title: string
  activeView: CalendarViewId
  calendarNavigationOpen: boolean
  showLunar: boolean
  showHolidays: boolean
  calendarColorMode?: CalendarColorMode
  calendarContentStyle?: CalendarContentStyle
  calendarHabitColorMode?: CalendarHabitColorMode
  calendarHabitFixedColor?: string
  showWeekends?: boolean
  showCompleted?: boolean
  showRepeating?: boolean
  showHabits?: boolean
  showFocusRecords?: boolean
  showHeatmap?: boolean
  showTypeIcons?: boolean
  lists: ListDTO[]
  hiddenListIds: Set<string>
  arranging: boolean
  entryVisibility?: { tasks: boolean; habits: boolean; focus: boolean }
  onAdd: (trigger: HTMLButtonElement) => void
  onChangeView: (view: CalendarViewId) => void
  onPrevious: () => void
  onToday: () => void
  onNext: () => void
  onToggleLunar: () => void
  onToggleHolidays: () => void
  onCalendarColorModeChange?: (mode: CalendarColorMode) => void
  onCalendarContentStyleChange?: (style: CalendarContentStyle) => void
  onCalendarHabitColorModeChange?: (mode: CalendarHabitColorMode) => void
  onCalendarHabitFixedColorChange?: (color: string) => void
  onListColorChange?: (listId: string, color: string) => void
  onToggleWeekends?: () => void
  onToggleCompleted?: () => void
  onToggleRepeating?: () => void
  onToggleHabits?: () => void
  onToggleFocusRecords?: () => void
  onToggleHeatmap?: () => void
  onToggleTypeIcons?: () => void
  onToggleList: (listId: string) => void
  onShowAllLists: () => void
  onToggleEntry?: (kind: 'tasks' | 'habits' | 'focus') => void
  onToggleArrange: () => void
  onOpenCalendarSubscriptions?: () => void
  onToggleCalendarNavigation: () => void
}

export default function CalendarToolbar({ title, activeView, calendarNavigationOpen, showLunar, showHolidays, calendarColorMode = 'theme', calendarContentStyle = 'modern', calendarHabitColorMode = 'theme', calendarHabitFixedColor = '#E58910', showWeekends = true, showCompleted = true, showRepeating = true, showHabits = true, showFocusRecords = true, showHeatmap = true, showTypeIcons = true, lists, hiddenListIds, arranging, entryVisibility = { tasks: true, habits: true, focus: true }, onAdd, onChangeView, onPrevious, onToday, onNext, onToggleLunar, onToggleHolidays, onCalendarColorModeChange = () => undefined, onCalendarContentStyleChange = () => undefined, onCalendarHabitColorModeChange = () => undefined, onCalendarHabitFixedColorChange = () => undefined, onListColorChange = () => undefined, onToggleWeekends = () => undefined, onToggleCompleted = () => undefined, onToggleRepeating = () => undefined, onToggleHabits = () => undefined, onToggleFocusRecords = () => undefined, onToggleHeatmap = () => undefined, onToggleTypeIcons = () => undefined, onToggleList, onShowAllLists, onToggleEntry = () => undefined, onToggleArrange, onOpenCalendarSubscriptions = () => undefined, onToggleCalendarNavigation }: CalendarToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [printMenuOpen, setPrintMenuOpen] = useState(false)
  const [displaySettingsPage, setDisplaySettingsPage] = useState<'main' | 'color' | 'style' | 'types' | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [viewPickerOpen, setViewPickerOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const filterTriggerRef = useRef<HTMLButtonElement>(null)
  const viewPickerTriggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen && !filterOpen && !displaySettingsPage && !viewPickerOpen) return
    const close = (event: PointerEvent) => {
      const target = event.target as Node
      if (!filterRef.current?.contains(target)) setFilterOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (displaySettingsPage === 'types') setDisplaySettingsPage('style')
        else if (displaySettingsPage === 'color' || displaySettingsPage === 'style') setDisplaySettingsPage('main')
        else if (displaySettingsPage) { setDisplaySettingsPage(null); triggerRef.current?.focus() }
        else if (filterOpen) { setFilterOpen(false); filterTriggerRef.current?.focus() }
        else if (viewPickerOpen) { setViewPickerOpen(false); viewPickerTriggerRef.current?.focus() }
        else if (printMenuOpen) setPrintMenuOpen(false)
        else { setMenuOpen(false); triggerRef.current?.focus() }
      }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, printMenuOpen, filterOpen, displaySettingsPage, viewPickerOpen])

  const runMenuAction = (action: () => void) => {
    action()
    setMenuOpen(false)
    setPrintMenuOpen(false)
    triggerRef.current?.focus()
  }
  const printCalendar = (mode: 'thumbnail' | 'detail') => {
    document.documentElement.dataset.calendarPrintMode = mode
    window.addEventListener('afterprint', () => { delete document.documentElement.dataset.calendarPrintMode }, { once: true })
    setMenuOpen(false)
    setPrintMenuOpen(false)
    window.print()
  }
  const selectView = (view: CalendarViewId) => {
    setViewPickerOpen(false)
    onChangeView(view)
    requestAnimationFrame(() => viewPickerTriggerRef.current?.focus())
  }
  useEffect(() => {
    const selectShortcutView = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      const key = event.key.toLowerCase()
      const view = CALENDAR_MENU_VIEWS.find((candidate) => candidate.shortcut.split('/').some((shortcut) => shortcut.toLowerCase() === key))
      if (!view) return
      event.preventDefault()
      selectView(view.id)
    }
    window.addEventListener('keydown', selectShortcutView)
    return () => window.removeEventListener('keydown', selectShortcutView)
  }, [onChangeView])
  const taskLists = lists.filter((list) => list.contentType !== 'note')

  return (
    <header className="calendar-toolbar">
      <div className="calendar-heading" ref={filterRef}>
        <button className="calendar-sidebar-toggle" type="button" aria-label={calendarNavigationOpen ? '收起日历导航' : '展开日历导航'} aria-expanded={calendarNavigationOpen} onClick={onToggleCalendarNavigation}>
          <NotebookTabs size={19} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <h1 id="calendar-title" data-detail-focus-fallback tabIndex={-1}>{title}</h1>
        <button ref={filterTriggerRef} className={`calendar-filter-button${hiddenListIds.size ? ' filtered' : ''}`} type="button" aria-label="筛选日历清单" aria-haspopup="menu" aria-expanded={filterOpen} onClick={() => setFilterOpen((open) => !open)}>
          <ChevronDown size={13} />{hiddenListIds.size > 0 && <span>{taskLists.length - hiddenListIds.size}/{taskLists.length}</span>}
        </button>
        {filterOpen && (
          <div className="calendar-filter-menu" role="menu" aria-label="日历清单筛选">
            <header><strong>显示清单</strong><button type="button" onClick={onShowAllLists}>全部显示</button></header>
            <div>
              {([['tasks', '任务'], ['habits', '习惯'], ['focus', '专注']] as const).map(([kind, label]) => <button key={kind} type="button" role="menuitemcheckbox" aria-checked={entryVisibility[kind]} onClick={() => onToggleEntry(kind)}><i className={`calendar-kind-dot ${kind}`} /><span>{label}</span>{entryVisibility[kind] && <Check size={13} />}</button>)}
              <hr />
              {taskLists.map((list) => {
                const visible = !hiddenListIds.has(list.id)
                return <button key={list.id} type="button" role="menuitemcheckbox" aria-checked={visible} onClick={() => onToggleList(list.id)}><i style={{ background: list.color }} /><span>{list.name}</span>{visible && <Check size={13} />}</button>
              })}
              {taskLists.length === 0 && <p>暂无任务清单</p>}
            </div>
          </div>
        )}
      </div>
      <div className="calendar-toolbar-actions">
        <button className="calendar-icon-button" type="button" aria-label="新建日历任务" onClick={(event) => onAdd(event.currentTarget)}><Plus size={17} /></button>
        <button ref={viewPickerTriggerRef} className="calendar-view-select" type="button" aria-label="选择日历视图" aria-haspopup="listbox" aria-expanded={viewPickerOpen} onClick={() => { setMenuOpen(false); setFilterOpen(false); setViewPickerOpen((open) => !open) }}><span>{CALENDAR_VIEWS.find((view) => view.id === activeView)?.shortLabel}</span><ChevronDown size={13} aria-hidden="true" /></button>
        <div className="calendar-date-navigation" aria-label="日期导航">
          <button type="button" aria-label="上一个周期" onClick={onPrevious}><ChevronLeft size={16} /></button>
          <button type="button" aria-label="回到今天" onClick={onToday}>今天</button>
          <button type="button" aria-label="下一个周期" onClick={onNext}><ChevronRight size={16} /></button>
        </div>
        <div className="calendar-more">
          <button ref={triggerRef} className="calendar-icon-button" type="button" aria-label="更多日历操作" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => { setViewPickerOpen(false); setMenuOpen((open) => !open); setPrintMenuOpen(false) }}><MoreHorizontal size={18} /></button>
          {menuOpen && (
            <FloatingMenu anchor={triggerRef.current} treeId="calendar-more-actions" className="calendar-more-menu" label="更多日历操作" onClose={() => { setMenuOpen(false); setPrintMenuOpen(false) }}>
              <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setPrintMenuOpen(false); setDisplaySettingsPage('main') }}><Settings2 size={14} />显示设置</button>
              <button type="button" role="menuitem" onClick={() => runMenuAction(onToggleArrange)}><PanelRightOpen size={14} />{arranging ? '关闭安排任务' : '安排任务'}</button>
              <button type="button" role="menuitem" onClick={() => runMenuAction(onOpenCalendarSubscriptions)}><CalendarDays size={14} />日历订阅</button>
              <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={printMenuOpen} onClick={() => setPrintMenuOpen((open) => !open)}><Printer size={14} />打印<ChevronRight className="calendar-menu-chevron" size={14} /></button>
              {printMenuOpen && <div className="calendar-print-menu" role="menu" aria-label="日历打印模式"><button type="button" role="menuitem" onClick={() => printCalendar('thumbnail')}>缩略打印</button><button type="button" role="menuitem" onClick={() => printCalendar('detail')}>打印详细</button></div>}
            </FloatingMenu>
          )}
        </div>
      </div>
      {viewPickerOpen && <FloatingMenu anchor={viewPickerTriggerRef.current} treeId="calendar-view-picker" className="calendar-view-picker" label="选择日历视图" role="listbox" onClose={() => setViewPickerOpen(false)}>{CALENDAR_MENU_VIEWS.map((view) => <Fragment key={view.id}>{view.menuDividerBefore && <div role="separator" aria-orientation="horizontal" style={{ height: 1, margin: '4px 6px', background: 'var(--border)' }} />}{<button type="button" role="option" aria-selected={activeView === view.id} aria-keyshortcuts={view.shortcut.includes('/') ? view.shortcut.replace('/', ' ') : undefined} onClick={() => selectView(view.id)}><span aria-label={view.label}>{view.menuLabel}</span><span aria-hidden="true" style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 12 }}>{view.shortcut}</span>{activeView === view.id && <Check size={15} aria-hidden="true" />}</button>}</Fragment>)}</FloatingMenu>}
      {displaySettingsPage && <DisplaySettingsDialog
        page={displaySettingsPage} colorMode={calendarColorMode} contentStyle={calendarContentStyle}
        habitColorMode={calendarHabitColorMode} habitFixedColor={calendarHabitFixedColor} lists={taskLists}
        showLunar={showLunar} showHolidays={showHolidays} showWeekends={showWeekends} showCompleted={showCompleted} showRepeating={showRepeating} showHabits={showHabits} showFocusRecords={showFocusRecords} showHeatmap={showHeatmap} showTypeIcons={showTypeIcons}
        onClose={() => { setDisplaySettingsPage(null); triggerRef.current?.focus() }} onBack={() => setDisplaySettingsPage((page) => page === 'types' ? 'style' : 'main')}
        onOpenColor={() => setDisplaySettingsPage('color')} onOpenStyle={() => setDisplaySettingsPage('style')} onOpenTypeIcons={() => setDisplaySettingsPage('types')}
        onCalendarColorModeChange={onCalendarColorModeChange} onCalendarContentStyleChange={onCalendarContentStyleChange}
        onCalendarHabitColorModeChange={onCalendarHabitColorModeChange} onCalendarHabitFixedColorChange={onCalendarHabitFixedColorChange} onListColorChange={onListColorChange}
        onToggleLunar={onToggleLunar} onToggleHolidays={onToggleHolidays} onToggleWeekends={onToggleWeekends} onToggleCompleted={onToggleCompleted} onToggleRepeating={onToggleRepeating} onToggleHabits={onToggleHabits} onToggleFocusRecords={onToggleFocusRecords} onToggleHeatmap={onToggleHeatmap} onToggleTypeIcons={onToggleTypeIcons}
      />}
    </header>
  )
}

function DisplaySettingsDialog({ page, colorMode, contentStyle, habitColorMode, habitFixedColor, lists, showLunar, showHolidays, showWeekends, showCompleted, showRepeating, showHabits, showFocusRecords, showHeatmap, showTypeIcons, onClose, onBack, onOpenColor, onOpenStyle, onOpenTypeIcons, onCalendarColorModeChange, onCalendarContentStyleChange, onCalendarHabitColorModeChange, onCalendarHabitFixedColorChange, onListColorChange, onToggleLunar, onToggleHolidays, onToggleWeekends, onToggleCompleted, onToggleRepeating, onToggleHabits, onToggleFocusRecords, onToggleHeatmap, onToggleTypeIcons }: {
  page: 'main' | 'color' | 'style' | 'types'; colorMode: CalendarColorMode; contentStyle: CalendarContentStyle; habitColorMode: CalendarHabitColorMode; habitFixedColor: string; lists: ListDTO[]; showLunar: boolean; showHolidays: boolean; showWeekends: boolean; showCompleted: boolean; showRepeating: boolean; showHabits: boolean; showFocusRecords: boolean; showHeatmap: boolean; showTypeIcons: boolean
  onClose: () => void; onBack: () => void; onOpenColor: () => void; onOpenStyle: () => void; onOpenTypeIcons: () => void; onCalendarColorModeChange: (mode: CalendarColorMode) => void; onCalendarContentStyleChange: (style: CalendarContentStyle) => void; onCalendarHabitColorModeChange: (mode: CalendarHabitColorMode) => void; onCalendarHabitFixedColorChange: (color: string) => void; onListColorChange: (listId: string, color: string) => void
  onToggleLunar: () => void; onToggleHolidays: () => void; onToggleWeekends: () => void; onToggleCompleted: () => void; onToggleRepeating: () => void; onToggleHabits: () => void; onToggleFocusRecords: () => void; onToggleHeatmap: () => void; onToggleTypeIcons: () => void
}) {
  const [colorTab, setColorTab] = useState<'task' | 'habit'>('task')
  const labels = { main: '日历显示设置', color: '日历颜色设置', style: '日历样式设置', types: '日历类型图标设置' } as const
  const title = { main: '显示设置', color: '颜色', style: '样式', types: '类型图标' } as const
  const taskColorLabel = colorMode === 'theme' ? '跟随主题色' : colorMode === 'list' ? '按清单颜色' : colorMode === 'tag' ? '按标签颜色' : '按优先级颜色'
  const habitColorLabel = habitColorMode === 'theme' ? '跟随主题色' : habitColorMode === 'fixed' ? '按固定颜色' : '按习惯颜色'
  return createPortal(<div className="calendar-display-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className={`calendar-display-settings calendar-display-${page}`} role="dialog" aria-modal="true" aria-label={labels[page]}>
    <header>{page === 'main' ? <h2>{title[page]}</h2> : <><button className="calendar-display-back" type="button" aria-label="返回显示设置" onClick={onBack}><ArrowLeft size={19} /></button><h2>{title[page]}</h2></>}<button type="button" aria-label={`关闭${labels[page]}`} onClick={onClose}><X size={20} /></button></header>
    {page === 'main' ? <>
      <div className="calendar-display-settings-group calendar-display-navigation">
        <button className="calendar-display-setting-link" type="button" aria-label="颜色" onClick={onOpenColor}><span>颜色</span><small>{taskColorLabel}</small><ChevronRight size={16} /></button>
        <button className="calendar-display-setting-link" type="button" aria-label="样式" onClick={onOpenStyle}><span>样式</span><small>{contentStyle === 'modern' ? '现代' : '经典'}</small><ChevronRight size={16} /></button>
      </div>
      <div className="calendar-display-settings-group">
        <Toggle checked={showWeekends} label="显示周末" onClick={onToggleWeekends} />
        <Toggle checked={showLunar} label="显示农历" onClick={onToggleLunar} />
        <Toggle checked={showHolidays} label="显示节假日调休" onClick={onToggleHolidays} />
      </div>
      <div className="calendar-display-settings-group">
        <Toggle checked={showCompleted} label="显示已完成" onClick={onToggleCompleted} />
        <Toggle checked={showRepeating} label="显示所有重复周期" onClick={onToggleRepeating} />
        <Toggle checked={showHabits} label="显示习惯" onClick={onToggleHabits} />
        <Toggle checked={showFocusRecords} label="显示专注记录" onClick={onToggleFocusRecords} />
      </div>
    </> : page === 'color' ? <section className="calendar-color-settings">
      <div className="calendar-color-tabs" role="tablist" aria-label="日历颜色类型"><button type="button" role="tab" aria-selected={colorTab === 'task'} onClick={() => setColorTab('task')}>任务</button><button type="button" role="tab" aria-selected={colorTab === 'habit'} onClick={() => setColorTab('habit')}>习惯</button></div>
      {colorTab === 'task' ? <>
        <div className="calendar-color-mode-row"><strong>显示方式</strong><SettingsSelect className="calendar-display-select" ariaLabel="选择任务显示方式" value={colorMode} options={[{ value: 'theme', label: '跟随主题色' }, { value: 'list', label: '按清单颜色' }, { value: 'tag', label: '按标签颜色' }, { value: 'priority', label: '按优先级颜色' }]} onChange={(value) => onCalendarColorModeChange(value as CalendarColorMode)} /></div>
        <p className="calendar-color-description">{colorMode === 'theme' ? '所有任务卡片跟随当前主题色显示。' : colorMode === 'list' ? '任务的颜色将按照清单的颜色显示。为确保文字清晰，颜色会适当做淡化处理。' : colorMode === 'tag' ? '优先使用任务的第一个标签颜色显示。' : '按任务优先级区分日程颜色。'}</p>
        {colorMode === 'list' && <div className="calendar-list-colors" aria-label="清单颜色">{lists.map((list) => <div key={list.id}><ListIcon icon={list.icon} color={list.color} decorative size={19} /><span>{list.name}</span><ColorPalettePicker color={list.color} ariaLabel={`设置${list.name}清单颜色`} onChange={(color) => onListColorChange(list.id, color)} /></div>)}</div>}
      </> : <>
        <div className="calendar-color-mode-row"><strong>显示方式</strong><SettingsSelect className="calendar-display-select" ariaLabel="选择习惯显示方式" value={habitColorMode} options={[{ value: 'theme', label: '跟随主题色' }, { value: 'fixed', label: '按固定颜色' }, { value: 'habit', label: '按习惯颜色' }]} onChange={(value) => onCalendarHabitColorModeChange(value as CalendarHabitColorMode)} /></div>
        <p className="calendar-color-description">{habitColorMode === 'theme' ? '习惯将使用当前主题的强调色显示。' : habitColorMode === 'fixed' ? '所有习惯在日历中使用同一种固定颜色。' : '习惯将按照各自设置的颜色显示。'}</p>
        {habitColorMode === 'fixed' && <div className="calendar-fixed-habit-color"><span>固定颜色</span><ColorPalettePicker color={habitFixedColor} ariaLabel="设置习惯固定颜色" onChange={onCalendarHabitFixedColorChange} /></div>}
      </>}
    </section> : page === 'style' ? <section className="calendar-style-settings">
      <div><h3>内容样式</h3><p>为任务及其他内容选择显示样式，并设置每种类型的图标显示。</p></div>
      <div className="calendar-style-options" role="radiogroup" aria-label="日历内容样式"><StyleOption checked={contentStyle === 'modern'} label="现代样式" style="modern" onClick={() => onCalendarContentStyleChange('modern')} /><StyleOption checked={contentStyle === 'classic'} label="经典样式" style="classic" onClick={() => onCalendarContentStyleChange('classic')} /></div>
      <button type="button" className="calendar-display-type-icons" onClick={onOpenTypeIcons}><span>显示类型图标</span><ChevronRight size={16} /></button>
      <div className="calendar-heatmap-section"><h3>热力图</h3><p>在年视图中显示所有内容数量情况热力图。</p><div className="calendar-heatmap-preview"><HeatmapPreview active={showHeatmap} /><div role="radiogroup" aria-label="热力图显示"><DisplayOption checked={!showHeatmap} label="隐藏热力图" description="年视图仅显示日期" onClick={onToggleHeatmap} /><DisplayOption checked={showHeatmap} label="显示热力图" description="显示日期内容数量深浅" onClick={onToggleHeatmap} /></div></div></div>
    </section> : <section className="calendar-type-icon-settings"><div><h3>显示类型图标</h3><p>在日历事件前标记任务、习惯和专注记录的类型。</p></div><div className="calendar-display-settings-group"><Toggle checked={showTypeIcons} label="显示类型图标" onClick={onToggleTypeIcons} /></div><div className="calendar-type-icon-preview" aria-hidden="true"><span className="task">☑ 任务</span><span className="habit">↻ 习惯</span><span className="focus">◷ 专注</span></div></section>}
  </section></div>, document.body)
}

function StyleOption({ checked, label, style, onClick }: { checked: boolean; label: string; style: 'modern' | 'classic'; onClick: () => void }) {
  return <button type="button" role="radio" aria-label={label} aria-checked={checked} onClick={onClick}><span className={`calendar-style-preview ${style}`} aria-hidden="true"><i /><b>任务</b><small>09:00-10:00</small><em>日历事件</em></span><span className="calendar-style-option-label"><i aria-hidden="true">{checked ? '✓' : ''}</i>{label.replace('样式', '')}</span></button>
}

function HeatmapPreview({ active }: { active: boolean }) {
  return <div className={`calendar-heatmap-preview-grid${active ? ' active' : ''}`} aria-hidden="true">{Array.from({ length: 35 }, (_, index) => <i key={index} className={active && [1, 2, 4, 8, 9, 12, 15, 16, 19, 21, 23, 25, 27, 28, 30, 33].includes(index) ? `level-${index % 4}` : ''}>{(index % 7) + 1}</i>)}</div>
}

function Toggle({ checked, label, onClick }: { checked: boolean; label: string; onClick: () => void }) {
  return <button type="button" role="menuitemcheckbox" aria-checked={checked} onClick={onClick}><span>{label}</span><i aria-hidden="true" /></button>
}

function DisplayOption({ checked, label, description, onClick }: { checked: boolean; label: string; description: string; onClick: () => void }) {
  return <button type="button" role="radio" aria-label={label} aria-checked={checked} onClick={onClick}><span><strong>{label}</strong><small>{description}</small></span>{checked && <Check size={18} aria-hidden="true" />}</button>
}
