import { create } from 'zustand'
import type { EntityKind, ID, ViewId } from '../shared/types'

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
  selection: Selection | null
  detailOpen: boolean
  searchOpen: boolean
  settingsOpen: boolean
  quickAddSignal: number
  toast: ToastState | null
  setView: (view: ViewId, listId?: ID | null) => void
  select: (selection: Selection | null) => void
  openSearch: (open: boolean) => void
  openSettings: (open: boolean) => void
  focusQuickAdd: () => void
  showToast: (toast: ToastState | null) => void
}

export const useAppStore = create<AppState>((set) => ({
  view: 'today',
  listId: null,
  selection: null,
  detailOpen: false,
  searchOpen: false,
  settingsOpen: false,
  quickAddSignal: 0,
  toast: null,
  setView: (view, listId = null) => set({ view, listId, selection: null, detailOpen: false }),
  select: (selection) => set({ selection, detailOpen: Boolean(selection) }),
  openSearch: (searchOpen) => set({ searchOpen }),
  openSettings: (settingsOpen) => set({ settingsOpen }),
  focusQuickAdd: () => set((state) => ({ quickAddSignal: state.quickAddSignal + 1 })),
  showToast: (toast) => set({ toast })
}))

