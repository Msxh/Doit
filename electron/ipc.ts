import { app, BrowserWindow, ipcMain } from 'electron'
import { z } from 'zod'
import type { AppError, EntityChangedEvent, Result, SettingsDTO } from '../src/shared/types'
import { AppException } from './errors'
import { BackupManager } from './backup'
import { DoitDatabase } from './database'
import { log } from './logger'
import { parseSearchQuery } from './search-schema'
import { createListSchema, updateListSchema } from './listSchemas'

const idSchema = z.string().min(1).max(128)
const titleSchema = z.string().trim().min(1, '标题不能为空').max(500)
const taskQuerySchema = z.object({
  view: z.enum(['inbox', 'today', 'next7', 'all', 'completed', 'trash', 'quadrant', 'calendar']).optional(),
  listId: idSchema.optional(), tagId: idSchema.optional(), search: z.string().max(500).optional(),
  includeCompleted: z.boolean().optional(),
  sort: z.enum(['manual', 'due', 'priority', 'title', 'created']).optional(), limit: z.number().int().positive().max(10000).optional(), offset: z.number().int().nonnegative().optional()
})
const taskInputSchema = z.object({ title: titleSchema }).passthrough()
const noteInputSchema = z.object({ title: titleSchema }).passthrough()
const occurrenceSchema = z.object({ taskId: idSchema, occurrenceKey: z.string().nullable(), startAt: z.iso.datetime(), dueAt: z.iso.datetime().nullable(), allDay: z.boolean(), localDate: z.string().nullable(), scope: z.enum(['occurrence', 'series']) })

interface IpcOptions {
  database: DoitDatabase
  backups: BackupManager
  getWindow: () => BrowserWindow | null
  onDataChanged: (event: EntityChangedEvent) => void
  onSettingsChanged: (settings: SettingsDTO) => void
}

export function registerIpc(options: IpcOptions): void {
  const { database, backups, getWindow, onDataChanged, onSettingsChanged } = options
  const handle = <TArgs extends unknown[], TResult>(channel: string, callback: (...args: TArgs) => TResult | Promise<TResult>) => {
    ipcMain.handle(channel, async (_event, ...args: TArgs): Promise<Result<TResult>> => {
      try { return { ok: true, data: await callback(...args) } }
      catch (error) { return { ok: false, error: normalizeError(error) } }
    })
  }

  handle('doit:tasks:list', (query) => database.listTasks(taskQuerySchema.parse(query)))
  handle('doit:tasks:get', (id) => database.getTask(idSchema.parse(id)))
  handle('doit:tasks:create', (input) => {
    const task = database.createTask(taskInputSchema.parse(input) as any)
    onDataChanged({ entity: 'task', id: task.id })
    return task
  })
  handle('doit:tasks:update', (id, patch, revision) => {
    const task = database.updateTask(idSchema.parse(id), z.object({}).passthrough().parse(patch) as any, z.number().int().positive().parse(revision))
    onDataChanged({ entity: 'task', id: task.id })
    return task
  })
  handle('doit:tasks:complete', (id, occurrenceKey) => {
    const task = database.completeTask(idSchema.parse(id), z.string().nullable().optional().parse(occurrenceKey))
    onDataChanged({ entity: 'task', id: task.id })
    return task
  })
  handle('doit:tasks:remove', (id) => { const parsedId = idSchema.parse(id); database.removeTask(parsedId); onDataChanged({ entity: 'task', id: parsedId }); })
  handle('doit:tasks:restore', (id) => { const task = database.restoreTask(idSchema.parse(id)); onDataChanged({ entity: 'task', id: task.id }); return task })

  handle('doit:notes:list', (listId, status) => database.listNotes(z.string().optional().parse(listId), z.enum(['active', 'deleted']).optional().parse(status)))
  handle('doit:notes:get', (id) => database.getNote(idSchema.parse(id)))
  handle('doit:notes:create', (input) => { const note = database.createNote(noteInputSchema.parse(input) as any); onDataChanged({ entity: 'note', id: note.id }); return note })
  handle('doit:notes:update', (id, patch, revision) => {
    const note = database.updateNote(idSchema.parse(id), z.object({}).passthrough().parse(patch) as any, z.number().int().positive().parse(revision))
    onDataChanged({ entity: 'note', id: note.id })
    return note
  })
  handle('doit:notes:remove', (id) => { const parsedId = idSchema.parse(id); database.removeNote(parsedId); onDataChanged({ entity: 'note', id: parsedId }); })
  handle('doit:notes:restore', (id) => { const note = database.restoreNote(idSchema.parse(id)); onDataChanged({ entity: 'note', id: note.id }); return note })

  handle('doit:lists:all', () => database.getLists())
  handle('doit:lists:create', (input) => { const list = database.createList(createListSchema.parse(input)); onDataChanged({ entity: 'list', id: list.id }); return list })
  handle('doit:lists:update', (id, patch) => { const list = database.updateList(idSchema.parse(id), updateListSchema.parse(patch)); onDataChanged({ entity: 'list', id: list.id }); return list })
  handle('doit:lists:create-folder', (name) => { const folder = database.createFolder(titleSchema.parse(name)); onDataChanged({ entity: 'list', id: folder.id }); return folder })
  handle('doit:lists:remove', (id) => { const parsedId = idSchema.parse(id); database.removeList(parsedId); onDataChanged({ entity: 'list', id: parsedId }); })

  handle('doit:tags:all', () => database.getTags())
  handle('doit:tags:create', (name, color) => { const tag = database.createTag(titleSchema.parse(name), z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().parse(color)); onDataChanged({ entity: 'tag', id: tag.id }); return tag })

  handle('doit:calendar:range', (start, end) => database.calendarRange(z.iso.datetime().parse(start), z.iso.datetime().parse(end)))
  handle('doit:calendar:update', (input) => { const parsed = occurrenceSchema.parse(input); database.updateOccurrence(parsed); onDataChanged({ entity: 'task', id: parsed.taskId }); })
  handle('doit:search', (query) => database.search(parseSearchQuery(query)))
  handle('doit:trash:empty', () => { database.emptyTrash(); onDataChanged({ entity: 'task' }); onDataChanged({ entity: 'note' }); })

  handle('doit:backup:health', () => backups.health())
  handle('doit:backup:list', () => backups.list())
  handle('doit:backup:export', () => backups.export())
  handle('doit:backup:import', () => backups.import())
  handle('doit:backup:restore', (fileName) => backups.restore(z.string().min(1).max(255).parse(fileName)))

  handle('doit:settings:get', () => database.getSettings())
  handle('doit:settings:update', (patch) => {
    const settings = database.updateSettings(z.object({}).passthrough().parse(patch))
    onSettingsChanged(settings)
    onDataChanged({ entity: 'settings' })
    return settings
  })

  ipcMain.on('doit:window:minimize', () => getWindow()?.minimize())
  ipcMain.on('doit:window:maximize', () => { const window = getWindow(); if (window?.isMaximized()) window.unmaximize(); else window?.maximize() })
  ipcMain.on('doit:window:close', () => getWindow()?.close())
  ipcMain.on('doit:window:show', () => { getWindow()?.show(); getWindow()?.focus() })
  ipcMain.handle('doit:app:version', () => ({ ok: true, data: app.getVersion() }))
}

function normalizeError(error: unknown): AppError {
  if (error instanceof AppException) return { code: error.code, message: error.message, details: error.details }
  if (error instanceof z.ZodError) return { code: 'VALIDATION_ERROR', message: error.issues[0]?.message ?? '输入内容不正确' }
  log.error('IPC operation failed', { name: error instanceof Error ? error.name : 'Unknown', stack: error instanceof Error ? error.stack : undefined })
  return { code: 'INTERNAL_ERROR', message: '操作失败，请稍后重试' }
}

export function broadcast(event: EntityChangedEvent): void {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('doit:entity-changed', event)
}
