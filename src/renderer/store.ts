import { create } from 'zustand'
import type { EntityKind, ID, TaskScope, TaskSearchQuery, ViewId } from '../shared/types'

export type TaskViewId = 'inbox' | 'today' | 'tomorrow' | 'next7' | 'all' | 'completed' | 'abandoned' | 'trash'

interface Selection {
  kind: EntityKind
  id: ID
}

interface ToastState {
  message: string
  actionLabel?: string
  action?: () => void
}

interface AppState {
  view: ViewId
  listId: ID | null
  scope: TaskScope
  lastTaskView: TaskViewId
  lastTaskListId: ID | null
  lastTaskScope: TaskScope
  searchReturnView: ViewId
  searchReturnListId: ID | null
  selection: Selection | null
  detailOpen: boolean
  searchOpen: boolean
  searchQuery: TaskSearchQuery
  settingsOpen: boolean
  quickAddSignal: number
  toast: ToastState | null
  setView: (view: ViewId, listId?: ID | null) => void
  setScope: (scope: TaskScope) => void
  openTaskModule: () => void
  closeSearchResults: () => void
  select: (selection: Selection | null) => void
  openSearch: (open: boolean) => void
  showSearchResults: (query: TaskSearchQuery, taskId?: ID) => void
  setSearchQuery: (query: TaskSearchQuery) => void
  openSettings: (open: boolean) => void
  focusQuickAdd: () => void
  showToast: (toast: ToastState | null) => void
}

export const useAppStore = create<AppState>((set) => ({
  view: 'today',
  listId: null,
  scope: { kind: 'smart', view: 'today' },
  lastTaskView: 'today',
  lastTaskListId: null,
  lastTaskScope: { kind: 'smart', view: 'today' },
  searchReturnView: 'today',
  searchReturnListId: null,
  selection: null,
  detailOpen: false,
  searchOpen: false,
  searchQuery: { kind: 'task', text: '' },
  settingsOpen: false,
  quickAddSignal: 0,
  toast: null,
  setView: (view, listId = null) => set((state) => {
    const moduleOnly = view === 'quadrant' || view === 'calendar' || view === 'focus' || view === 'habits' || view === 'search'
    const scope: TaskScope = moduleOnly ? state.scope : listId ? { kind: 'list', listId } : { kind: 'smart', view }
    const next = { view, listId, scope, selection: null, detailOpen: false }
    if (moduleOnly) return next
    return { ...next, lastTaskView: view, lastTaskListId: listId, lastTaskScope: scope, searchReturnView: state.searchReturnView, searchReturnListId: state.searchReturnListId }
  }),
  setScope: (scope) => set({
    scope,
    view: scope.kind === 'smart' ? scope.view : 'all',
    listId: scope.kind === 'list' ? scope.listId : null,
    lastTaskView: scope.kind === 'smart' && scope.view !== 'quadrant' && scope.view !== 'calendar' ? scope.view : 'all',
    lastTaskListId: scope.kind === 'list' ? scope.listId : null,
    lastTaskScope: scope,
    selection: null,
    detailOpen: false
  }),
  openTaskModule: () => set((state) => ({ view: state.lastTaskView, listId: state.lastTaskListId, scope: state.lastTaskScope, selection: null, detailOpen: false })),
  closeSearchResults: () => set((state) => ({ view: state.searchReturnView, listId: state.searchReturnListId, selection: null, detailOpen: false })),
  select: (selection) => set({ selection, detailOpen: Boolean(selection) }),
  openSearch: (searchOpen) => set({ searchOpen }),
  showSearchResults: (searchQuery, taskId) => set((state) => ({
    view: 'search',
    listId: null,
    searchReturnView: state.view === 'search' ? state.searchReturnView : state.view,
    searchReturnListId: state.view === 'search' ? state.searchReturnListId : state.listId,
    searchQuery,
    selection: taskId ? { kind: 'task', id: taskId } : null,
    detailOpen: Boolean(taskId),
    searchOpen: false
  })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  openSettings: (settingsOpen) => set({ settingsOpen }),
  focusQuickAdd: () => set((state) => ({ quickAddSignal: state.quickAddSignal + 1 })),
  showToast: (toast) => set({ toast })
}))
