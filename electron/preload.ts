import { contextBridge, ipcRenderer } from 'electron'
import type { DoitAPI, EntityChangedEvent, ID } from '../src/shared/types'

const api: DoitAPI = {
  tasks: {
    list: (query) => ipcRenderer.invoke('doit:tasks:list', query),
    get: (id) => ipcRenderer.invoke('doit:tasks:get', id),
    create: (input) => ipcRenderer.invoke('doit:tasks:create', input),
    update: (id, patch, revision) => ipcRenderer.invoke('doit:tasks:update', id, patch, revision),
    complete: (id, occurrenceKey) => ipcRenderer.invoke('doit:tasks:complete', id, occurrenceKey),
    remove: (id) => ipcRenderer.invoke('doit:tasks:remove', id),
    restore: (id) => ipcRenderer.invoke('doit:tasks:restore', id)
  },
  notes: {
    list: (listId, status) => ipcRenderer.invoke('doit:notes:list', listId, status),
    get: (id) => ipcRenderer.invoke('doit:notes:get', id),
    create: (input) => ipcRenderer.invoke('doit:notes:create', input),
    update: (id, patch, revision) => ipcRenderer.invoke('doit:notes:update', id, patch, revision),
    remove: (id) => ipcRenderer.invoke('doit:notes:remove', id),
    restore: (id) => ipcRenderer.invoke('doit:notes:restore', id)
  },
  lists: {
    all: () => ipcRenderer.invoke('doit:lists:all'),
    create: (input) => ipcRenderer.invoke('doit:lists:create', input),
    update: (id, patch) => ipcRenderer.invoke('doit:lists:update', id, patch),
    createFolder: (name) => ipcRenderer.invoke('doit:lists:create-folder', name),
    remove: (id) => ipcRenderer.invoke('doit:lists:remove', id)
  },
  tags: {
    all: () => ipcRenderer.invoke('doit:tags:all'),
    create: (name, color) => ipcRenderer.invoke('doit:tags:create', name, color)
  },
  calendar: {
    range: (start, end) => ipcRenderer.invoke('doit:calendar:range', start, end),
    updateOccurrence: (input) => ipcRenderer.invoke('doit:calendar:update', input)
  },
  search: { query: (query) => ipcRenderer.invoke('doit:search', query) },
  trash: { empty: () => ipcRenderer.invoke('doit:trash:empty') },
  backup: {
    health: () => ipcRenderer.invoke('doit:backup:health'),
    list: () => ipcRenderer.invoke('doit:backup:list'),
    export: () => ipcRenderer.invoke('doit:backup:export'),
    import: () => ipcRenderer.invoke('doit:backup:import'),
    restore: (fileName) => ipcRenderer.invoke('doit:backup:restore', fileName)
  },
  settings: {
    get: () => ipcRenderer.invoke('doit:settings:get'),
    update: (patch) => ipcRenderer.invoke('doit:settings:update', patch)
  },
  window: {
    minimize: () => ipcRenderer.send('doit:window:minimize'),
    maximize: () => ipcRenderer.send('doit:window:maximize'),
    close: () => ipcRenderer.send('doit:window:close'),
    show: () => ipcRenderer.send('doit:window:show')
  },
  events: {
    onEntityChanged: (callback) => subscribe<EntityChangedEvent>('doit:entity-changed', callback),
    onQuickAdd: (callback) => subscribe<void>('doit:quick-add', callback),
    onOpenSettings: (callback) => subscribe<void>('doit:open-settings', callback),
    onOpenTask: (callback) => subscribe<ID>('doit:open-task', callback)
  }
}

function subscribe<T>(channel: string, callback: (value: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, value: T) => callback(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

contextBridge.exposeInMainWorld('doit', api)
