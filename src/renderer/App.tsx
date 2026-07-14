import { useEffect, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NotePatchInput, TaskDTO, TaskListViewId, TaskPatchInput, ViewId } from '../shared/types'
import { unwrap } from './api'
import { useAppStore } from './store'
import TitleBar from './components/TitleBar'
import Sidebar from './components/Sidebar'
import ListPane from './components/ListPane'
import DetailPanel from './components/DetailPanel'
import QuadrantView from './components/QuadrantView'
import CalendarView from './components/CalendarView'
import SearchDialog from './components/SearchDialog'
import SearchResultsView from './components/SearchResultsView'
import { hasSearchCriteria } from './components/SearchControls'
import SettingsDialog from './components/SettingsDialog'
import Toast from './components/Toast'
import RecoveryScreen from './components/RecoveryScreen'

const VIEW_TITLES: Record<ViewId, string> = {
  inbox: '收集箱', today: '今天', next7: '最近 7 天', all: '全部', completed: '已完成', trash: '回收站', quadrant: '四象限', calendar: '日历', search: '搜索'
}

export default function App() {
  const queryClient = useQueryClient()
  const { view, listId, selection, detailOpen, searchQuery, setView, select, openSearch, showSearchResults, setSearchQuery, openSettings, focusQuickAdd, showToast } = useAppStore()

  const listsQuery = useQuery({ queryKey: ['lists'], queryFn: async () => unwrap(await window.doit.lists.all()) })
  const tagsQuery = useQuery({ queryKey: ['tags'], queryFn: async () => unwrap(await window.doit.tags.all()) })
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: async () => unwrap(await window.doit.settings.get()) })
  const healthQuery = useQuery({ queryKey: ['database-health'], queryFn: async () => unwrap(await window.doit.backup.health()), retry: false })
  const taskListView: TaskListViewId = view === 'quadrant' || view === 'calendar' || view === 'search' ? 'all' : view
  const tasksQuery = useQuery({
    queryKey: ['tasks', view, listId],
    queryFn: async () => unwrap(await window.doit.tasks.list({ view: taskListView, listId: listId ?? undefined, sort: 'manual', limit: 10000 })),
    enabled: view !== 'calendar' && view !== 'search'
  })
  const notesQuery = useQuery({
    queryKey: ['notes', listId],
    queryFn: async () => unwrap(await window.doit.notes.list(listId ?? undefined, view === 'trash' ? 'deleted' : 'active')),
    enabled: !['today', 'next7', 'completed', 'quadrant', 'calendar', 'search'].includes(view)
  })
  const searchResultsQuery = useQuery({
    queryKey: ['search', 'view', searchQuery],
    queryFn: async () => unwrap(await window.doit.search.query(searchQuery)),
    enabled: view === 'search' && hasSearchCriteria(searchQuery),
    staleTime: 10_000
  })

  const lists = listsQuery.data?.lists ?? []
  const activeTitle = listId ? lists.find((list) => list.id === listId)?.name ?? '清单' : VIEW_TITLES[view]

  const selectedTask = useMemo(() => {
    if (selection?.kind !== 'task') return null
    const tasks = view === 'search' ? searchResultsQuery.data?.tasks : tasksQuery.data
    return tasks?.find((task) => task.id === selection.id) ?? null
  }, [selection, tasksQuery.data, searchResultsQuery.data, view])
  const selectedNote = useMemo(() => selection?.kind === 'note' ? notesQuery.data?.find((note) => note.id === selection.id) ?? null : null, [selection, notesQuery.data])

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['notes'] }),
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['tags'] }),
      queryClient.invalidateQueries({ queryKey: ['settings'] }),
      queryClient.invalidateQueries({ queryKey: ['calendar'] }),
      queryClient.invalidateQueries({ queryKey: ['search'] })
    ])
  }

  const createTask = useMutation({ mutationFn: async (title: string) => unwrap(await window.doit.tasks.create({ title, listId: listId ?? undefined })), onSuccess: async (task) => { await invalidate(); select({ kind: 'task', id: task.id }) }, onError: (error) => showToast({ message: `任务创建失败：${error.message}` }) })
  const createNote = useMutation({ mutationFn: async (title: string) => unwrap(await window.doit.notes.create({ title, listId: listId ?? undefined })), onSuccess: async (note) => { await invalidate(); select({ kind: 'note', id: note.id }) }, onError: (error) => showToast({ message: `笔记创建失败：${error.message}` }) })

  const updateTask = async (id: string, patch: TaskPatchInput, revision: number) => {
    try {
      const task = unwrap(await window.doit.tasks.update(id, patch, revision))
      await invalidate()
      return task
    } catch (error) {
      showToast({ message: `保存失败：${error instanceof Error ? error.message : '请重试'}` })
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
      throw error
    }
  }

  useEffect(() => {
    const cleanups = [
      window.doit.events.onEntityChanged((event) => {
        invalidate()
        if (event.id === 'shortcut-unavailable') showToast({ message: '全局快捷键被其他应用占用，请在设置中更换。' })
      }),
      window.doit.events.onQuickAdd(focusQuickAdd),
      window.doit.events.onOpenSettings(() => openSettings(true)),
      window.doit.events.onOpenTask(async (taskId) => {
        setView('all')
        await queryClient.invalidateQueries({ queryKey: ['tasks'] })
        select({ kind: 'task', id: taskId })
      })
    ]
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [])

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
    if (view !== 'search' || searchResultsQuery.isFetching || !searchResultsQuery.data || selection?.kind !== 'task') return
    if (!searchResultsQuery.data.tasks.some((task) => task.id === selection.id)) select(null)
  }, [view, selection, searchResultsQuery.data, searchResultsQuery.isFetching])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      const typing = ['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable
      if (event.ctrlKey && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearch(true) }
      if (!typing && event.key.toLowerCase() === 'n') { event.preventDefault(); focusQuickAdd() }
      if (event.key === 'Escape') { openSearch(false); openSettings(false); if (detailOpen) select(null) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [detailOpen])

  const removeTask = async (id: string) => {
    unwrap(await window.doit.tasks.remove(id)); select(null); await invalidate()
    showToast({ message: '任务已移至回收站', actionLabel: '撤销', action: async () => { unwrap(await window.doit.tasks.restore(id)); await invalidate() } })
  }
  const removeNote = async (id: string) => {
    unwrap(await window.doit.notes.remove(id)); select(null); await invalidate()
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

  const restoreTask = async (id: string) => { unwrap(await window.doit.tasks.restore(id)); select(null); await invalidate() }
  const restoreNote = async (id: string) => { unwrap(await window.doit.notes.restore(id)); select(null); await invalidate() }

  if (healthQuery.data === false) return <RecoveryScreen />

  const loading = listsQuery.isLoading || tagsQuery.isLoading || (tasksQuery.isLoading && view !== 'calendar' && view !== 'search')

  return (
    <div className="app-root">
      <TitleBar title={activeTitle} onSearch={() => openSearch(true)} />
      <div className="workspace">
        <Sidebar
          view={view}
          listId={listId}
          folders={listsQuery.data?.folders ?? []}
          lists={lists}
          onNavigate={setView}
          onSettings={() => openSettings(true)}
          onCreateList={async (name) => { unwrap(await window.doit.lists.create(name)); await invalidate() }}
          onCreateFolder={async (name) => { unwrap(await window.doit.lists.createFolder(name)); await invalidate() }}
        />
        <main id="main-content" className="main-content" tabIndex={-1}>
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
              onSelect={(id) => select({ kind: 'task', id })}
              onToggleCompletion={toggleTaskCompletion}
              onRetry={() => searchResultsQuery.refetch()}
              onClose={() => setView('all')}
            />
          ) : view === 'quadrant' ? (
            <QuadrantView tasks={tasksQuery.data ?? []} onSelect={(id) => select({ kind: 'task', id })} onUpdate={updateTask} />
          ) : view === 'calendar' ? (
            <CalendarView onSelect={(id) => { setView('all'); select({ kind: 'task', id }) }} />
          ) : (
            <ListPane
              title={activeTitle}
              view={view}
              loading={loading}
              tasks={tasksQuery.data ?? []}
              notes={notesQuery.data ?? []}
              selection={selection}
              onSelect={select}
              onCreateTask={(title) => createTask.mutateAsync(title)}
              onCreateNote={(title) => createNote.mutateAsync(title)}
              onToggleCompletion={toggleTaskCompletion}
              onReorder={async (task, position) => { await updateTask(task.id, { position }, task.revision) }}
              onEmptyTrash={async () => { unwrap(await window.doit.trash.empty()); select(null); await invalidate() }}
            />
          )}
        </main>
        {view !== 'calendar' && (
          <DetailPanel
            open={detailOpen}
            task={selectedTask}
            note={selectedNote}
            lists={lists}
            tags={tagsQuery.data ?? []}
            onClose={() => select(null)}
            onUpdateTask={updateTask}
            onUpdateNote={updateNote}
            onRemoveTask={removeTask}
            onRemoveNote={removeNote}
            onRestoreTask={restoreTask}
            onRestoreNote={restoreNote}
          />
        )}
      </div>
      <SearchDialog
        open={useAppStore((state) => state.searchOpen)}
        lists={lists}
        tags={tagsQuery.data ?? []}
        initialQuery={searchQuery}
        onClose={() => openSearch(false)}
        onOpenTask={showSearchResults}
        onOpenList={(id) => { setView('all', id); openSearch(false) }}
      />
      <SettingsDialog open={useAppStore((state) => state.settingsOpen)} settings={settingsQuery.data} onClose={() => openSettings(false)} onChanged={async () => { await queryClient.invalidateQueries({ queryKey: ['settings'] }) }} />
      <Toast />
    </div>
  )
}
