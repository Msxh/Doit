import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlignJustify, ArrowDownUp, Check, ChevronDown, ChevronRight, Columns3, Eye, EyeOff, GanttChartSquare, MoreHorizontal, Printer, SlidersHorizontal } from 'lucide-react'
import type { ActivityRailItem, CreateListInput, CreateTaskInput, EntityKind, FilterCondition, FilterDTO, FilterExpression, GroupMode, HabitCheckInDTO, ListContentType, ListDTO, ListViewType, NotePatchInput, QuadrantId, QuadrantRulesDTO, RelocateTaskInput, SettingsDTO, SortDirection, SortMode, TaskDTO, TaskPatchInput, TaskScope, TaskSearchQuery, UpdateListInput, ViewId, ViewPreferenceDTO } from '../shared/types'
import { assignTaskToQuadrant, createDefaultQuadrantRules, quadrantPatch } from '../shared/quadrant'
import { unwrap } from './api'
import { taskListQueryKey } from './completedSection'
import { resolveEntityRoute } from './entityRouting'
import { useAppStore } from './store'
import TitleBar from './components/TitleBar'
import ActivityRail, { type ActivityModule } from './components/ActivityRail'
import Sidebar from './components/Sidebar'
import ListPane from './components/ListPane'
import DetailPanel from './components/DetailPanel'
import QuadrantView from './components/QuadrantView'
import QuadrantRulesDialog from './components/QuadrantRulesDialog'
import CalendarView from './components/CalendarView'
import SearchDialog, { type SearchCommand } from './components/SearchDialog'
import SearchResultsView from './components/SearchResultsView'
import { hasSearchCriteria } from './components/SearchControls'
import SettingsDialog, { type SettingsTab } from './components/SettingsDialog'
import Toast from './components/Toast'
import RecoveryScreen from './components/RecoveryScreen'
import ListSettingsDialog from './components/ListSettingsDialog'
import FilterCreateDialog from './components/FilterCreateDialog'
import BoardView from './components/BoardView'
import TimelineView from './components/TimelineView'
import FocusView from './components/FocusView'
import HabitsView from './components/HabitsView'
import { useConfirmDialog } from './components/ConfirmDialog'
import { runtimeTimeZone } from './taskDates'
import { playCompletionSound } from './feedbackSound'
import { addCalendarDays } from '../shared/zonedDate'
import { buildSmartHabitEntries, countSmartHabitEntries } from './smartHabits'
import { listAllTasks } from './taskPages'
import { useLocalDayKey } from './useLocalDay'
import { useWhiteNoise } from './focusAudio'
import { defaultTaskListIdForScope, resolveTaskCreationInput } from './taskCreationScope'
import { CUSTOM_IMAGE_THEME, resolveAppearanceImageTheme } from './appearanceThemeAssets'

const VIEW_TITLES: Record<ViewId, string> = {
  inbox: '收集箱', today: '今天', tomorrow: '明天', next7: '最近7天', all: '任务', completed: '已完成', abandoned: '不会做', trash: '回收站', quadrant: '四象限', calendar: '日历', focus: '专注', habits: '习惯', search: '搜索'
}

function taskScopeKey(scope: TaskScope) {
  switch (scope.kind) {
    case 'smart': return `smart:${scope.view}`
    case 'list': return `list:${scope.listId}`
    case 'folder': return `folder:${scope.folderId}`
    case 'tag': return `tag:${scope.tagId}`
    case 'filter': return `filter:${scope.filterId}`
  }
}

export default function App({ initialScope }: { initialScope?: TaskScope }) {
  const queryClient = useQueryClient()
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const { view, listId, scope, searchReturnView, selection, detailOpen, searchOpen, settingsOpen, searchQuery, setView, setScope, openTaskModule, closeSearchResults, select, openSearch, showSearchResults, setSearchQuery, openSettings, focusQuickAdd, showToast } = useAppStore()
  const initialScopeKey = initialScope ? taskScopeKey(initialScope) : null
  const appliedInitialScope = useRef<string | null>(null)
  const [narrowNavigation, setNarrowNavigation] = useState(() => window.matchMedia('(max-width: 959px)').matches)
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [detailIntent, setDetailIntent] = useState<'default' | 'subtask'>('default')
  const [quadrantRefreshing, setQuadrantRefreshing] = useState(false)
  const [activityOrderSaving, setActivityOrderSaving] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance')
  const [calendarModalOpen, setCalendarModalOpen] = useState(false)
  const [filterDialogTarget, setFilterDialogTarget] = useState<FilterDTO | 'create' | null>(null)
  const quadrantRefreshInFlight = useRef(false)
  const activityOrderSavingRef = useRef(false)
  const detailReturnFocus = useRef<HTMLElement | null>(null)
  const rulesReturnFocus = useRef<HTMLElement | null>(null)
  const navigationToggleRef = useRef<HTMLButtonElement>(null)
  const samplePromptHandled = useRef(false)

  useEffect(() => {
    if (!initialScope || appliedInitialScope.current === initialScopeKey) return
    appliedInitialScope.current = initialScopeKey
    setScope(initialScope)
  }, [initialScope, initialScopeKey, setScope])

  const healthQuery = useQuery({ queryKey: ['database-health'], queryFn: async () => unwrap(await window.doit.backup.health()), retry: false })
  const databaseHealthy = healthQuery.data === true
  const listsQuery = useQuery({ queryKey: ['lists'], queryFn: async () => unwrap(await window.doit.lists.all(true)), enabled: databaseHealthy })
  const tagsQuery = useQuery({ queryKey: ['tags'], queryFn: async () => unwrap(await window.doit.tags.all()), enabled: databaseHealthy })
  const filtersQuery = useQuery({ queryKey: ['filters'], queryFn: async () => unwrap(await window.doit.filters.list()), enabled: databaseHealthy })
  const samplesQuery = useQuery({ queryKey: ['samples'], queryFn: async () => unwrap(await window.doit.samples.status()), enabled: databaseHealthy })
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: async () => unwrap(await window.doit.settings.get()), enabled: databaseHealthy })
  const focusAudioSessionQuery = useQuery({ queryKey: ['focus', 'current'], queryFn: async () => unwrap(await window.doit.focus.current()), enabled: databaseHealthy })
  useWhiteNoise(
    focusAudioSessionQuery.data?.status === 'running' ? settingsQuery.data?.focus?.whiteNoise ?? 'none' : 'none',
    settingsQuery.data?.focus?.whiteNoiseVolume ?? 35
  )
  const moduleHabitsQuery = useQuery({ queryKey: ['habits', 'module-links'], queryFn: async () => unwrap(await window.doit.habits.list(false)), enabled: databaseHealthy && view === 'focus' })
  const localDay = useLocalDayKey()
  const previousLocalDay = useRef(localDay)
  const smartHabitsEnabled = settingsQuery.data?.features?.habits !== false
  const smartHabitScope = view === 'today' ? 'today' : view === 'next7' ? 'next7' : null
  const smartHabitStart = localDay
  const smartHabitEnd = addCalendarDays(smartHabitStart, 1)
  const smartHabitsQuery = useQuery({ queryKey: ['habits', 'smart-lists'], queryFn: async () => unwrap(await window.doit.habits.list(false)), enabled: databaseHealthy && smartHabitsEnabled })
  const smartHabits = smartHabitsEnabled ? smartHabitsQuery.data ?? [] : []
  const smartHabitIds = smartHabits.map((habit) => habit.id)
  const smartHabitCheckInsQuery = useQuery({
    queryKey: ['habit-checkins', 'smart-lists', smartHabitStart, smartHabitEnd, smartHabitIds],
    queryFn: async () => (await Promise.all(smartHabits.map(async (habit) => unwrap(await window.doit.habitCheckIns.list(habit.id, smartHabitStart, smartHabitEnd))))).flat(),
    enabled: databaseHealthy && Boolean(smartHabitScope) && smartHabitIds.length > 0
  })
  const smartHabitEntries = useMemo(() => smartHabitScope
    ? buildSmartHabitEntries(smartHabits, smartHabitCheckInsQuery.data ?? [], smartHabitScope, smartHabitStart)
    : [], [smartHabitCheckInsQuery.data, smartHabitScope, smartHabitStart, smartHabits])
  const smartHabitCounts = useMemo(() => countSmartHabitEntries(smartHabits, smartHabitStart), [smartHabitStart, smartHabits])
  const combinedSmartCounts = useMemo(() => {
    const counts = listsQuery.data?.smartCounts
    if (!counts) return undefined
    return { ...counts, today: counts.today + smartHabitCounts.today, next7: counts.next7 + smartHabitCounts.next7 }
  }, [listsQuery.data?.smartCounts, smartHabitCounts])
  useEffect(() => {
    if (previousLocalDay.current === localDay) return
    previousLocalDay.current = localDay
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['search'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar'] }),
      queryClient.invalidateQueries({ queryKey: ['focus'] }),
      queryClient.invalidateQueries({ queryKey: ['habits'] }),
      queryClient.invalidateQueries({ queryKey: ['habit-checkins'] }),
      queryClient.invalidateQueries({ queryKey: ['habit-stats'] })
    ])
  }, [localDay, queryClient])
  const [listDialog, setListDialog] = useState<{ mode: 'create' | 'edit'; list: ListDTO | null; defaultFolderId: string | null } | null>(null)
  const [listSaving, setListSaving] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [completedCollapsedByScope, setCompletedCollapsedByScope] = useState<Record<string, boolean>>({})
  const allLists = listsQuery.data?.lists ?? []
  const lists = allLists.filter((list) => !list.archivedAt)
  const archivedLists = allLists.filter((list) => Boolean(list.archivedAt))
  const quadrantRules = useMemo(() => settingsQuery.data?.quadrantRules ?? createDefaultQuadrantRules(), [settingsQuery.data?.quadrantRules])
  const activeList = listId ? lists.find((list) => list.id === listId) ?? null : null
  const activeContentType: ListContentType = activeList?.contentType ?? (view === 'inbox' || view === 'trash' ? 'mixed' : 'task')
  const preferenceQuery = useQuery({ queryKey: ['view-preference', scope], queryFn: async () => unwrap(await window.doit.viewPreferences.get(scope)), enabled: databaseHealthy && view !== 'search' })
  const sectionsQuery = useQuery({ queryKey: ['sections', listId], queryFn: async () => unwrap(await window.doit.sections.list(listId!)), enabled: databaseHealthy && Boolean(listId) })
  const timelineLayoutAvailable = !(scope.kind === 'smart' && scope.view === 'next7')
  const preferredListView = preferenceQuery.data?.layout ?? resolveListView(activeList)
  const activeListView = !timelineLayoutAvailable && preferredListView === 'timeline' ? 'list' : preferredListView
  const moduleView = view === 'search' ? searchReturnView : view
  const activeModule: ActivityModule = moduleView === 'quadrant' ? 'quadrant' : moduleView === 'calendar' ? 'calendar' : moduleView === 'focus' ? 'focus' : moduleView === 'habits' ? 'habits' : 'tasks'
  const showTaskNavigation = activeModule === 'tasks' && view !== 'search'
  const showWorkspaceNavigation = showTaskNavigation
  const showCompletedSection = view === 'quadrant' || view === 'completed' || Boolean(preferenceQuery.data?.showCompleted)
  const completedScopeKey = listId ?? view
  const currentTaskQueryKey = scope.kind === 'smart' || scope.kind === 'list'
    ? taskListQueryKey(view, listId, showCompletedSection)
    : ['tasks', 'scope', scope, showCompletedSection, preferenceQuery.data?.sortMode, preferenceQuery.data?.sortDirection]
  const tasksQuery = useQuery({
    queryKey: currentTaskQueryKey,
    queryFn: async () => listAllTasks({ scope, includeCompleted: showCompletedSection, sort: preferenceQuery.data?.sortMode ?? 'manual', direction: preferenceQuery.data?.sortDirection ?? 'asc' }),
    enabled: databaseHealthy && activeModule === 'tasks' && view !== 'search' && activeContentType !== 'note' && (!listId || Boolean(activeList))
  })
  const quadrantTasksQuery = useQuery({
    queryKey: ['tasks', 'quadrant-module'],
    queryFn: async () => listAllTasks({ scope: { kind: 'smart', view: 'all' }, includeCompleted: true, sort: 'manual' }),
    enabled: databaseHealthy && view === 'quadrant'
  })
  const focusTasksQuery = useQuery({
    queryKey: ['tasks', 'focus-links'],
    queryFn: async () => listAllTasks({ scope: { kind: 'smart', view: 'all' }, includeCompleted: false, sort: 'manual' }),
    enabled: databaseHealthy && view === 'focus'
  })
  const notesQuery = useQuery({
    queryKey: ['notes', view, listId],
    queryFn: async () => unwrap(await window.doit.notes.list(view === 'inbox' ? 'inbox' : view === 'trash' ? undefined : listId ?? undefined, view === 'trash' ? 'deleted' : 'active')),
    enabled: databaseHealthy && (view === 'inbox' || view === 'trash' || Boolean(listId && activeContentType !== 'task'))
  })
  const groupingLists = scope.kind === 'folder'
    ? lists.filter((list) => list.folderId === scope.folderId)
    : scope.kind === 'list'
      ? lists.filter((list) => list.id === scope.listId)
      : lists.filter((list) => (tasksQuery.data ?? []).some((task) => task.listId === list.id))
  const searchResultsQuery = useQuery({
    queryKey: ['search', 'view', searchQuery],
    queryFn: async () => unwrap(await window.doit.search.query(searchQuery)),
    enabled: databaseHealthy && view === 'search' && hasSearchCriteria(searchQuery),
    staleTime: 10_000
  })
  const selectedCalendarTaskQuery = useQuery({
    queryKey: ['task-detail', selection?.kind === 'task' ? selection.id : null],
    queryFn: async () => {
      if (selection?.kind !== 'task') throw new Error('未选择任务')
      return unwrap(await window.doit.tasks.get(selection.id))
    },
    enabled: databaseHealthy && view === 'calendar' && selection?.kind === 'task'
  })

  const activeTitle = scope.kind === 'list' ? lists.find((list) => list.id === scope.listId)?.name ?? '清单'
    : scope.kind === 'folder' ? listsQuery.data?.folders.find((folder) => folder.id === scope.folderId)?.name ?? '文件夹'
      : scope.kind === 'tag' ? tagsQuery.data?.find((tag) => tag.id === scope.tagId)?.name ?? '标签'
        : scope.kind === 'filter' ? filtersQuery.data?.find((filter) => filter.id === scope.filterId)?.name ?? '过滤器'
          : VIEW_TITLES[view]

  const selectedTask = useMemo(() => {
    if (selection?.kind !== 'task') return null
    if (view === 'calendar') return selectedCalendarTaskQuery.data ?? null
    const tasks = view === 'search' ? searchResultsQuery.data?.tasks : view === 'quadrant' ? quadrantTasksQuery.data : tasksQuery.data
    return tasks?.find((task) => task.id === selection.id) ?? null
  }, [selection, tasksQuery.data, quadrantTasksQuery.data, searchResultsQuery.data, selectedCalendarTaskQuery.data, view])
  const selectedNote = useMemo(() => selection?.kind === 'note' ? notesQuery.data?.find((note) => note.id === selection.id) ?? null : null, [selection, notesQuery.data])
  const detailListId = selectedTask?.listId ?? selectedNote?.listId ?? null
  const detailSectionsQuery = useQuery({
    queryKey: ['sections', 'detail', detailListId],
    queryFn: async () => unwrap(await window.doit.sections.list(detailListId!)),
    enabled: databaseHealthy && detailOpen && Boolean(detailListId) && detailListId !== listId
  })
  const detailSections = detailListId === listId ? sectionsQuery.data ?? [] : detailSectionsQuery.data ?? []
  const selectedTaskChildrenQuery = useQuery({
    queryKey: ['tasks', 'children', selectedTask?.listId, selectedTask?.id],
    queryFn: async () => {
      if (!selectedTask) return []
      const listTasks = await listAllTasks({ scope: { kind: 'list', listId: selectedTask.listId }, includeCompleted: true, sort: 'manual' })
      return listTasks.filter((task) => task.parentTaskId === selectedTask.id)
    },
    enabled: databaseHealthy && detailOpen && Boolean(selectedTask)
  })
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['tags'] }),
      queryClient.invalidateQueries({ queryKey: ['filters'] }),
      queryClient.invalidateQueries({ queryKey: ['sections'] }),
      queryClient.invalidateQueries({ queryKey: ['view-preference'] }),
      queryClient.invalidateQueries({ queryKey: ['samples'] }),
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['focus'] }),
      queryClient.invalidateQueries({ queryKey: ['habits'] }),
      queryClient.invalidateQueries({ queryKey: ['habit-checkins'] }),
      queryClient.invalidateQueries({ queryKey: ['assets'] }),
      queryClient.invalidateQueries({ queryKey: ['fonts'] }),
      queryClient.invalidateQueries({ queryKey: ['backups'] }),
      queryClient.invalidateQueries({ queryKey: ['task-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['search'] })
    ])
  }

  const openDetail = (target: { kind: EntityKind; id: string }, intent: 'default' | 'subtask' = 'default') => {
    setListDialog(null)
    openSearch(false)
    openSettings(false)
    setRulesOpen(false)
    detailReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDetailIntent(intent)
    select(target)
  }

  const closeDetail = () => {
    select(null)
    const source = detailReturnFocus.current
    requestAnimationFrame(() => {
      if (source?.isConnected) source.focus()
      else (document.querySelector<HTMLElement>('[data-detail-focus-fallback]') ?? document.querySelector<HTMLElement>('#main-content'))?.focus()
    })
  }

  const closeNavigation = (restoreFocus = false) => {
    setNavigationOpen(false)
    if (restoreFocus) requestAnimationFrame(() => navigationToggleRef.current?.focus())
  }

  const refreshQuadrant = async () => {
    if (quadrantRefreshInFlight.current) return
    quadrantRefreshInFlight.current = true
    setQuadrantRefreshing(true)
    try {
      const [tasksResult, listsResult] = await Promise.all([quadrantTasksQuery.refetch(), listsQuery.refetch()])
      if (tasksResult.isError || listsResult.isError) throw tasksResult.error ?? listsResult.error ?? new Error('刷新失败')
    } catch (error) {
      showToast({ message: `四象限刷新失败：${error instanceof Error ? error.message : '请重试'}` })
    } finally {
      quadrantRefreshInFlight.current = false
      setQuadrantRefreshing(false)
    }
  }

  const openRules = (trigger: HTMLElement) => {
    if (calendarModalOpen) return
    rulesReturnFocus.current = trigger
    setListDialog(null)
    setFilterDialogTarget(null)
    openSearch(false)
    openSettings(false)
    setRulesOpen(true)
  }

  const closeRules = () => {
    setRulesOpen(false)
    const source = rulesReturnFocus.current
    requestAnimationFrame(() => {
      if (source?.isConnected) source.focus()
      else document.querySelector<HTMLElement>('#quadrant-title')?.focus()
    })
  }
  const openSearchModal = () => { if (calendarModalOpen) return; setListDialog(null); setFilterDialogTarget(null); if (rulesOpen) setRulesOpen(false); if (detailOpen) closeDetail(); openSettings(false); openSearch(true) }
  const openSettingsModal = (tab: SettingsTab = 'appearance') => { if (calendarModalOpen) return; setListDialog(null); setFilterDialogTarget(null); if (rulesOpen) setRulesOpen(false); if (detailOpen) closeDetail(); setSettingsTab(tab); openSearch(false); openSettings(true) }

  const defaultTaskListId = defaultTaskListIdForScope(scope, lists)
  const folderNeedsTaskList = scope.kind === 'folder' && !listsQuery.isLoading && !defaultTaskListId
  const quickAddDefaultDate = scope.kind === 'smart' && scope.view === 'today'
    ? localDay
    : scope.kind === 'smart' && scope.view === 'tomorrow'
      ? addCalendarDays(localDay, 1)
      : null
  const createTask = async (input: CreateTaskInput) => {
    try {
      const task = unwrap(await window.doit.tasks.create({ ...input, ...resolveTaskCreationInput(scope, lists, input) }))
      await invalidate()
      openDetail({ kind: 'task', id: task.id })
      return task
    } catch (error) {
      const message = error instanceof Error ? error.message : '请重试'
      showToast({ message: `任务创建失败：${message}` })
      throw error
    }
  }
  const createTaskFromTemplate = async (templateId: string, overrides: Partial<CreateTaskInput>) => {
    const task = unwrap(await window.doit.templates.createTask(templateId, { ...overrides, ...resolveTaskCreationInput(scope, lists, overrides) }))
    await invalidate(); openDetail({ kind: 'task', id: task.id }); return task
  }
  const createNote = useMutation({ mutationFn: async (title: string) => unwrap(await window.doit.notes.create({ title, listId: listId ?? undefined })), onSuccess: async (note) => { await invalidate(); openDetail({ kind: 'note', id: note.id }) }, onError: (error) => showToast({ message: `笔记创建失败：${error.message}` }) })
  const createCalendarTask = async (input: CreateTaskInput) => {
    const task = unwrap(await window.doit.tasks.create(input))
    await invalidate()
    openDetail({ kind: 'task', id: task.id })
  }

  const saveQuadrantRules = async (rules: QuadrantRulesDTO) => {
    const settings = unwrap(await window.doit.settings.update({ quadrantRules: rules }))
    queryClient.setQueryData(['settings'], settings)
  }

  const saveActivityRailOrder = async (order: ActivityRailItem[]) => {
    if (activityOrderSavingRef.current) return
    const previous = queryClient.getQueryData<SettingsDTO>(['settings'])
    if (!previous?.features) return
    activityOrderSavingRef.current = true
    setActivityOrderSaving(true)
    queryClient.setQueryData<SettingsDTO>(['settings'], { ...previous, features: { ...previous.features, order } })
    try {
      const settings = unwrap(await window.doit.settings.update({ features: { order } }))
      queryClient.setQueryData(['settings'], settings)
    } catch (error) {
      queryClient.setQueryData(['settings'], previous)
      showToast({ message: `功能排序保存失败：${error instanceof Error ? error.message : '请重试'}` })
    } finally {
      activityOrderSavingRef.current = false
      setActivityOrderSaving(false)
    }
  }

  const assignQuadrantTask = async (taskId: string, target: QuadrantId) => {
    try {
      await saveQuadrantRules(assignTaskToQuadrant(quadrantRules, taskId, target))
    } catch (error) {
      showToast({ message: `四象限调整失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }

  const createQuadrantTask = async (target: QuadrantId, title: string, targetListId?: string) => {
    try {
      const task = unwrap(await window.doit.tasks.create({ title, listId: targetListId, ...quadrantPatch(target) }))
      if (quadrantRules.enabled) {
        try { await saveQuadrantRules(assignTaskToQuadrant(quadrantRules, task.id, target)) }
        catch (error) { showToast({ message: `任务已创建，但象限指定未保存：${error instanceof Error ? error.message : '请重试'}` }) }
      }
      await invalidate()
      openDetail({ kind: 'task', id: task.id })
      return task
    } catch (error) {
      showToast({ message: `任务创建失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }

  const updateTask = async (id: string, patch: TaskPatchInput, revision: number) => {
    try {
      const task = unwrap(await window.doit.tasks.update(id, patch, revision))
      await invalidate()
      return task
    } catch (error) {
      showToast({ message: `保存失败：${error instanceof Error ? error.message : '请重试'}` })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['task-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar'] })
      ])
      throw error
    }
  }
  const relocateTask = async (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => {
    try {
      unwrap(await window.doit.tasks.relocate({ taskId: task.id, expectedRevision: task.revision, ...patch }))
      await invalidate()
    } catch (error) {
      showToast({ message: `移动任务失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const createChildTask = async (parent: TaskDTO, title: string) => {
    const task = unwrap(await window.doit.tasks.create({ title, parentTaskId: parent.id, listId: parent.listId, sectionId: parent.sectionId }))
    await invalidate()
    openDetail({ kind: 'task', id: task.id })
    return task
  }
  const startTaskFocus = async (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => {
    try {
      unwrap(await window.doit.focus.start({ mode, phase: 'focus', linkKind: 'task', linkId: task.id, note: task.title }))
      setView('focus')
    } catch (error) {
      showToast({ message: `开始专注失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const duplicateTask = async (task: TaskDTO) => {
    try {
      unwrap(await window.doit.tasks.duplicate(task.id))
      await invalidate()
      showToast({ message: `已创建“${task.title}”的副本` })
    } catch (error) {
      showToast({ message: `创建副本失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const createTaskTag = async (name: string) => {
    try {
      const tag = unwrap(await window.doit.tags.create(name, '#3974F6'))
      await invalidate()
      return tag
    } catch (error) {
      showToast({ message: `新建标签失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const copyTaskLink = async (task: TaskDTO) => {
    try {
      await navigator.clipboard.writeText(`doit://task/${encodeURIComponent(task.id)}`)
      showToast({ message: '任务链接已复制' })
    } catch (error) {
      showToast({ message: '复制链接失败，请检查剪贴板权限' })
      throw error
    }
  }
  const openTaskStickyNote = async (task: TaskDTO) => {
    try { unwrap(await window.doit.window.openStickyTask(task.id)) }
    catch (error) {
      showToast({ message: `打开便签失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const convertTaskToNote = async (task: TaskDTO) => {
    try {
      const note = unwrap(await window.doit.tasks.convertToNote(task.id, task.revision))
      await invalidate()
      openDetail({ kind: 'note', id: note.id })
      showToast({ message: '已转换为笔记，原任务保留在回收站' })
    } catch (error) {
      showToast({ message: `转换为笔记失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const updateNote = async (id: string, patch: NotePatchInput, revision: number) => {
    try {
      const note = unwrap(await window.doit.notes.update(id, patch, revision))
      await invalidate()
      return note
    } catch (error) {
      showToast({ message: `保存失败：${error instanceof Error ? error.message : '请重试'}` })
      await queryClient.invalidateQueries({ queryKey: ['notes'] })
      throw error
    }
  }

  const openListDialog = (mode: 'create' | 'edit', list: ListDTO | null = null, defaultFolderId: string | null = null) => {
    if (calendarModalOpen) return
    openSearch(false)
    openSettings(false)
    setRulesOpen(false)
    setFilterDialogTarget(null)
    if (detailOpen) closeDetail()
    setListError(null)
    setListDialog({ mode, list, defaultFolderId })
  }

  const saveList = async (input: CreateListInput | UpdateListInput) => {
    if (!listDialog) return
    setListSaving(true)
    setListError(null)
    try {
      if (listDialog.mode === 'create') {
        const source = input as CreateListInput
        const payload: CreateListInput = {
          name: String(source.name),
          folderId: source.folderId ?? null,
          color: String(source.color),
          icon: source.icon,
          viewType: source.viewType,
          contentType: source.contentType,
          smartVisibility: source.smartVisibility
        }
        const created = unwrap(await window.doit.lists.create(payload))
        await queryClient.invalidateQueries({ queryKey: ['lists'] })
        setView('all', created.id)
      } else if (listDialog.list) {
        unwrap(await window.doit.lists.update(listDialog.list.id, input as UpdateListInput))
        await queryClient.invalidateQueries({ queryKey: ['lists'] })
      }
      setListDialog(null)
    } catch (error) {
      setListError(error instanceof Error ? error.message : '清单保存失败，请重试')
    } finally { setListSaving(false) }
  }

  const removeList = async (list: ListDTO) => {
    if (!await confirmAction({ title: '删除清单', message: `删除“${list.name}”后，其中内容会移至回收站。`, confirmLabel: '删除', tone: 'danger' })) return
    try {
      unwrap(await window.doit.lists.remove(list.id))
      if (listId === list.id) setView('all')
      await invalidate()
    } catch (error) {
      showToast({ message: `删除清单失败：${error instanceof Error ? error.message : '请重试'}` })
    }
  }

  const updatePreference = async (patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>) => {
    const preferenceKey = ['view-preference', scope] as const
    const previous = queryClient.getQueryData<ViewPreferenceDTO>(preferenceKey)
    if (previous) queryClient.setQueryData(preferenceKey, { ...previous, ...patch })
    try {
      const updated = unwrap(await window.doit.viewPreferences.update(scope, patch))
      queryClient.setQueryData(preferenceKey, updated)
      await queryClient.invalidateQueries({ queryKey: ['tasks'] })
    } catch (error) {
      if (previous) queryClient.setQueryData(preferenceKey, previous)
      showToast({ message: `视图设置失败：${error instanceof Error ? error.message : '请重试'}` })
    }
  }
  const createSection = async (name: string) => {
    if (!listId) return
    unwrap(await window.doit.sections.create(listId, name))
    await invalidate()
  }
  const updateSection = async (section: { id: string }, name: string) => {
    unwrap(await window.doit.sections.update(section.id, { name }))
    await invalidate()
  }
  const removeSection = async (section: { id: string }) => {
    unwrap(await window.doit.sections.remove(section.id))
    await invalidate()
  }
  const reorderSections = async (ids: string[]) => {
    if (!listId) return
    unwrap(await window.doit.sections.reorder(listId, ids))
    await invalidate()
  }

  const openEntity = async (target: { kind: EntityKind; id: string }) => {
    try {
      if (target.kind === 'task') {
        const task = unwrap(await window.doit.tasks.get(target.id))
        const { view: targetView, listId: targetListId } = resolveEntityRoute('task', task)
        if (targetListId && !await listStillExists(targetListId)) return
        const targetScope: TaskScope = targetListId ? { kind: 'list', listId: targetListId } : { kind: 'smart', view: targetView }
        const targetPreference = await queryClient.fetchQuery({
          queryKey: ['view-preference', targetScope],
          queryFn: async () => unwrap(await window.doit.viewPreferences.get(targetScope))
        })
        const targetShowCompleted = targetView === 'completed' || Boolean(targetPreference.showCompleted)
        setView(targetView, targetListId)
        await queryClient.fetchQuery({
          queryKey: taskListQueryKey(targetView, targetListId, targetShowCompleted),
          queryFn: async () => listAllTasks({ scope: targetScope, includeCompleted: targetShowCompleted, sort: 'manual' })
        })
      } else {
        const note = unwrap(await window.doit.notes.get(target.id))
        const { view: targetView, listId: targetListId } = resolveEntityRoute('note', note)
        if (targetListId && !await listStillExists(targetListId)) return
        setView(targetView, targetListId)
        await queryClient.fetchQuery({
          queryKey: ['notes', targetView, targetListId],
          queryFn: async () => unwrap(await window.doit.notes.list(targetView === 'inbox' ? 'inbox' : targetView === 'trash' ? undefined : targetListId ?? undefined, targetView === 'trash' ? 'deleted' : 'active'))
        })
      }
      openDetail(target)
    } catch (error) {
      showToast({ message: `打开内容失败：${error instanceof Error ? error.message : '请重试'}` })
    }
  }

  const listStillExists = async (targetListId: string) => {
    const currentLists = queryClient.getQueryData<{ lists: ListDTO[] }>(['lists'])?.lists ?? []
    if (currentLists.some((list) => list.id === targetListId)) return true
    const refreshed = unwrap(await window.doit.lists.all())
    queryClient.setQueryData(['lists'], refreshed)
    if (refreshed.lists.some((list) => list.id === targetListId)) return true
    setView('all')
    showToast({ message: '原清单已不存在，已返回任务列表。' })
    return false
  }

  useEffect(() => {
    const cleanups = [
      window.doit.events.onEntityChanged((event) => {
        invalidate()
        if (event.id === 'shortcut-unavailable') showToast({
          message: '全局快捷键无效或被其他应用占用，请在设置中更换。',
          actionLabel: '打开设置',
          action: () => openSettingsModal('shortcuts')
        })
      }),
      window.doit.events.onQuickAdd(focusQuickAdd),
      window.doit.events.onOpenSettings(openSettingsModal),
      window.doit.events.onOpenTask((taskId) => { void openEntity({ kind: 'task', id: taskId }) })
    ]
    window.doit.events.rendererReady()
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [calendarModalOpen, detailOpen, listDialog, lists, rulesOpen])

  useEffect(() => {
    if (!samplesQuery.data?.promptPending || samplePromptHandled.current) return
    samplePromptHandled.current = true
    void (async () => {
      const add = await confirmAction({ title: '添加示例工作区', message: 'Doit 已支持五层任务结构。是否添加示例工作区来查看几种真实布局？', confirmLabel: '添加示例', cancelLabel: '暂不添加' })
      if (add) unwrap(await window.doit.samples.addWorkspace())
      else unwrap(await window.doit.samples.dismissPrompt())
      await invalidate()
    })().catch((error) => showToast({ message: `示例工作区处理失败：${error instanceof Error ? error.message : '请重试'}` }))
  }, [confirmAction, samplesQuery.data?.promptPending])

  useEffect(() => {
    const settings = settingsQuery.data
    if (!settings) return
    const root = document.documentElement
    const apply = (dark: boolean) => root.dataset.theme = dark ? 'dark' : 'light'
    if (settings.theme === 'system') {
      const media = window.matchMedia('(prefers-color-scheme: dark)')
      apply(media.matches)
      const listener = () => apply(media.matches)
      media.addEventListener('change', listener)
      return () => media.removeEventListener('change', listener)
    }
    apply(settings.theme === 'dark')
  }, [settingsQuery.data?.theme])

  useEffect(() => {
    const appearance = settingsQuery.data?.appearance
    if (!appearance) return
    const root = document.documentElement
    const themeSource = appearance.themeSource ?? (appearance.backgroundPreset || appearance.backgroundAssetId ? 'image' : 'color')
    const imageTheme = themeSource === 'image' ? resolveAppearanceImageTheme(appearance.backgroundPreset) : null
    const hasImageBackground = themeSource === 'image' && Boolean(imageTheme || appearance.backgroundAssetId)
    const imageTokens = imageTheme ?? (themeSource === 'image' && appearance.backgroundAssetId ? CUSTOM_IMAGE_THEME : null)
    const accentColor = imageTokens?.accentColor ?? appearance.accentColor
    const defaultWhiteTheme = themeSource === 'color' && appearance.colorTheme === 'blue'
    const defaultWhiteRailSurface = '#F9F9F9'
    const defaultWhiteWorkSurface = '#FFFFFF'
    root.dataset.interface = appearance.interfaceStyle
    root.dataset.themeSource = themeSource
    if (themeSource === 'color') root.dataset.colorTheme = appearance.colorTheme
    else delete root.dataset.colorTheme
    root.dataset.density = appearance.density
    root.dataset.completedStyle = appearance.completedTaskStyle
    root.dataset.background = hasImageBackground ? 'custom' : 'none'
    root.dataset.backgroundPreset = imageTheme?.id ?? 'none'
    // TickTick treats a wallpaper as the lowest layer: the navigation is the
    // deepest readable glass, while the work and detail canvases deliberately
    // let the image show through. Keep that hierarchy consistent for every
    // image preset instead of letting a bright preset turn the sidebar white.
    root.dataset.sidebarTone = 'dark'
    // Keep the wallpaper as a quiet watermark: the local image layer remains
    // visible without competing with the task rows.
    const imageContentOpacity = 88
    const imageDetailOpacity = 90
    const sidebarScrimOpacity = Math.max(imageTokens?.sidebarScrimOpacity ?? 56, 64)
    // The navigation picture should remain legible under the dark scrim. It is
    // a clear tinted layer, not a frosted-glass blur.
    const sidebarBlur = 0
    const contentBlur = 0
    const detailBlur = 0
    const imageContentTint = imageTokens?.contentTint ?? '#F7FBF9'
    const imageContentText = imageTokens?.contentText ?? '#25352F'
    const imageContentMuted = imageTokens?.contentMuted ?? '#64766E'
    const colorSurfaceTint = `color-mix(in srgb, ${accentColor} 6%, var(--surface))`
    root.style.setProperty('--image-sidebar-scrim', `rgb(8 18 22 / ${sidebarScrimOpacity}%)`)
    root.style.setProperty('--image-sidebar-active', 'rgb(255 255 255 / 16%)')
    root.style.setProperty('--image-sidebar-text', '#F9FCFC')
    root.style.setProperty('--image-content-surface', `color-mix(in srgb, ${imageContentTint} ${imageContentOpacity}%, transparent)`)
    root.style.setProperty('--image-detail-surface', `color-mix(in srgb, ${imageContentTint} ${imageDetailOpacity}%, transparent)`)
    root.style.setProperty('--image-content-text', imageContentText)
    root.style.setProperty('--image-content-muted', imageContentMuted)
    root.style.setProperty('--color-content-surface', defaultWhiteTheme ? defaultWhiteWorkSurface : `color-mix(in srgb, ${colorSurfaceTint} 90%, transparent)`)
    root.style.setProperty('--color-detail-surface', defaultWhiteTheme ? defaultWhiteWorkSurface : `color-mix(in srgb, ${colorSurfaceTint} 90%, transparent)`)
    root.style.setProperty('--image-sidebar-blur', `${sidebarBlur}px`)
    root.style.setProperty('--image-content-blur', `${contentBlur}px`)
    root.style.setProperty('--image-detail-blur', `${detailBlur}px`)
    root.style.setProperty('--app-background-position', imageTheme?.backgroundPosition ?? 'center')
    root.style.setProperty('--primary', accentColor)
    root.style.setProperty('--focus', accentColor)
    root.style.setProperty('--primary-soft', `color-mix(in srgb, ${accentColor} 13%, var(--surface))`)
    root.style.setProperty('--primary-hover', `color-mix(in srgb, ${accentColor} 86%, #000)`)
    root.style.setProperty('--primary-ink', `color-mix(in srgb, ${accentColor} 78%, var(--text))`)
    root.style.setProperty('--activity-rail-background', defaultWhiteTheme ? defaultWhiteRailSurface : accentColor)
    root.style.setProperty('--activity-rail-border', defaultWhiteTheme ? 'var(--border)' : accentColor)
    root.style.setProperty('--sidebar-background', defaultWhiteTheme ? defaultWhiteWorkSurface : `color-mix(in srgb, ${accentColor} 14%, var(--surface))`)
    root.style.setProperty('--sidebar-border', defaultWhiteTheme ? 'var(--border)' : `color-mix(in srgb, ${accentColor} 12%, var(--surface))`)
    root.style.setProperty('--sidebar-footer-background', defaultWhiteTheme ? defaultWhiteWorkSurface : `color-mix(in srgb, ${accentColor} 14%, var(--surface))`)
    root.style.setProperty('--sidebar-hover-background', defaultWhiteTheme ? 'color-mix(in srgb, var(--text) 5%, var(--surface))' : `color-mix(in srgb, ${accentColor} 19%, var(--surface))`)
    root.style.setProperty('--sidebar-active-background', defaultWhiteTheme ? `color-mix(in srgb, ${accentColor} 10%, var(--surface))` : `color-mix(in srgb, ${accentColor} 27%, var(--surface))`)
    root.style.setProperty('--sidebar-active-color', defaultWhiteTheme ? 'var(--text)' : `color-mix(in srgb, ${accentColor} 13%, var(--text))`)
    root.style.setProperty('--app-font-size', `${appearance.fontSize}px`)
    root.style.setProperty('--surface-opacity', `${appearance.surfaceOpacity / 100}`)
    root.style.setProperty('--surface-alpha', `${appearance.surfaceOpacity}%`)
    const backgroundOpacity = hasImageBackground ? imageContentOpacity : appearance.surfaceOpacity
    const backgroundOverlayOpacity = hasImageBackground ? 12 : appearance.surfaceOpacity
    root.style.setProperty('--background-content-alpha', `${backgroundOpacity}%`)
    root.style.setProperty('--background-overlay-alpha', `${backgroundOverlayOpacity}%`)
    root.style.setProperty('--background-brightness', `${appearance.backgroundBrightness}%`)
    root.style.setProperty('--background-blur', `${appearance.backgroundBlur}px`)
    root.style.setProperty('--app-background-image', hasImageBackground ? (imageTheme?.imageUrl ? `url("${imageTheme.imageUrl}")` : `url("doit-asset://asset/${appearance.backgroundAssetId}")`) : 'none')
    let fontStyle = document.getElementById('doit-imported-font') as HTMLStyleElement | null
    if (!fontStyle) { fontStyle = document.createElement('style'); fontStyle.id = 'doit-imported-font'; document.head.append(fontStyle) }
    if (appearance.fontAssetId) {
      fontStyle.textContent = `@font-face{font-family:"Doit Imported Font";src:url("doit-asset://asset/${appearance.fontAssetId}");font-display:swap}`
      root.style.fontFamily = `"Doit Imported Font", "Segoe UI Variable", "Microsoft YaHei UI", sans-serif`
    } else {
      fontStyle.textContent = ''
      root.style.fontFamily = `${appearance.fontFamily}, "Segoe UI Variable", "Microsoft YaHei UI", sans-serif`
    }
  }, [settingsQuery.data?.appearance])

  useEffect(() => {
    const features = settingsQuery.data?.features
    const currentFeatureDisabled = (view === 'calendar' && features?.calendar === false)
      || (view === 'quadrant' && features?.quadrant === false)
      || (view === 'focus' && features?.focus === false)
      || (view === 'habits' && features?.habits === false)
    if (currentFeatureDisabled) openTaskModule()
  }, [openTaskModule, settingsQuery.data?.features, view])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 959px)')
    const sync = () => { setNarrowNavigation(media.matches); setNavigationOpen(false) }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (navigationOpen) requestAnimationFrame(() => document.querySelector<HTMLElement>('.sidebar [aria-current="page"]')?.focus())
  }, [navigationOpen])

  useEffect(() => {
    if (!databaseHealthy || !listsQuery.data || !listId || listsQuery.isLoading || lists.some((list) => list.id === listId)) return
    setView('all')
    showToast({ message: '清单已不存在，已返回任务列表。' })
  }, [databaseHealthy, listId, lists, listsQuery.data, listsQuery.isLoading, showToast])

  useEffect(() => {
    if (scope.kind === 'folder' && listsQuery.data && !listsQuery.data.folders.some((folder) => folder.id === scope.folderId)) {
      setView('all'); showToast({ message: '文件夹已不存在，已返回任务列表。' })
    }
    if (scope.kind === 'tag' && tagsQuery.data && !tagsQuery.data.some((tag) => tag.id === scope.tagId)) {
      setView('all'); showToast({ message: '标签已不存在，已返回任务列表。' })
    }
    if (scope.kind === 'filter' && filtersQuery.data && !filtersQuery.data.some((filter) => filter.id === scope.filterId)) {
      setView('all'); showToast({ message: '过滤器已不存在，已返回任务列表。' })
    }
  }, [filtersQuery.data, listsQuery.data, scope, tagsQuery.data])

  useEffect(() => {
    if (view !== 'search' || searchResultsQuery.isFetching || !searchResultsQuery.data || selection?.kind !== 'task') return
    if (!searchResultsQuery.data.tasks.some((task) => task.id === selection.id)) select(null)
  }, [view, selection, searchResultsQuery.data, searchResultsQuery.isFetching])

  useEffect(() => {
    if (!detailOpen || !selection) return
    const loadingSelection = selection.kind === 'task'
      ? view === 'calendar'
        ? selectedCalendarTaskQuery.isLoading || selectedCalendarTaskQuery.isFetching
        : tasksQuery.isLoading || tasksQuery.isFetching || searchResultsQuery.isLoading || searchResultsQuery.isFetching
      : notesQuery.isLoading || notesQuery.isFetching
    const selectedEntity = selection.kind === 'task' ? selectedTask : selectedNote
    if (!loadingSelection && !selectedEntity) closeDetail()
  }, [detailOpen, selection, selectedTask, selectedNote, view, tasksQuery.isLoading, tasksQuery.isFetching, notesQuery.isLoading, notesQuery.isFetching, searchResultsQuery.isLoading, searchResultsQuery.isFetching, selectedCalendarTaskQuery.isLoading, selectedCalendarTaskQuery.isFetching])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : document.body
      const typing = ['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable
      if (event.ctrlKey && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearchModal() }
      if (event.ctrlKey && event.key === ',') { event.preventDefault(); openSettingsModal() }
      if (!typing && event.key.toLowerCase() === 'n' && (!event.altKey && !event.shiftKey)) { event.preventDefault(); focusQuickAdd() }
      if (event.key === 'Escape' && !event.defaultPrevented && !target.closest('[data-floating-tree]')) {
        openSearch(false)
        openSettings(false)
        setListDialog(null)
        if (rulesOpen) closeRules()
        if (navigationOpen) closeNavigation(true)
        if (detailOpen) closeDetail()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [calendarModalOpen, detailOpen, listDialog, navigationOpen, rulesOpen])

  const removeTask = async (id: string) => {
    try {
      unwrap(await window.doit.tasks.remove(id)); if (selection?.kind === 'task' && selection.id === id) closeDetail(); await invalidate()
      showToast({ message: '任务已移至回收站', actionLabel: '撤销', action: async () => { unwrap(await window.doit.tasks.restore(id)); await invalidate() } })
    } catch (error) {
      showToast({ message: `删除任务失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const removeNote = async (id: string) => {
    try {
      unwrap(await window.doit.notes.remove(id)); closeDetail(); await invalidate()
      showToast({ message: '笔记已移至回收站', actionLabel: '撤销', action: async () => { unwrap(await window.doit.notes.restore(id)); await invalidate() } })
    } catch (error) {
      showToast({ message: `删除笔记失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }

  const toggleTaskCompletion = async (task: TaskDTO) => {
    if (task.status === 'deleted') return
    try {
      let updatedTask: TaskDTO
      if (task.status === 'completed' || task.status === 'abandoned') {
        updatedTask = unwrap(await window.doit.tasks.restore(task.id))
        if (selection?.kind === 'task' && selection.id === task.id) select(null)
      } else {
        const scopeTasks = scope.kind === 'list' && scope.listId === task.listId
          ? tasksQuery.data ?? []
          : await listAllTasks({ scope: { kind: 'list', listId: task.listId } })
        const hasUnfinishedDescendants = scopeTasks.some((item) => item.status === 'active' && item.parentPath.some((parent) => parent.id === task.id))
        if (hasUnfinishedDescendants && !await confirmAction({ title: '完成任务及子任务', message: '该任务还有未完成的子任务。是否完成整棵任务树？', confirmLabel: '全部完成' })) return
        updatedTask = unwrap(await window.doit.tasks.complete(task.id, null, true))
        playCompletionSound(settingsQuery.data?.completionSoundEnabled ?? true, settingsQuery.data?.notificationVolume ?? 50)
      }
      if (showCompletedSection) {
        queryClient.setQueryData<TaskDTO[]>(currentTaskQueryKey, (current) =>
          current?.map((item) => item.id === updatedTask.id ? updatedTask : item)
        )
      }
      await invalidate()
    } catch (error) {
      const action = task.status === 'completed' || task.status === 'abandoned' ? '恢复' : '完成'
      showToast({ message: `任务${action}失败：${error instanceof Error ? error.message : '请重试'}` })
    }
  }

  const restoreTask = async (id: string) => {
    try { unwrap(await window.doit.tasks.restore(id)); if (selection?.kind === 'task' && selection.id === id) closeDetail(); await invalidate() }
    catch (error) { showToast({ message: `恢复任务失败：${error instanceof Error ? error.message : '请重试'}` }); throw error }
  }
  const setSmartHabitCheckIn = async (habitId: string, localDate: string, amount: number, note: string, mood: HabitCheckInDTO['mood']) => {
    try { unwrap(await window.doit.habitCheckIns.set(habitId, localDate, amount, note, mood)); await invalidate() }
    catch (error) { showToast({ message: `习惯打卡失败：${error instanceof Error ? error.message : '请重试'}` }); throw error }
  }
  const removeSmartHabitCheckIn = async (habitId: string, localDate: string) => {
    try { unwrap(await window.doit.habitCheckIns.remove(habitId, localDate)); await invalidate() }
    catch (error) { showToast({ message: `取消习惯打卡失败：${error instanceof Error ? error.message : '请重试'}` }); throw error }
  }
  const abandonTask = async (task: TaskDTO) => {
    try { unwrap(await window.doit.tasks.abandon(task.id)); if (selection?.kind === 'task' && selection.id === task.id) closeDetail(); await invalidate() }
    catch (error) { showToast({ message: `设为不会做失败：${error instanceof Error ? error.message : '请重试'}` }); throw error }
  }
  const skipTaskOccurrence = async (task: TaskDTO, occurrenceKey: string) => {
    try {
      unwrap(await window.doit.tasks.skipOccurrence(task.id, occurrenceKey))
      await invalidate()
      showToast({ message: '已跳过本次重复任务' })
    } catch (error) {
      showToast({ message: `跳过本次失败：${error instanceof Error ? error.message : '请重试'}` })
      throw error
    }
  }
  const restoreNote = async (id: string) => {
    try { unwrap(await window.doit.notes.restore(id)); closeDetail(); await invalidate() }
    catch (error) { showToast({ message: `恢复笔记失败：${error instanceof Error ? error.message : '请重试'}` }); throw error }
  }

  if (healthQuery.data === false || healthQuery.isError) return <RecoveryScreen />

  const loading = healthQuery.isLoading || listsQuery.isLoading || tagsQuery.isLoading || tasksQuery.isLoading || notesQuery.isLoading || smartHabitsQuery.isLoading || smartHabitCheckInsQuery.isLoading

  // TickTick keeps the task list interactive while the details drawer is open.
  const shellModalOpen = rulesOpen || Boolean(listDialog) || Boolean(filterDialogTarget) || searchOpen || settingsOpen
  const features = settingsQuery.data?.features
  const showTaskWorkspaceHint = showTaskNavigation && !detailOpen && !folderNeedsTaskList && activeListView === 'list'
  const searchCommands: SearchCommand[] = [
    { id: 'new-task', label: '新建任务', description: '在收集箱快速添加任务', keywords: ['添加', '收集箱'], shortcut: 'N', run: () => { setView('inbox'); focusQuickAdd() } },
    { id: 'new-list', label: '新建清单', description: '创建任务或笔记清单', keywords: ['添加', '列表'], run: () => { setListError(null); setListDialog({ mode: 'create', list: null, defaultFolderId: null }) } },
    { id: 'today', label: '打开今天', description: '查看逾期和今天的任务', keywords: ['今日'], run: () => setView('today') },
    { id: 'inbox', label: '打开收集箱', description: '查看尚未整理的任务', keywords: ['inbox'], run: () => setView('inbox') },
    { id: 'next7', label: '打开最近7天', description: '查看未来七个本地日期', keywords: ['七天', '未来'], run: () => setView('next7') },
    ...(features?.calendar === false ? [] : [{ id: 'calendar', label: '打开日历', description: '切换到日历视图', keywords: ['日期'], run: () => setView('calendar') }]),
    ...(features?.quadrant === false ? [] : [{ id: 'quadrant', label: '打开四象限', description: '按重要和紧急程度决策', keywords: ['矩阵'], run: () => setView('quadrant') }]),
    ...(features?.focus === false ? [] : [{ id: 'focus', label: '打开专注', description: '开始番茄或正向计时', keywords: ['番茄', '计时'], run: () => setView('focus') }]),
    ...(features?.habits === false ? [] : [{ id: 'habits', label: '打开习惯', description: '打卡并查看连续记录', keywords: ['打卡'], run: () => setView('habits') }]),
    { id: 'settings', label: '打开设置', description: '调整外观、任务默认值和备份', keywords: ['偏好', '字体', '主题'], shortcut: 'Ctrl ,', run: () => openSettingsModal() }
  ]

  return (
    <div className={`app-root${view === 'quadrant' ? ' quadrant-mode' : ''}`}>
      <TitleBar title={activeTitle} onSearch={openSearchModal} showNavigationToggle={narrowNavigation && showWorkspaceNavigation} navigationOpen={navigationOpen} navigationButtonRef={navigationToggleRef} onToggleNavigation={() => navigationOpen ? closeNavigation(false) : setNavigationOpen(true)} variant={view === 'quadrant' ? 'immersive' : 'default'} />
      <div className="app-shell-background" inert={shellModalOpen ? true : undefined} aria-hidden={shellModalOpen || undefined}>
        <div className="workspace">
          <ActivityRail
            active={activeModule}
            onTasks={() => { openTaskModule(); setNavigationOpen(false) }}
            onQuadrant={() => { setView('quadrant'); setNavigationOpen(false) }}
            onCalendar={() => { setView('calendar'); setNavigationOpen(false) }}
            onFocus={() => { setView('focus'); setNavigationOpen(false) }}
            onHabits={() => { setView('habits'); setNavigationOpen(false) }}
            onToday={() => setView('today')}
            onNext7={() => setView('next7')}
            onSearch={openSearchModal}
            onRefresh={() => { void refreshQuadrant() }}
            refreshing={quadrantRefreshing}
            onSettings={() => openSettingsModal('profile')}
            onShowRules={openRules}
            onOrderChange={saveActivityRailOrder}
            sortingDisabled={activityOrderSaving}
            features={settingsQuery.data?.features}
            appIcon={settingsQuery.data?.appearance?.appIcon}
            profile={settingsQuery.data?.profile}
          />
          {showWorkspaceNavigation && (!narrowNavigation || navigationOpen) && (
            <Sidebar
              view={view}
              listId={listId}
              scope={scope}
              folders={listsQuery.data?.folders ?? []}
              lists={lists}
              archivedLists={archivedLists}
              tags={tagsQuery.data ?? []}
              filters={filtersQuery.data ?? []}
              smartLists={settingsQuery.data?.smartLists}
              smartCounts={combinedSmartCounts}
              countMode={settingsQuery.data?.appearance?.sidebarCountMode ?? (settingsQuery.data?.appearance?.showSidebarCounts === false ? 'hidden' : 'all')}
              showCounts={settingsQuery.data?.appearance?.showSidebarCounts}
              showListColors={settingsQuery.data?.appearance?.showListColors}
              showTags={settingsQuery.data?.sidebarSections?.tags}
              showFilters={settingsQuery.data?.sidebarSections?.filters}
              onCreateTag={async ({ name, color, icon, parentTagId }) => { unwrap(await window.doit.tags.create(name, color, parentTagId, icon)); await invalidate() }}
              onUpdateTag={async (tag, { name, color, icon, parentTagId }) => { unwrap(await window.doit.tags.update(tag.id, { name, color, icon, parentTagId })); await invalidate() }}
              onMergeTag={async (source, target) => { unwrap(await window.doit.tags.merge(source.id, target.id)); if (scope.kind === 'tag' && scope.tagId === source.id) setView('all'); await invalidate(); showToast({ message: `已将“${source.name}”合并到“${target.name}”` }) }}
              onToggleTagPinned={async (tag, pinned) => { unwrap(await window.doit.tags.update(tag.id, { pinned })); await invalidate() }}
              onRemoveTag={async (tag) => { unwrap(await window.doit.tags.remove(tag.id)); await invalidate() }}
              onCreateFilter={() => { if (!calendarModalOpen) setFilterDialogTarget('create') }}
              onEditFilter={(filter) => { if (!calendarModalOpen) setFilterDialogTarget(filter) }}
              onRemoveFilter={async (filter) => { unwrap(await window.doit.filters.remove(filter.id)); if (scope.kind === 'filter' && scope.filterId === filter.id) setView('all'); await invalidate() }}
              onNavigate={(nextView, nextListId) => { setView(nextView, nextListId); closeNavigation(narrowNavigation) }}
              onNavigateScope={(nextScope) => { setScope(nextScope); closeNavigation(narrowNavigation) }}
              onAddList={(folderId) => openListDialog('create', null, folderId ?? null)}
              onEditList={(list) => openListDialog('edit', list)}
              onRemoveList={(list) => { void removeList(list) }}
              onPinList={async (list, pinned) => { unwrap(await window.doit.lists.pin(list.id, pinned)); await invalidate() }}
              onDuplicateList={async (list) => { const duplicate = unwrap(await window.doit.lists.duplicate(list.id)); await invalidate(); setView('all', duplicate.id); showToast({ message: `已创建“${duplicate.name}”` }) }}
              onOpenListWindow={async (list) => { unwrap(await window.doit.window.openScope('list', list.id)) }}
              onOpenTagWindow={async (tag) => { unwrap(await window.doit.window.openScope('tag', tag.id)) }}
              onArchiveList={async (list) => { unwrap(await window.doit.lists.archive(list.id)); if (scope.kind === 'list' && scope.listId === list.id) setView('all'); await invalidate(); showToast({ message: `已归档“${list.name}”` }) }}
              onRestoreList={async (list) => { unwrap(await window.doit.lists.restore(list.id)); await invalidate(); showToast({ message: `已恢复“${list.name}”` }) }}
              onCreateFolder={async (name) => { unwrap(await window.doit.folders.create(name)); await invalidate() }}
              onUpdateFolder={async (folder, name) => { unwrap(await window.doit.folders.update(folder.id, { name })); await invalidate() }}
              onDissolveFolder={async (folder) => { unwrap(await window.doit.folders.dissolve(folder.id)); if (scope.kind === 'folder' && scope.folderId === folder.id) setView('all'); await invalidate() }}
              onReorderFolders={async (ids) => { unwrap(await window.doit.folders.reorder(ids)); await invalidate() }}
              onMoveList={async (list, folderId, before) => { unwrap(await window.doit.lists.update(list.id, { folderId, position: before ? before.position - 0.5 : Date.now() })); await invalidate() }}
              onCreateFolderFromLists={async (source, target, name) => {
                const folder = unwrap(await window.doit.folders.create(name))
                unwrap(await window.doit.lists.update(source.id, { folderId: folder.id, position: 0 }))
                unwrap(await window.doit.lists.update(target.id, { folderId: folder.id, position: 1 }))
                await invalidate()
              }}
            />
          )}
          {showWorkspaceNavigation && narrowNavigation && navigationOpen && <button className="task-nav-scrim" aria-label="关闭任务导航" onClick={() => closeNavigation(true)} />}
          <main id="main-content" className={`main-content${view === 'calendar' ? ' calendar-active' : ''}${showTaskNavigation ? ' structured-view' : ''}`} tabIndex={-1}>
          {showTaskNavigation && preferenceQuery.data && (
            <ViewPreferenceBar preference={preferenceQuery.data} scope={scope} contentType={activeContentType} onChange={updatePreference} />
          )}
          {view === 'search' ? (
            <SearchResultsView
              query={searchQuery}
              lists={lists}
              tags={tagsQuery.data ?? []}
              tasks={searchResultsQuery.data?.tasks ?? []}
              loading={searchResultsQuery.isLoading || searchResultsQuery.isFetching}
              error={searchResultsQuery.isError}
              selectedTaskId={selection?.kind === 'task' ? selection.id : undefined}
              onQueryChange={setSearchQuery}
              onSelect={(id) => { void openEntity({ kind: 'task', id }) }}
              onToggleCompletion={toggleTaskCompletion}
              onRetry={() => searchResultsQuery.refetch()}
              onClose={closeSearchResults}
              onSaveFilter={async (name) => { unwrap(await window.doit.filters.create(name, searchQueryToExpression(searchQuery))); await invalidate(); showToast({ message: `已保存过滤器“${name}”` }) }}
            />
          ) : view === 'quadrant' ? (
            <QuadrantView
              tasks={quadrantTasksQuery.data ?? []}
              lists={lists}
              rules={quadrantRules}
              taskLoading={quadrantTasksQuery.isLoading}
              listLoading={listsQuery.isLoading}
              taskError={quadrantTasksQuery.isError}
              listError={listsQuery.isError}
              retrying={quadrantRefreshing}
              onRetry={refreshQuadrant}
              onSelect={(id) => openDetail({ kind: 'task', id })}
              onUpdate={updateTask}
              onToggleCompletion={toggleTaskCompletion}
              onAssignTask={assignQuadrantTask}
              onCreateTask={createQuadrantTask}
              onShowRules={openRules}
            />
          ) : view === 'calendar' ? (
            <CalendarView lists={lists} tags={tagsQuery.data ?? []} onSelectTask={(id) => openDetail({ kind: 'task', id })} onCreateTask={createCalendarTask} onError={(message) => showToast({ message })} weekStartsOn={settingsQuery.data?.weekStartsOn ?? 0} timeFormat={settingsQuery.data?.timeFormat ?? 'system'} initialShowLunar={settingsQuery.data?.showLunar ?? true} initialShowHolidays={settingsQuery.data?.showHolidays ?? true} showWeekNumbers={settingsQuery.data?.showWeekNumbers ?? false} onShowLunarChange={async (visible) => { unwrap(await window.doit.settings.update({ showLunar: visible })); await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} onShowHolidaysChange={async (visible) => { unwrap(await window.doit.settings.update({ showHolidays: visible })); await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} calendarSettings={settingsQuery.data} onCalendarSettingsChange={async (patch) => { unwrap(await window.doit.settings.update(patch)); await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} onModalOpenChange={setCalendarModalOpen} onOpenCalendarSubscriptions={() => openSettingsModal('backup')} />
          ) : view === 'focus' ? (
            <FocusView tasks={focusTasksQuery.data ?? []} habits={moduleHabitsQuery.data ?? []} settings={settingsQuery.data?.focus} timeFormat={settingsQuery.data?.timeFormat ?? 'system'} onError={(message) => showToast({ message })} onOpenSettings={() => openSettingsModal('focus')} onFocusMinutesChange={async (focusMinutes) => { unwrap(await window.doit.settings.update({ focus: { focusMinutes } })); await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} onFocusSettingsChange={async (focus) => { unwrap(await window.doit.settings.update({ focus })); await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} />
          ) : view === 'habits' ? (
            <HabitsView onError={(message) => showToast({ message })} />
          ) : !folderNeedsTaskList && activeListView === 'board' ? (
            <BoardView title={activeTitle} tasks={tasksQuery.data ?? []} lists={groupingLists} sections={sectionsQuery.data ?? []} tags={tagsQuery.data ?? []} settings={settingsQuery.data} groupMode={preferenceQuery.data?.groupMode ?? 'none'} loading={loading} onSelect={(id) => openDetail({ kind: 'task', id })} defaultTaskDate={quickAddDefaultDate} onCreateTask={createTask} onCreateFromTemplate={createTaskFromTemplate} onUpdate={updateTask} onRelocate={relocateTask} weekStartsOn={settingsQuery.data?.weekStartsOn ?? 0} timeZone={runtimeTimeZone()} onToggleCompletion={toggleTaskCompletion} onAbandonTask={abandonTask} onSkipTaskOccurrence={skipTaskOccurrence} onRestoreTask={(task) => restoreTask(task.id)} onRemoveTask={(task) => removeTask(task.id)} onOpenSubtask={(task) => openDetail({ kind: 'task', id: task.id }, 'subtask')} onStartTaskFocus={startTaskFocus} onDuplicateTask={duplicateTask} onCopyTaskLink={copyTaskLink} onOpenTaskStickyNote={openTaskStickyNote} onConvertTaskToNote={convertTaskToNote} onCreateTag={createTaskTag} onCreateSection={createSection} onUpdateSection={updateSection} onRemoveSection={removeSection} onReorderSections={reorderSections} onRefresh={async () => { await queryClient.invalidateQueries({ queryKey: ['tasks'] }) }} />
          ) : !folderNeedsTaskList && activeListView === 'timeline' ? (
            <TimelineView title={activeTitle} tasks={tasksQuery.data ?? []} lists={groupingLists} sections={sectionsQuery.data ?? []} tags={tagsQuery.data ?? []} settings={settingsQuery.data} groupMode={preferenceQuery.data?.groupMode ?? 'none'} loading={loading} onSelect={(id) => openDetail({ kind: 'task', id })} defaultTaskDate={quickAddDefaultDate} onCreateTask={createTask} onCreateFromTemplate={createTaskFromTemplate} weekStartsOn={settingsQuery.data?.weekStartsOn ?? 0} timeZone={runtimeTimeZone()} onUpdate={updateTask} onRelocate={relocateTask} onToggleCompletion={toggleTaskCompletion} onAbandonTask={abandonTask} onSkipTaskOccurrence={skipTaskOccurrence} onRestoreTask={(task) => restoreTask(task.id)} onRemoveTask={(task) => removeTask(task.id)} onOpenSubtask={(task) => openDetail({ kind: 'task', id: task.id }, 'subtask')} onStartTaskFocus={startTaskFocus} onDuplicateTask={duplicateTask} onCopyTaskLink={copyTaskLink} onOpenTaskStickyNote={openTaskStickyNote} onConvertTaskToNote={convertTaskToNote} onCreateTag={createTaskTag} onCreateSection={createSection} onUpdateSection={updateSection} onRemoveSection={removeSection} onReorderSections={reorderSections} />
          ) : (
            <ListPane
              title={activeTitle}
              activeList={activeList}
              view={view}
              loading={loading}
              tasks={tasksQuery.data ?? []}
              notes={notesQuery.data ?? []}
              habitEntries={smartHabitEntries}
              lists={lists}
              tags={tagsQuery.data ?? []}
              sections={sectionsQuery.data ?? []}
              groupMode={preferenceQuery.data?.groupMode ?? 'none'}
              sortMode={preferenceQuery.data?.sortMode ?? 'manual'}
              sortDirection={preferenceQuery.data?.sortDirection ?? 'asc'}
              weekStartsOn={settingsQuery.data?.weekStartsOn ?? 0}
              timeZone={runtimeTimeZone()}
              contentType={activeContentType}
              defaultTaskDate={quickAddDefaultDate}
              settings={settingsQuery.data}
              creationBlockedReason={folderNeedsTaskList ? `“${activeTitle}”文件夹中还没有任务清单。` : null}
              emptyActionLabel={folderNeedsTaskList ? '新建任务清单' : undefined}
              onEmptyAction={folderNeedsTaskList && scope.kind === 'folder' ? () => openListDialog('create', null, scope.folderId) : undefined}
              showCompletedSection={showCompletedSection}
              showDetails={preferenceQuery.data?.showDetails ?? true}
              showCheckItems={preferenceQuery.data?.showCheckItems ?? true}
              completedCollapsed={Boolean(completedCollapsedByScope[completedScopeKey])}
              onToggleCompletedCollapsed={() => setCompletedCollapsedByScope((current) => ({ ...current, [completedScopeKey]: !current[completedScopeKey] }))}
              selection={selection}
              onSelect={(target) => { if (target) openDetail(target); else closeDetail() }}
              onCreateTask={createTask}
              onCreateFromTemplate={createTaskFromTemplate}
              onCreateNote={(title) => createNote.mutateAsync(title)}
              onSetHabitCheckIn={setSmartHabitCheckIn}
              onRemoveHabitCheckIn={removeSmartHabitCheckIn}
              onToggleCompletion={toggleTaskCompletion}
              onAbandonTask={abandonTask}
              onSkipTaskOccurrence={skipTaskOccurrence}
              onStartTaskFocus={startTaskFocus}
              onDuplicateTask={duplicateTask}
              onCopyTaskLink={copyTaskLink}
              onOpenTaskStickyNote={openTaskStickyNote}
              onConvertTaskToNote={convertTaskToNote}
              onCreateTag={createTaskTag}
              onUpdateTask={(task, patch) => updateTask(task.id, patch, task.revision)}
              onRemoveTask={(task) => removeTask(task.id)}
              onRestoreTask={(task) => restoreTask(task.id)}
              onOpenSubtask={(task) => openDetail({ kind: 'task', id: task.id }, 'subtask')}
              onReorder={async (task, position) => { await updateTask(task.id, { position }, task.revision) }}
              onRelocate={relocateTask}
              onCreateSection={createSection}
              onUpdateSection={updateSection}
              onRemoveSection={removeSection}
              onReorderSections={reorderSections}
              onEmptyTrash={async () => { unwrap(await window.doit.trash.empty()); closeDetail(); await invalidate() }}
            />
          )}
          {showTaskWorkspaceHint && <TaskWorkspaceEmptyDetail />}
          </main>
        </div>
      </div>
      <DetailPanel
        open={detailOpen}
        task={selectedTask}
        note={selectedNote}
        childTasks={selectedTaskChildrenQuery.data ?? []}
        childTasksLoading={selectedTaskChildrenQuery.isLoading || selectedTaskChildrenQuery.isFetching}
        childTasksError={selectedTaskChildrenQuery.isError}
        lists={lists}
        tags={tagsQuery.data ?? []}
        sections={detailSections}
        weekStartsOn={settingsQuery.data?.weekStartsOn ?? 0}
        timeFormat={settingsQuery.data?.timeFormat ?? 'system'}
        showTimeZone={settingsQuery.data?.showTimeZone ?? false}
        focusMinutes={settingsQuery.data?.focus?.focusMinutes ?? 25}
        initialFocus={detailIntent}
        onClose={closeDetail}
        onUpdateTask={updateTask}
        onUpdateNote={updateNote}
        onRemoveTask={removeTask}
        onRemoveNote={removeNote}
        onRestoreTask={restoreTask}
        onAbandonTask={abandonTask}
        onSkipTaskOccurrence={skipTaskOccurrence}
        onStartFocus={startTaskFocus}
        onDuplicateTask={duplicateTask}
        onCopyTaskLink={copyTaskLink}
        onOpenTaskStickyNote={openTaskStickyNote}
        onConvertTaskToNote={convertTaskToNote}
        onCreateTag={createTaskTag}
        onRestoreNote={restoreNote}
        onRelocateTask={relocateTask}
        onCreateChildTask={createChildTask}
        onToggleTask={toggleTaskCompletion}
        onToggleChildTask={toggleTaskCompletion}
        onRetryChildTasks={() => { void selectedTaskChildrenQuery.refetch() }}
        onOpenTask={(id) => { void openEntity({ kind: 'task', id }) }}
        onRelationsChanged={invalidate}
        onError={(message) => showToast({ message })}
      />
      <SearchDialog
        open={searchOpen}
        lists={lists}
        tags={tagsQuery.data ?? []}
        initialQuery={searchQuery}
        onClose={() => openSearch(false)}
        onOpenTask={(query, taskId) => {
          if (taskId) { setSearchQuery(query); openSearch(false); void openEntity({ kind: 'task', id: taskId }) }
          else showSearchResults(query)
        }}
        onOpenList={(id) => { setView('all', id); openSearch(false) }}
        onOpenTag={(id) => { setScope({ kind: 'tag', tagId: id }); openSearch(false) }}
        commands={searchCommands}
      />
      <SettingsDialog open={settingsOpen} settings={settingsQuery.data} initialTab={settingsTab} onClose={() => openSettings(false)} onChanged={async () => { await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} />
      <ListSettingsDialog open={Boolean(listDialog)} mode={listDialog?.mode ?? 'create'} list={listDialog?.list ?? null} defaultFolderId={listDialog?.defaultFolderId ?? null} folders={listsQuery.data?.folders ?? []} saving={listSaving} error={listError} onClose={() => setListDialog(null)} onSubmit={saveList} onCreateFolder={async (name) => { const folder = unwrap(await window.doit.folders.create(name)); await queryClient.invalidateQueries({ queryKey: ['lists'] }); return folder }} />
      {filterDialogTarget && <FilterCreateDialog lists={lists} tags={tagsQuery.data ?? []} filter={filterDialogTarget === 'create' ? null : filterDialogTarget} onCreate={async (name, expression) => { unwrap(await window.doit.filters.create(name, expression)); await invalidate() }} onUpdate={async (filter, patch) => { unwrap(await window.doit.filters.update(filter.id, patch)); await invalidate() }} onClose={() => setFilterDialogTarget(null)} />}
      <QuadrantRulesDialog open={rulesOpen} rules={quadrantRules} lists={lists} tags={tagsQuery.data ?? []} tasks={quadrantTasksQuery.data ?? []} onClose={closeRules} onSave={saveQuadrantRules} />
      {confirmDialog}
      <Toast />
    </div>
  )
}

function resolveListView(list: ListDTO | null): ListViewType {
  if (!list || list.contentType !== 'task') return 'list'
  switch (list.viewType) {
    case 'list': return 'list'
    case 'board': return 'board'
    case 'timeline': return 'timeline'
    default: {
      const exhaustive: never = list.viewType
      return exhaustive
    }
  }
}

function TaskWorkspaceEmptyDetail() {
  return <div aria-hidden="true" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 'min(470px, 100%)', display: 'grid', placeItems: 'center', pointerEvents: 'none', color: 'color-mix(in srgb, var(--text-muted) 16%, transparent)' }}>
    <svg width="310" height="244" viewBox="0 0 310 244" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M77 61 171 38l24 98-94 23z" />
        <path d="m91 73 75-18M98 93l50-12M105 114l34-8" />
        <path d="M54 150c0-24 20-44 44-44s44 20 44 44-20 44-44 44-44-20-44-44Z" />
        <path d="M98 126v26l18 12" />
        <path d="m65 109-12-13M133 109l12-13M51 166l-16 8M145 166l16 8" />
        <path d="M202 91h50a10 10 0 0 1 10 10v72a10 10 0 0 1-10 10h-50a10 10 0 0 1-10-10v-72a10 10 0 0 1 10-10Z" />
        <path d="M215 111h24M215 128h31M215 145h18" />
        <path d="m244 66 3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6ZM173 181l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" />
      </g>
    </svg>
  </div>
}

function ViewPreferenceBar({ preference, scope, contentType, onChange }: {
  preference: ViewPreferenceDTO
  scope: TaskScope
  contentType: ListContentType
  onChange: (patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>) => Promise<void>
}) {
  const [openPopover, setOpenPopover] = useState<'view' | null>(null)
  const [sortSubmenu, setSortSubmenu] = useState<'group' | 'sort' | null>(null)
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false)
  const viewPopoverRef = useRef<HTMLDivElement>(null)
  const pointerPressHandledRef = useRef(false)
  const togglePopover = (target: 'view') => {
    setOpenPopover((current) => current === target ? null : target)
    setSortSubmenu(null)
    setDisplaySettingsOpen(false)
  }
  const consumePointerPress = () => {
    pointerPressHandledRef.current = true
    window.setTimeout(() => { pointerPressHandledRef.current = false }, 0)
  }
  const openFromPointerDown = (target: 'view', event: ReactPointerEvent<HTMLButtonElement>) => {
    consumePointerPress()
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    togglePopover(target)
  }
  const openFromMouseDown = (target: 'view', event: ReactMouseEvent<HTMLButtonElement>) => {
    if (pointerPressHandledRef.current) return
    consumePointerPress()
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    togglePopover(target)
  }
  const openFromKeyboardClick = (target: 'view', event: ReactMouseEvent<HTMLButtonElement>) => {
    if (!pointerPressHandledRef.current && event.detail === 0) togglePopover(target)
  }
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node
      if (!viewPopoverRef.current?.contains(target)) { setOpenPopover(null); setSortSubmenu(null); setDisplaySettingsOpen(false) }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const active = document.activeElement
      setOpenPopover(null)
      setSortSubmenu(null)
      setDisplaySettingsOpen(false)
      if (active instanceof HTMLElement && active.closest('.preference-popover')) active.closest('.sort-options, .view-preference-options')?.querySelector<HTMLElement>('.preference-icon-button')?.focus()
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [])
  const groupOptions: Array<{ value: GroupMode; label: string }> = [
    { value: 'none', label: '不分组' },
    ...(scope.kind === 'list' ? [{ value: 'custom' as const, label: '按栏目' }] : []),
    ...(scope.kind === 'folder' || scope.kind === 'filter' || scope.kind === 'tag' ? [{ value: 'list' as const, label: '按清单' }] : []),
    ...(contentType === 'note' ? [] : [{ value: 'time' as const, label: '按时间' }, { value: 'priority' as const, label: '按优先级' }]),
    { value: 'tag', label: '按标签' }
  ]
  const sortOptions: Array<{ value: SortMode; label: string }> = [
    { value: 'manual', label: '自定义' },
    ...(contentType === 'note' ? [] : [{ value: 'due' as const, label: '时间' }, { value: 'priority' as const, label: '优先级' }]),
    { value: 'title', label: '标题' },
    { value: 'created', label: '创建时间' }
  ]
  const groupLabel = groupOptions.find((option) => option.value === preference.groupMode)?.label ?? '不分组'
  const sortLabel = sortOptions.find((option) => option.value === preference.sortMode)?.label ?? '自定义'
  const selectGroup = (value: GroupMode) => { setSortSubmenu(null); setDisplaySettingsOpen(false); setOpenPopover(null); void onChange({ groupMode: value }) }
  const selectSort = (value: SortMode) => { setSortSubmenu(null); setDisplaySettingsOpen(false); setOpenPopover(null); void onChange({ sortMode: value }) }
  const completedActionLabel = preference.showCompleted ? '隐藏已完成' : '显示已完成'
  const showDetails = preference.showDetails ?? true
  const showCheckItems = preference.showCheckItems ?? true
  const canToggleCheckItems = scope.kind === 'smart' && (scope.view === 'today' || scope.view === 'next7')
  const timelineLayoutAvailable = !(scope.kind === 'smart' && scope.view === 'next7')
  const selectedLayout = !timelineLayoutAvailable && preference.layout === 'timeline' ? 'list' : preference.layout
  return <div className="view-preference-bar" aria-label="视图设置" style={{ left: 'min(426px, calc(100% - 42px))' }}>
    <div ref={viewPopoverRef} className={`view-preference-options${openPopover === 'view' ? ' is-open' : ''}`}>
      <button type="button" className="preference-icon-button" aria-label="更多操作" aria-expanded={openPopover === 'view'} aria-controls="view-options-popover" title="更多操作" onPointerDown={(event) => openFromPointerDown('view', event)} onMouseDown={(event) => openFromMouseDown('view', event)} onClick={(event) => openFromKeyboardClick('view', event)}><MoreHorizontal size={19} /></button>
      {openPopover === 'view' && <div id="view-options-popover" className={`preference-popover view-options-popover sort-options-popover${canToggleCheckItems ? ' show-check-items-option' : ''}`} role="menu" aria-label="视图与显示选项">
        {contentType === 'task' && <div className="view-layout-picker" role="group" aria-label="视图布局">
          <span>视图</span>
          <div>
            <button type="button" className={selectedLayout === 'list' ? 'active' : ''} onClick={() => { setDisplaySettingsOpen(false); setOpenPopover(null); void onChange({ layout: 'list' }) }} aria-label="列表视图" aria-pressed={selectedLayout === 'list'}><AlignJustify size={18} /></button>
            <button type="button" className={selectedLayout === 'board' ? 'active' : ''} onClick={() => { setDisplaySettingsOpen(false); setOpenPopover(null); void onChange({ layout: 'board' }) }} aria-label="看板视图" aria-pressed={selectedLayout === 'board'}><Columns3 size={18} /></button>
            <button type="button" className={selectedLayout === 'timeline' ? 'active' : ''} disabled={!timelineLayoutAvailable} onClick={() => { setDisplaySettingsOpen(false); setOpenPopover(null); void onChange({ layout: 'timeline' }) }} aria-label="时间线视图" aria-pressed={selectedLayout === 'timeline'}><GanttChartSquare size={18} /></button>
          </div>
        </div>}
        <button className="preference-menu-row preference-completed-toggle" type="button" onClick={() => void onChange({ showCompleted: !preference.showCompleted })} aria-label={completedActionLabel} aria-pressed={preference.showCompleted}>
          {preference.showCompleted ? <Eye size={16} /> : <EyeOff size={16} />}
          <span>{completedActionLabel}</span>
        </button>
        <button className="preference-menu-row preference-display-toggle" type="button" onClick={() => void onChange({ showDetails: !showDetails })} aria-label="显示详细" aria-pressed={showDetails}>
          <AlignJustify size={16} />
          <span>显示详细</span>
          {showDetails && <Check className="preference-state-indicator" size={15} />}
        </button>
        {canToggleCheckItems && <button className="preference-menu-row preference-display-toggle" type="button" onClick={() => void onChange({ showCheckItems: !showCheckItems })} aria-label="显示检查事项" aria-pressed={showCheckItems}>
          <Check size={16} />
          <span>显示检查事项</span>
          {showCheckItems && <Check className="preference-state-indicator" size={15} />}
        </button>}
        <button className="preference-menu-row preference-display-settings-toggle" type="button" aria-label="显示设置" aria-haspopup="menu" aria-expanded={displaySettingsOpen} aria-controls="display-settings-popover" onClick={() => { setSortSubmenu(null); setDisplaySettingsOpen((current) => !current) }}>
          <SlidersHorizontal size={16} />
          <span>显示设置</span>
          <ChevronRight size={16} />
        </button>
        <button className="preference-menu-row preference-print-action" type="button" onClick={() => window.print()} aria-label="打印">
          <Printer size={16} />
          <span>打印</span>
        </button>
        {displaySettingsOpen && <div id="display-settings-popover" className="preference-submenu display-settings-submenu" role="menu" aria-label="显示设置选项">
          <button className="preference-choice-row" type="button" aria-label={`分组：${groupLabel}`} aria-haspopup="menu" aria-expanded={sortSubmenu === 'group'} aria-controls="group-options-popover" onClick={() => setSortSubmenu((current) => current === 'group' ? null : 'group')}>
            <span><AlignJustify size={18} />分组</span><span>{groupLabel}<ChevronRight size={17} /></span>
          </button>
          <button className="preference-choice-row" type="button" aria-label={`排序：${sortLabel}`} aria-haspopup="menu" aria-expanded={sortSubmenu === 'sort'} aria-controls="sort-options-submenu" onClick={() => setSortSubmenu((current) => current === 'sort' ? null : 'sort')}>
            <span><ArrowDownUp size={18} />排序</span><span>{sortLabel}<ChevronDown size={17} /></span>
          </button>
          {sortSubmenu === 'group' && <div id="group-options-popover" className="preference-submenu group-options-submenu" role="menu" aria-label="分组方式">
            {groupOptions.map((option) => <button key={option.value} type="button" role="menuitemradio" aria-checked={preference.groupMode === option.value} onClick={() => selectGroup(option.value)}><span>{option.label}</span>{preference.groupMode === option.value && <Check size={18} />}</button>)}
          </div>}
          {sortSubmenu === 'sort' && <div id="sort-options-submenu" className="preference-submenu sort-options-submenu" role="menu" aria-label="排序方式">
            {sortOptions.map((option) => <button key={option.value} type="button" role="menuitemradio" aria-checked={preference.sortMode === option.value} onClick={() => selectSort(option.value)}><span>{option.label}</span>{preference.sortMode === option.value && <Check size={18} />}</button>)}
            <button className="preference-submenu-direction" type="button" onClick={() => void onChange({ sortDirection: (preference.sortDirection === 'asc' ? 'desc' : 'asc') as SortDirection })} aria-label="切换排序方向"><ArrowDownUp size={16} /><span>{preference.sortDirection === 'asc' ? '升序' : '降序'}</span></button>
          </div>}
        </div>}
      </div>}
    </div>
  </div>
}

function searchQueryToExpression(query: TaskSearchQuery): FilterExpression {
  const children: FilterCondition[] = []
  if (query.text?.trim()) children.push({ kind: 'condition', field: 'keyword', operator: 'contains', value: query.text.trim() })
  if (query.listId) children.push({ kind: 'condition', field: 'list', operator: 'any-of', value: [query.listId] })
  if (query.tagId) children.push({ kind: 'condition', field: 'tag', operator: 'any', value: [query.tagId] })
  if (query.date) children.push({ kind: 'condition', field: 'date', operator: 'is', value: query.date })
  if (query.priority) children.push({ kind: 'condition', field: 'priority', operator: 'any-of', value: [query.priority] })
  if (query.status) children.push({ kind: 'condition', field: 'status', operator: 'is', value: query.status })
  return children.length === 1 ? children[0] : { kind: 'group', operator: 'and', children }
}
