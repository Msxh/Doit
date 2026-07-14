import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateListInput, CreateTaskInput, EntityKind, ListContentType, ListDTO, ListViewType, NotePatchInput, TaskDTO, TaskListViewId, TaskPatchInput, UpdateListInput, ViewId } from '../shared/types'
import { unwrap } from './api'
import { shouldShowCompletedSection, taskListQueryKey } from './completedSection'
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
import SearchDialog from './components/SearchDialog'
import SearchResultsView from './components/SearchResultsView'
import { hasSearchCriteria } from './components/SearchControls'
import SettingsDialog from './components/SettingsDialog'
import Toast from './components/Toast'
import RecoveryScreen from './components/RecoveryScreen'
import ListSettingsDialog from './components/ListSettingsDialog'
import BoardView from './components/BoardView'
import TimelineView from './components/TimelineView'
import { runtimeTimeZone } from './taskDates'

const VIEW_TITLES: Record<ViewId, string> = {
  inbox: '收集箱', today: '今天', next7: '最近 7 天', all: '任务', completed: '已完成', trash: '回收站', quadrant: '四象限', calendar: '日历', search: '搜索'
}
export default function App() {
  const queryClient = useQueryClient()
  const { view, listId, searchReturnView, selection, detailOpen, searchOpen, settingsOpen, searchQuery, setView, openTaskModule, closeSearchResults, select, openSearch, showSearchResults, setSearchQuery, openSettings, focusQuickAdd, showToast } = useAppStore()
  const [narrowNavigation, setNarrowNavigation] = useState(() => window.matchMedia('(max-width: 1179px)').matches)
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [detailIntent, setDetailIntent] = useState<'default' | 'subtask'>('default')
  const [quadrantRefreshing, setQuadrantRefreshing] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [calendarModalOpen, setCalendarModalOpen] = useState(false)
  const quadrantRefreshInFlight = useRef(false)
  const detailReturnFocus = useRef<HTMLElement | null>(null)
  const rulesReturnFocus = useRef<HTMLElement | null>(null)
  const navigationToggleRef = useRef<HTMLButtonElement>(null)

  const listsQuery = useQuery({ queryKey: ['lists'], queryFn: async () => unwrap(await window.doit.lists.all()) })
  const tagsQuery = useQuery({ queryKey: ['tags'], queryFn: async () => unwrap(await window.doit.tags.all()) })
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: async () => unwrap(await window.doit.settings.get()) })
  const healthQuery = useQuery({ queryKey: ['database-health'], queryFn: async () => unwrap(await window.doit.backup.health()), retry: false })
  const [listDialog, setListDialog] = useState<{ mode: 'create' | 'edit'; list: ListDTO | null } | null>(null)
  const [listSaving, setListSaving] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [completedCollapsedByScope, setCompletedCollapsedByScope] = useState<Record<string, boolean>>({})
  const lists = listsQuery.data?.lists ?? []
  const activeList = listId ? lists.find((list) => list.id === listId) ?? null : null
  const activeContentType: ListContentType = activeList?.contentType ?? (view === 'inbox' || view === 'trash' ? 'mixed' : 'task')
  const activeListView = resolveListView(activeList)
  const moduleView = view === 'search' ? searchReturnView : view
  const activeModule: ActivityModule = moduleView === 'quadrant' ? 'quadrant' : moduleView === 'calendar' ? 'calendar' : 'tasks'
  const showTaskNavigation = activeModule === 'tasks' && view !== 'search'
  const taskListView: TaskListViewId = view === 'quadrant' || view === 'calendar' || view === 'search' ? 'all' : view
  const showCompletedSection = shouldShowCompletedSection(view, activeListView, activeContentType)
  const completedScopeKey = listId ?? view
  const tasksQuery = useQuery({
    queryKey: taskListQueryKey(view, listId, showCompletedSection),
    queryFn: async () => unwrap(await window.doit.tasks.list({ view: taskListView, listId: listId ?? undefined, includeCompleted: showCompletedSection, sort: 'manual', limit: 10000 })),
    enabled: view !== 'calendar' && view !== 'search' && activeContentType !== 'note' && (!listId || Boolean(activeList))
  })
  const notesQuery = useQuery({
    queryKey: ['notes', view, listId],
    queryFn: async () => unwrap(await window.doit.notes.list(view === 'inbox' ? 'inbox' : view === 'trash' ? undefined : listId ?? undefined, view === 'trash' ? 'deleted' : 'active')),
    enabled: view === 'inbox' || view === 'trash' || Boolean(listId && activeContentType !== 'task')
  })
  const searchResultsQuery = useQuery({
    queryKey: ['search', 'view', searchQuery],
    queryFn: async () => unwrap(await window.doit.search.query(searchQuery)),
    enabled: view === 'search' && hasSearchCriteria(searchQuery),
    staleTime: 10_000
  })
  const selectedCalendarTaskQuery = useQuery({
    queryKey: ['task-detail', selection?.kind === 'task' ? selection.id : null],
    queryFn: async () => {
      if (selection?.kind !== 'task') throw new Error('未选择任务')
      return unwrap(await window.doit.tasks.get(selection.id))
    },
    enabled: view === 'calendar' && selection?.kind === 'task'
  })

  const activeTitle = listId ? lists.find((list) => list.id === listId)?.name ?? '清单' : VIEW_TITLES[view]

  const selectedTask = useMemo(() => {
    if (selection?.kind !== 'task') return null
    if (view === 'calendar') return selectedCalendarTaskQuery.data ?? null
    const tasks = view === 'search' ? searchResultsQuery.data?.tasks : tasksQuery.data
    return tasks?.find((task) => task.id === selection.id) ?? null
  }, [selection, tasksQuery.data, searchResultsQuery.data, selectedCalendarTaskQuery.data, view])
  const selectedNote = useMemo(() => selection?.kind === 'note' ? notesQuery.data?.find((note) => note.id === selection.id) ?? null : null, [selection, notesQuery.data])

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['tags'] }),
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar'] }),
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
      const [tasksResult, listsResult] = await Promise.all([tasksQuery.refetch(), listsQuery.refetch()])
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
  const openSearchModal = () => { if (calendarModalOpen) return; setListDialog(null); if (rulesOpen) setRulesOpen(false); if (detailOpen) closeDetail(); openSettings(false); openSearch(true) }
  const openSettingsModal = () => { if (calendarModalOpen) return; setListDialog(null); if (rulesOpen) setRulesOpen(false); if (detailOpen) closeDetail(); openSearch(false); openSettings(true) }

  const createTask = useMutation({ mutationFn: async (title: string) => unwrap(await window.doit.tasks.create({ title, listId: listId ?? undefined })), onSuccess: async (task) => { await invalidate(); openDetail({ kind: 'task', id: task.id }) }, onError: (error) => showToast({ message: `任务创建失败：${error.message}` }) })
  const createNote = useMutation({ mutationFn: async (title: string) => unwrap(await window.doit.notes.create({ title, listId: listId ?? undefined })), onSuccess: async (note) => { await invalidate(); openDetail({ kind: 'note', id: note.id }) }, onError: (error) => showToast({ message: `笔记创建失败：${error.message}` }) })
  const createCalendarTask = async (input: CreateTaskInput) => {
    const task = unwrap(await window.doit.tasks.create(input))
    await invalidate()
    openDetail({ kind: 'task', id: task.id })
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

  const openListDialog = (mode: 'create' | 'edit', list: ListDTO | null = null) => {
    if (calendarModalOpen) return
    openSearch(false)
    openSettings(false)
    setRulesOpen(false)
    if (detailOpen) closeDetail()
    setListError(null)
    setListDialog({ mode, list })
  }

  const saveList = async (input: CreateListInput | UpdateListInput) => {
    if (!listDialog) return
    setListSaving(true)
    setListError(null)
    try {
      if (listDialog.mode === 'create') {
        const created = unwrap(await window.doit.lists.create(input as CreateListInput))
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
    if (!window.confirm(`删除清单“${list.name}”？其中内容会移至收集箱。`)) return
    try {
      unwrap(await window.doit.lists.remove(list.id))
      if (listId === list.id) setView('all')
      await invalidate()
    } catch (error) {
      showToast({ message: `删除清单失败：${error instanceof Error ? error.message : '请重试'}` })
    }
  }

  const openEntity = async (target: { kind: EntityKind; id: string }) => {
    try {
      if (target.kind === 'task') {
        const task = unwrap(await window.doit.tasks.get(target.id))
        const { view: targetView, listId: targetListId } = resolveEntityRoute('task', task)
        if (targetListId && !await listStillExists(targetListId)) return
        const currentLists = queryClient.getQueryData<{ lists: ListDTO[] }>(['lists'])?.lists ?? []
        const targetList = targetListId ? currentLists.find((list) => list.id === targetListId) ?? null : null
        const targetContentType: ListContentType = targetList?.contentType ?? (targetView === 'inbox' || targetView === 'trash' ? 'mixed' : 'task')
        const targetShowCompleted = shouldShowCompletedSection(targetView, resolveListView(targetList), targetContentType)
        setView(targetView, targetListId)
        await queryClient.fetchQuery({
          queryKey: taskListQueryKey(targetView, targetListId, targetShowCompleted),
          queryFn: async () => unwrap(await window.doit.tasks.list({ view: targetView, listId: targetListId ?? undefined, includeCompleted: targetShowCompleted, sort: 'manual', limit: 10000 }))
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
        if (event.id === 'shortcut-unavailable') showToast({ message: '全局快捷键被其他应用占用，请在设置中更换。' })
      }),
      window.doit.events.onQuickAdd(focusQuickAdd),
      window.doit.events.onOpenSettings(openSettingsModal),
      window.doit.events.onOpenTask((taskId) => { void openEntity({ kind: 'task', id: taskId }) })
    ]
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [calendarModalOpen, detailOpen, listDialog, lists, rulesOpen])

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
    const media = window.matchMedia('(max-width: 1179px)')
    const sync = () => { setNarrowNavigation(media.matches); setNavigationOpen(false) }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (navigationOpen) requestAnimationFrame(() => document.querySelector<HTMLElement>('.sidebar [aria-current="page"]')?.focus())
  }, [navigationOpen])

  useEffect(() => {
    if (!listId || listsQuery.isLoading || lists.some((list) => list.id === listId)) return
    setView('all')
    showToast({ message: '清单已不存在，已返回任务列表。' })
  }, [listId, lists, listsQuery.isLoading])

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
      const target = event.target as HTMLElement
      const typing = ['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable
      if (event.ctrlKey && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearchModal() }
      if (!typing && event.key.toLowerCase() === 'n') { event.preventDefault(); focusQuickAdd() }
      if (event.key === 'Escape') { openSearch(false); openSettings(false); setListDialog(null); if (rulesOpen) closeRules(); if (navigationOpen) closeNavigation(true); if (detailOpen) closeDetail() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [calendarModalOpen, detailOpen, listDialog, navigationOpen, rulesOpen])

  const removeTask = async (id: string) => {
    unwrap(await window.doit.tasks.remove(id)); if (selection?.kind === 'task' && selection.id === id) closeDetail(); await invalidate()
    showToast({ message: '任务已移至回收站', actionLabel: '撤销', action: async () => { unwrap(await window.doit.tasks.restore(id)); await invalidate() } })
  }
  const removeNote = async (id: string) => {
    unwrap(await window.doit.notes.remove(id)); closeDetail(); await invalidate()
    showToast({ message: '笔记已移至回收站', actionLabel: '撤销', action: async () => { unwrap(await window.doit.notes.restore(id)); await invalidate() } })
  }

  const toggleTaskCompletion = async (task: TaskDTO) => {
    if (task.status === 'deleted') return
    try {
      if (task.status === 'completed') {
        unwrap(await window.doit.tasks.restore(task.id))
        if (selection?.kind === 'task' && selection.id === task.id) select(null)
      } else {
        unwrap(await window.doit.tasks.complete(task.id))
      }
      await invalidate()
    } catch (error) {
      const action = task.status === 'completed' ? '恢复' : '完成'
      showToast({ message: `任务${action}失败：${error instanceof Error ? error.message : '请重试'}` })
    }
  }

  const restoreTask = async (id: string) => { unwrap(await window.doit.tasks.restore(id)); if (selection?.kind === 'task' && selection.id === id) closeDetail(); await invalidate() }
  const restoreNote = async (id: string) => { unwrap(await window.doit.notes.restore(id)); closeDetail(); await invalidate() }

  if (healthQuery.data === false) return <RecoveryScreen />

  const loading = listsQuery.isLoading || tagsQuery.isLoading || tasksQuery.isLoading || notesQuery.isLoading

  const shellModalOpen = detailOpen || rulesOpen || Boolean(listDialog) || searchOpen || settingsOpen

  return (
    <div className={`app-root${view === 'quadrant' ? ' quadrant-mode' : ''}`}>
      <div className="app-shell-background" inert={shellModalOpen ? true : undefined} aria-hidden={shellModalOpen || undefined}>
        <TitleBar title={activeTitle} onSearch={openSearchModal} showNavigationToggle={narrowNavigation && showTaskNavigation} navigationOpen={navigationOpen} navigationButtonRef={navigationToggleRef} onToggleNavigation={() => navigationOpen ? closeNavigation(false) : setNavigationOpen(true)} variant={view === 'quadrant' ? 'immersive' : 'default'} />
        <div className="workspace">
          <ActivityRail
            active={activeModule}
            onTasks={() => { openTaskModule(); setNavigationOpen(false) }}
            onQuadrant={() => { setView('quadrant'); setNavigationOpen(false) }}
            onCalendar={() => { setView('calendar'); setNavigationOpen(false) }}
            onToday={() => setView('today')}
            onNext7={() => setView('next7')}
            onSearch={openSearchModal}
            onRefresh={() => { void refreshQuadrant() }}
            refreshing={quadrantRefreshing}
            onSettings={openSettingsModal}
            onShowRules={openRules}
          />
          {showTaskNavigation && (!narrowNavigation || navigationOpen) && (
            <Sidebar
              view={view}
              listId={listId}
              folders={listsQuery.data?.folders ?? []}
              lists={lists}
              onNavigate={(nextView, nextListId) => { setView(nextView, nextListId); closeNavigation(narrowNavigation) }}
              onAddList={() => openListDialog('create')}
              onEditList={(list) => openListDialog('edit', list)}
              onRemoveList={(list) => { void removeList(list) }}
              onCreateFolder={async (name) => { unwrap(await window.doit.lists.createFolder(name)); await invalidate() }}
            />
          )}
          {showTaskNavigation && narrowNavigation && navigationOpen && <button className="task-nav-scrim" aria-label="关闭任务导航" onClick={() => closeNavigation(true)} />}
          <main id="main-content" className={`main-content${view === 'calendar' ? ' calendar-active' : ''}`} tabIndex={-1}>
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
            />
          ) : view === 'quadrant' ? (
            <QuadrantView
              tasks={tasksQuery.data ?? []}
              lists={lists}
              taskLoading={tasksQuery.isLoading}
              listLoading={listsQuery.isLoading}
              taskError={tasksQuery.isError}
              listError={listsQuery.isError}
              retrying={quadrantRefreshing}
              onRetry={refreshQuadrant}
              onSelect={(id) => openDetail({ kind: 'task', id })}
              onUpdate={updateTask}
              onToggleCompletion={toggleTaskCompletion}
              onShowRules={openRules}
            />
          ) : view === 'calendar' ? (
            <CalendarView onSelectTask={(id) => openDetail({ kind: 'task', id })} onCreateTask={createCalendarTask} onError={(message) => showToast({ message })} weekStartsOn={settingsQuery.data?.weekStartsOn ?? 1} onModalOpenChange={setCalendarModalOpen} />
          ) : activeListView === 'board' ? (
            <BoardView title={activeTitle} tasks={tasksQuery.data ?? []} loading={loading} onSelect={(id) => openDetail({ kind: 'task', id })} onCreateTask={(title) => createTask.mutateAsync(title)} onUpdate={updateTask} onRefresh={async () => { await queryClient.invalidateQueries({ queryKey: ['tasks'] }) }} />
          ) : activeListView === 'timeline' ? (
            <TimelineView title={activeTitle} tasks={tasksQuery.data ?? []} loading={loading} onSelect={(id) => openDetail({ kind: 'task', id })} onCreateTask={(title) => createTask.mutateAsync(title)} />
          ) : (
            <ListPane
              title={activeTitle}
              view={view}
              loading={loading}
              tasks={tasksQuery.data ?? []}
              notes={notesQuery.data ?? []}
              lists={lists}
              tags={tagsQuery.data ?? []}
              weekStartsOn={settingsQuery.data?.weekStartsOn ?? 1}
              timeZone={runtimeTimeZone()}
              contentType={activeContentType}
              showCompletedSection={showCompletedSection}
              completedCollapsed={Boolean(completedCollapsedByScope[completedScopeKey])}
              onToggleCompletedCollapsed={() => setCompletedCollapsedByScope((current) => ({ ...current, [completedScopeKey]: !current[completedScopeKey] }))}
              selection={selection}
              onSelect={(target) => openDetail(target)}
              onCreateTask={(title) => createTask.mutateAsync(title)}
              onCreateNote={(title) => createNote.mutateAsync(title)}
              onToggleCompletion={toggleTaskCompletion}
              onUpdateTask={(task, patch) => updateTask(task.id, patch, task.revision)}
              onRemoveTask={(task) => removeTask(task.id)}
              onRestoreTask={(task) => restoreTask(task.id)}
              onOpenSubtask={(task) => openDetail({ kind: 'task', id: task.id }, 'subtask')}
              onReorder={async (task, position) => { await updateTask(task.id, { position }, task.revision) }}
              onEmptyTrash={async () => { unwrap(await window.doit.trash.empty()); closeDetail(); await invalidate() }}
            />
          )}
          </main>
        </div>
      </div>
      <DetailPanel
        open={detailOpen}
        task={selectedTask}
        note={selectedNote}
        lists={lists}
        tags={tagsQuery.data ?? []}
        initialFocus={detailIntent}
        onClose={closeDetail}
        onUpdateTask={updateTask}
        onUpdateNote={updateNote}
        onRemoveTask={removeTask}
        onRemoveNote={removeNote}
        onRestoreTask={restoreTask}
        onRestoreNote={restoreNote}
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
      />
      <SettingsDialog open={settingsOpen} settings={settingsQuery.data} onClose={() => openSettings(false)} onChanged={async () => { await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} />
      <ListSettingsDialog open={Boolean(listDialog)} mode={listDialog?.mode ?? 'create'} list={listDialog?.list ?? null} folders={listsQuery.data?.folders ?? []} saving={listSaving} error={listError} onClose={() => setListDialog(null)} onSubmit={saveList} />
      <QuadrantRulesDialog open={rulesOpen} onClose={closeRules} />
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
