import { contextBridge, ipcRenderer } from 'electron'
import type { DoitAPI, EntityChangedEvent, ID } from '../src/shared/types'

const scopeKind = process.argv.find((argument) => argument.startsWith('--doit-scope-kind='))?.slice('--doit-scope-kind='.length)
const scopeId = process.argv.find((argument) => argument.startsWith('--doit-scope-id='))?.slice('--doit-scope-id='.length)
const scopeContext: { kind: 'list' | 'tag' | 'filter'; id: ID } | null = (scopeKind === 'list' || scopeKind === 'tag' || scopeKind === 'filter') && scopeId && scopeId.length <= 128
  ? { kind: scopeKind, id: scopeId }
  : null

const api: DoitAPI = {
  tasks: {
    list: (query) => ipcRenderer.invoke('doit:tasks:list', query),
    get: (id) => ipcRenderer.invoke('doit:tasks:get', id),
    create: (input) => ipcRenderer.invoke('doit:tasks:create', input),
    duplicate: (id) => ipcRenderer.invoke('doit:tasks:duplicate', id),
    convertToNote: (id, expectedRevision) => ipcRenderer.invoke('doit:tasks:convert-to-note', id, expectedRevision),
    update: (id, patch, revision) => ipcRenderer.invoke('doit:tasks:update', id, patch, revision),
    relocate: (input) => ipcRenderer.invoke('doit:tasks:relocate', input),
    complete: (id, occurrenceKey, includeDescendants) => ipcRenderer.invoke('doit:tasks:complete', id, occurrenceKey, includeDescendants),
    abandon: (id) => ipcRenderer.invoke('doit:tasks:abandon', id),
    skipOccurrence: (id, occurrenceKey) => ipcRenderer.invoke('doit:tasks:skip-occurrence', id, occurrenceKey),
    remove: (id) => ipcRenderer.invoke('doit:tasks:remove', id),
    restore: (id) => ipcRenderer.invoke('doit:tasks:restore', id)
  },
  activities: {
    list: (listId, cursor, limit) => ipcRenderer.invoke('doit:activities:list', listId, cursor, limit)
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
    all: (includeArchived) => ipcRenderer.invoke('doit:lists:all', includeArchived),
    create: (input) => ipcRenderer.invoke('doit:lists:create', copyForIpc(input)),
    update: (id, patch) => ipcRenderer.invoke('doit:lists:update', id, copyForIpc(patch)),
    pin: (id, pinned) => ipcRenderer.invoke('doit:lists:pin', id, pinned),
    duplicate: (id) => ipcRenderer.invoke('doit:lists:duplicate', id),
    archive: (id) => ipcRenderer.invoke('doit:lists:archive', id),
    restore: (id) => ipcRenderer.invoke('doit:lists:restore', id),
    remove: (id) => ipcRenderer.invoke('doit:lists:remove', id)
  },
  folders: {
    create: (name) => ipcRenderer.invoke('doit:folders:create', name),
    update: (id, patch) => ipcRenderer.invoke('doit:folders:update', id, patch),
    dissolve: (id) => ipcRenderer.invoke('doit:folders:dissolve', id),
    reorder: (ids) => ipcRenderer.invoke('doit:folders:reorder', ids)
  },
  sections: {
    list: (listId) => ipcRenderer.invoke('doit:sections:list', listId),
    create: (listId, name) => ipcRenderer.invoke('doit:sections:create', listId, name),
    update: (id, patch) => ipcRenderer.invoke('doit:sections:update', id, patch),
    move: (id, targetListId) => ipcRenderer.invoke('doit:sections:move', id, targetListId),
    remove: (id) => ipcRenderer.invoke('doit:sections:remove', id),
    reorder: (listId, ids) => ipcRenderer.invoke('doit:sections:reorder', listId, ids)
  },
  checkItems: {
    create: (taskId, title) => ipcRenderer.invoke('doit:check-items:create', taskId, title),
    update: (id, patch) => ipcRenderer.invoke('doit:check-items:update', id, patch),
    remove: (id) => ipcRenderer.invoke('doit:check-items:remove', id),
    reorder: (taskId, ids) => ipcRenderer.invoke('doit:check-items:reorder', taskId, ids)
  },
  templates: {
    list: () => ipcRenderer.invoke('doit:templates:list'),
    create: (name, taskId) => ipcRenderer.invoke('doit:templates:create', name, taskId),
    createTask: (templateId, overrides) => ipcRenderer.invoke('doit:templates:create-task', templateId, overrides),
    remove: (id) => ipcRenderer.invoke('doit:templates:remove', id)
  },
  tags: {
    all: () => ipcRenderer.invoke('doit:tags:all'),
    create: (name, color, parentTagId, icon) => ipcRenderer.invoke('doit:tags:create', name, color, parentTagId, icon),
    update: (id, patch) => ipcRenderer.invoke('doit:tags:update', id, patch),
    merge: (sourceId, targetId) => ipcRenderer.invoke('doit:tags:merge', sourceId, targetId),
    remove: (id) => ipcRenderer.invoke('doit:tags:remove', id),
    reorder: (parentTagId, ids) => ipcRenderer.invoke('doit:tags:reorder', parentTagId, ids)
  },
  filters: {
    list: () => ipcRenderer.invoke('doit:filters:list'),
    create: (name, expression) => ipcRenderer.invoke('doit:filters:create', name, expression),
    duplicate: (id) => ipcRenderer.invoke('doit:filters:duplicate', id),
    update: (id, patch) => ipcRenderer.invoke('doit:filters:update', id, patch),
    remove: (id) => ipcRenderer.invoke('doit:filters:remove', id),
    preview: (expression, limit) => ipcRenderer.invoke('doit:filters:preview', expression, limit)
  },
  viewPreferences: {
    get: (scope) => ipcRenderer.invoke('doit:view-preferences:get', scope),
    update: (scope, patch) => ipcRenderer.invoke('doit:view-preferences:update', scope, patch)
  },
  samples: {
    status: () => ipcRenderer.invoke('doit:samples:status'),
    addWorkspace: () => ipcRenderer.invoke('doit:samples:add'),
    removeWorkspace: () => ipcRenderer.invoke('doit:samples:remove'),
    dismissPrompt: () => ipcRenderer.invoke('doit:samples:dismiss')
  },
  calendar: {
    range: (start, end) => ipcRenderer.invoke('doit:calendar:range', start, end),
    entries: (start, end, options) => ipcRenderer.invoke('doit:calendar:entries', start, end, options),
    updateOccurrence: (input) => ipcRenderer.invoke('doit:calendar:update', input)
  },
  focus: {
    current: () => ipcRenderer.invoke('doit:focus:current'),
    start: (input) => ipcRenderer.invoke('doit:focus:start', input),
    pause: () => ipcRenderer.invoke('doit:focus:pause'),
    resume: () => ipcRenderer.invoke('doit:focus:resume'),
    finish: (note) => ipcRenderer.invoke('doit:focus:finish', note),
    cancel: () => ipcRenderer.invoke('doit:focus:cancel'),
    records: (start, end) => ipcRenderer.invoke('doit:focus:records', start, end),
    addRecord: (input) => ipcRenderer.invoke('doit:focus:add-record', input),
    updateRecord: (id, patch) => ipcRenderer.invoke('doit:focus:update-record', id, patch),
    removeRecord: (id) => ipcRenderer.invoke('doit:focus:remove-record', id),
    stats: (start, end) => ipcRenderer.invoke('doit:focus:stats', start, end)
  },
  habits: {
    list: (includeArchived) => ipcRenderer.invoke('doit:habits:list', includeArchived),
    create: (input) => ipcRenderer.invoke('doit:habits:create', input),
    update: (id, patch) => ipcRenderer.invoke('doit:habits:update', id, patch),
    archive: (id) => ipcRenderer.invoke('doit:habits:archive', id),
    restore: (id) => ipcRenderer.invoke('doit:habits:restore', id),
    remove: (id) => ipcRenderer.invoke('doit:habits:remove', id),
    stats: (id, start, end) => ipcRenderer.invoke('doit:habits:stats', id, start, end)
  },
  habitCheckIns: {
    list: (habitId, start, end) => ipcRenderer.invoke('doit:habit-checkins:list', habitId, start, end),
    set: (habitId, localDate, amount, note, mood) => ipcRenderer.invoke('doit:habit-checkins:set', habitId, localDate, amount, note, mood),
    remove: (habitId, localDate) => ipcRenderer.invoke('doit:habit-checkins:remove', habitId, localDate)
  },
  assets: {
    taskAttachments: (taskId) => ipcRenderer.invoke('doit:assets:task-attachments', taskId),
    importTaskAttachment: (taskId) => ipcRenderer.invoke('doit:assets:import-task-attachment', taskId),
    importBackground: () => ipcRenderer.invoke('doit:assets:import-background'),
    importAvatar: () => ipcRenderer.invoke('doit:assets:import-avatar'),
    open: (id) => ipcRenderer.invoke('doit:assets:open', id),
    removeTaskAttachment: (id) => ipcRenderer.invoke('doit:assets:remove-task-attachment', id),
    remove: (id) => ipcRenderer.invoke('doit:assets:remove', id)
  },
  fonts: {
    system: () => ipcRenderer.invoke('doit:fonts:system'),
    imported: () => ipcRenderer.invoke('doit:fonts:imported'),
    import: () => ipcRenderer.invoke('doit:fonts:import'),
    remove: (id) => ipcRenderer.invoke('doit:fonts:remove', id)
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
  app: {
    version: () => ipcRenderer.invoke('doit:app:version')
  },
  window: {
    minimize: () => ipcRenderer.send('doit:window:minimize'),
    maximize: () => ipcRenderer.send('doit:window:maximize'),
    close: () => ipcRenderer.send('doit:window:close'),
    show: () => ipcRenderer.send('doit:window:show'),
    openStickyTask: (id) => ipcRenderer.invoke('doit:window:open-sticky-task', id),
    openScope: (kind, id) => ipcRenderer.invoke('doit:window:open-scope', kind, id),
    scopeContext: async () => ({ ok: true, data: scopeContext })
  },
  events: {
    rendererReady: () => ipcRenderer.send('doit:renderer-ready'),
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

function copyForIpc<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

contextBridge.exposeInMainWorld('doit', api)
