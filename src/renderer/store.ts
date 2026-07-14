import { create } from 'zustand'
import type { EntityKind, ID, TaskSearchQuery, ViewId } from '../shared/types'

export type TaskViewId = Exclude<ViewId, 'quadrant' | 'calendar' | 'search'>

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
  lastTaskView: TaskViewId
  lastTaskListId: ID | null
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
  lastTaskView: 'today',
  lastTaskListId: null,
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
    const next = { view, listId, selection: null, detailOpen: false }
    if (view === 'quadrant' || view === 'calendar' || view === 'search') return next
    return { ...next, lastTaskView: view, lastTaskListId: listId, searchReturnView: state.searchReturnView, searchReturnListId: state.searchReturnListId }
  }),
  openTaskModule: () => set((state) => ({ view: state.lastTaskView, listId: state.lastTaskListId, selection: null, detailOpen: false })),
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
