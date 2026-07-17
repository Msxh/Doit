import { createHash, randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, openSync, renameSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { dialog } from 'electron'
import AdmZip from 'adm-zip'
import rrule from 'rrule'
import type { ListDTO, TaskDTO, TaskQuery, TickTickCompatExportDTO } from '../src/shared/types'
import { addCalendarDays, allDayExclusiveEndDate, dateKeyInTimeZone } from '../src/shared/zonedDate'
import { DoitDatabase } from './database'
import { isWindowsReservedPathPart } from './windowsPaths'

const CSV_HEADER = ['TYPE', 'CONTENT', 'DESCRIPTION', 'PRIORITY', 'INDENT', 'AUTHOR', 'RESPONSIBLE', 'DATE', 'DATE_LANG', 'TIMEZONE', 'DURATION', 'DURATION_UNIT']
const { rrulestr } = rrule

export interface UnsupportedItem { entityId: string; type: string; reason: string; details?: Record<string, unknown> }
interface ExportFile { path: string; data: Buffer }
interface CompatShard { listId: string; path: string; kind: 'tasks' | 'notes'; index: number; itemCount: number }
interface TaskTreeDowngrade { taskId: string; originalParentId: string | null; originalPath: string; originalDepth: number }
export interface CompatManifest {
  format: 'doit-ticktick-compat'
  version: 1
  createdAt: string
  exportedLists: number
  shards: CompatShard[]
  taskTreeDowngrades: TaskTreeDowngrade[]
  exportedTasks: number
  exportedNotes: number
  warnings: string[]
  tagMapping: Record<string, string>
  files: Array<{ path: string; size: number; sha256: string }>
}

export class TickTickCompatExporter {
  constructor(private readonly database: DoitDatabase) {}

  async export(): Promise<TickTickCompatExportDTO | null> {
    const result = await dialog.showSaveDialog({
      title: '导出滴答清单兼容包', defaultPath: `Doit-TickTick-${localDateKey(new Date())}.zip`,
      filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }]
    })
    if (result.canceled || !result.filePath) return null

    const { folders, lists } = this.database.getLists()
    const unsupported: UnsupportedItem[] = []
    const warnings: string[] = []
    const files: ExportFile[] = []
    const shards: CompatShard[] = []
    const taskTreeDowngrades: TaskTreeDowngrade[] = []
    const usedListNames = new Set<string>()
    const exportedListIds = new Set<string>()
    const calendarTasks = new Map<string, TaskDTO>()
    const tags = this.database.getTags()
    const tagNames = createTagNameMap(tags, warnings)
    const abandonedTasks = listAllTaskPages(this.database, { scope: { kind: 'smart', view: 'abandoned' } })
    let exportedTasks = 0
    let exportedNotes = 0

    for (const folder of folders) unsupported.push({ entityId: folder.id, type: 'folder', reason: 'Todoist CSV 不包含文件夹层级；其中的清单会导出为独立项目', details: { name: folder.name } })
    for (const tag of tags) unsupported.push({ entityId: tag.id, type: 'tag-metadata', reason: 'CSV 仅保留标签名称，不能保留标签颜色、层级、置顶和顺序', details: { parentTagId: tag.parentTagId, color: tag.color, pinned: tag.pinned, position: tag.position } })
    for (const filter of this.database.getFilters()) unsupported.push({ entityId: filter.id, type: 'filter', reason: 'Todoist CSV/ICS 不能表达 Doit 过滤器规则', details: { name: filter.name, expression: filter.expression } })
    for (const template of this.database.listTemplates()) unsupported.push({ entityId: template.id, type: 'task-template', reason: 'Todoist CSV/ICS 不能导入 Doit 任务模板', details: { name: template.name } })

    for (const list of lists) {
      const allTasks = this.tasksForList(list.id, abandonedTasks)
      const notes = this.database.getNotes(list.id, 'active')
      const sections = this.database.getSections(list.id)
      collectUnsupportedList(list, Boolean(allTasks.length || notes.length), unsupported)
      const representedSectionIds = new Set([...allTasks, ...notes].flatMap((item) => item.sectionId ? [item.sectionId] : []))
      const unrepresentedSectionRows = sectionRows(sections, representedSectionIds)
      const safeListName = uniqueName(sanitizeFileName(list.name), list.id, usedListNames)
      exportedListIds.add(list.id)
      if (!allTasks.length && !notes.length) {
        const path = `lists/${safeListName}.csv`
        files.push({ path, data: createCsv(unrepresentedSectionRows) })
        shards.push({ listId: list.id, path, kind: 'tasks', index: 1, itemCount: 0 })
        continue
      }
      for (const task of allTasks) calendarTasks.set(task.id, task)
      const sectionIds = [null, ...sections.map((section) => section.id)]
      const ordered = sectionIds.flatMap((sectionId) => orderTaskTree(allTasks.filter((task) => task.sectionId === sectionId)))
      const chunks = ordered.length ? chunkTasks(ordered, 300) : []
      chunks.forEach((chunk, index) => {
        const rows: string[][] = []
        const emittedSections = new Set<string>()
        let lastSection: string | null | undefined
        for (const { task, indent, promoted } of layoutTaskChunk(chunk.tasks)) {
          if (task.sectionId !== lastSection) {
            lastSection = task.sectionId
            if (lastSection && !emittedSections.has(lastSection)) {
              const section = sections.find((item) => item.id === lastSection)
              if (section) { rows.push(csvRow({ type: 'section', content: section.name })); emittedSections.add(lastSection) }
            }
          }
          const originalPath = task.parentPath.map((item) => item.title).join(' / ')
          const descriptionParts = [task.descriptionText]
          if (promoted) {
            const downgradeDetails = { taskId: task.id, originalParentId: task.parentTaskId, originalPath, originalDepth: task.parentPath.length + 1 }
            const downgrade = `原父任务：${downgradeDetails.originalParentId ?? '(无)'}；原父路径：${downgradeDetails.originalPath || '(根任务)'}；原层级：${downgradeDetails.originalDepth}`
            descriptionParts.push(`[Doit 分片降级] ${downgrade}`)
            taskTreeDowngrades.push(downgradeDetails)
            unsupported.push({ entityId: task.id, type: 'task-tree-split', reason: '任务树跨越 300 项分片边界，节点已提升为分片根任务', details: downgradeDetails })
          }
          if (task.parentPath.length + 1 > 4) {
            warnings.push(`任务 ${task.id} 原层级为 ${task.parentPath.length + 1}，已压缩到 INDENT=4`)
            unsupported.push({ entityId: task.id, type: 'task-depth', reason: 'Todoist CSV 最多导出四级层级', details: { originalDepth: task.parentPath.length + 1, originalPath } })
          }
          const date = exportDate(task, warnings)
          const labels = task.tags.map((tag) => `@${tagNames.get(tag.id) ?? sanitizeLabel(tag.name)}`)
          const content = labels.length ? `${task.title} ${labels.join(' ')}` : task.title
          rows.push(csvRow({
            type: 'task', content, description: descriptionParts.filter(Boolean).join('\n\n'),
            priority: priorityNumber(task), indent,
            date: date.value, dateLang: date.language, timezone: task.timezone,
            duration: task.estimatedFocusMinutes && task.estimatedFocusMinutes > 0 ? String(task.estimatedFocusMinutes) : '',
            durationUnit: task.estimatedFocusMinutes && task.estimatedFocusMinutes > 0 ? 'minute' : 'None'
          }))
          exportedTasks += 1
          collectUnsupportedTask(task, unsupported, date.degradedReason, this.database.taskOccurrenceExceptions(task.id), date.recurrenceStartLost)
        }
        if (index === 0) rows.push(...unrepresentedSectionRows)
        const suffix = chunks.length > 1 ? `-${String(index + 1).padStart(3, '0')}` : ''
        const path = `lists/${safeListName}${suffix}.csv`
        files.push({ path, data: createCsv(rows) })
        shards.push({ listId: list.id, path, kind: 'tasks', index: index + 1, itemCount: chunk.tasks.length })
      })

      const orderedNotes = sectionIds.flatMap((sectionId) => notes.filter((note) => note.sectionId === sectionId))
      const noteChunks = Array.from({ length: Math.ceil(orderedNotes.length / 300) }, (_, index) => orderedNotes.slice(index * 300, (index + 1) * 300))
      const noteBase = ordered.length ? uniqueName(`${safeListName}-notes`, list.id, usedListNames) : safeListName
      noteChunks.forEach((chunk, index) => {
        const rows: string[][] = []
        let lastSection: string | null | undefined
        for (const note of chunk) {
          if (note.sectionId !== lastSection) {
            lastSection = note.sectionId
            if (lastSection) {
              const section = sections.find((item) => item.id === lastSection)
              if (section) rows.push(csvRow({ type: 'section', content: section.name }))
            }
          }
          const labels = note.tags.map((tag) => `@${tagNames.get(tag.id) ?? sanitizeLabel(tag.name)}`)
          rows.push(csvRow({ type: 'task', content: labels.length ? `${note.title} ${labels.join(' ')}` : note.title, description: note.contentText }))
          unsupported.push({ entityId: note.id, type: 'note-converted-to-task', reason: 'Todoist CSV 的 note 行表示上一任务的评论；独立 Doit 笔记已降级为普通任务，富文本仅保留纯文本', details: { pinned: note.pinned } })
          exportedNotes += 1
        }
        if (!chunks.length && index === 0) rows.push(...unrepresentedSectionRows)
        const suffix = noteChunks.length > 1 ? `-${String(index + 1).padStart(3, '0')}` : ''
        const path = `lists/${noteBase}${suffix}.csv`
        files.push({ path, data: createCsv(rows) })
        shards.push({ listId: list.id, path, kind: 'notes', index: index + 1, itemCount: chunk.length })
      })
    }

    for (const habit of this.database.listHabits(true)) unsupported.push({ entityId: habit.id, type: 'habit', reason: 'Todoist CSV/ICS 不能无损表达习惯频率、目标和打卡历史' })
    for (const record of this.database.listFocusRecords()) unsupported.push({ entityId: record.id, type: 'focus', reason: 'Todoist CSV/ICS 不能表达专注历史记录' })
    const currentFocus = this.database.currentFocus()
    if (currentFocus) unsupported.push({ entityId: currentFocus.id, type: 'focus-session', reason: '正在进行或暂停的专注会话不写入兼容包' })
    const settings = this.database.getSettings()
    unsupported.push({ entityId: 'settings', type: 'appearance', reason: '兼容包不包含主题、背景、字体、密度和完成样式', details: { theme: settings.theme, appearance: settings.appearance } })
    for (const task of listAllTaskPages(this.database, { scope: { kind: 'smart', view: 'trash' } })) unsupported.push({ entityId: task.id, type: 'deleted-task', reason: '回收站任务不写入兼容导入包' })
    for (const note of this.database.getNotes(undefined, 'deleted')) unsupported.push({ entityId: note.id, type: 'deleted-note', reason: '回收站笔记不写入兼容导入包' })

    files.push({ path: 'calendar.ics', data: Buffer.from(createIcs([...calendarTasks.values()], this.database), 'utf8') })
    files.push({ path: 'unsupported.json', data: Buffer.from(JSON.stringify({ version: 1, items: unsupported }, null, 2), 'utf8') })
    const manifest: CompatManifest = {
      format: 'doit-ticktick-compat', version: 1, createdAt: new Date().toISOString(),
      exportedLists: exportedListIds.size, shards, taskTreeDowngrades,
      exportedTasks, exportedNotes, warnings, tagMapping: Object.fromEntries(tagNames),
      files: files.map((file) => ({ path: file.path, size: file.data.byteLength, sha256: sha256(file.data) }))
    }
    files.push({ path: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') })

    writeZipAtomically(result.filePath, files, manifest)
    return { filePath: result.filePath, exportedLists: manifest.exportedLists, exportedTasks, warnings }
  }

  private tasksForList(listId: string, abandonedTasks: TaskDTO[]): TaskDTO[] {
    const activeAndCompleted = listAllTaskPages(this.database, { scope: { kind: 'list', listId }, includeCompleted: true })
    const abandoned = abandonedTasks.filter((task) => task.listId === listId)
    return [...activeAndCompleted, ...abandoned]
  }
}

export function listAllTaskPages(database: Pick<DoitDatabase, 'listTasks'>, query: TaskQuery, pageSize = 10_000): TaskDTO[] {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 10_000) throw new RangeError('Invalid task export page size')
  const result: TaskDTO[] = []
  for (let offset = 0; ; offset += pageSize) {
    const page = database.listTasks({ ...query, limit: pageSize, offset })
    result.push(...page)
    if (page.length < pageSize) return result
  }
}

export function collectUnsupportedList(list: ListDTO, hasContent: boolean, items: UnsupportedItem[]): void {
  items.push({ entityId: list.id, type: 'list-configuration', reason: 'CSV 项目不能保留 Doit 清单的文件夹、颜色、图标、视图、内容类型和智能显示设置', details: { folderId: list.folderId, color: list.color, icon: list.icon, viewType: list.viewType, contentType: list.contentType, smartVisibility: list.smartVisibility } })
  if (!hasContent) items.push({ entityId: list.id, type: 'empty-list', reason: '空清单会生成仅含表头和栏目结构的 CSV；导入前仍需在目标应用中创建对应项目', details: { name: list.name } })
}

export function sectionRows(sections: Array<{ id: string; name: string }>, representedSectionIds: ReadonlySet<string>): string[][] {
  return sections.filter((section) => !representedSectionIds.has(section.id)).map((section) => csvRow({ type: 'section', content: section.name }))
}

function createCsv(rows: string[][]): Buffer {
  const csv = `\uFEFF${[CSV_HEADER, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n')}\r\n`
  return Buffer.from(csv, 'utf8')
}

export function collectUnsupportedTask(
  task: TaskDTO,
  items: UnsupportedItem[],
  repeatDegradedReason?: string,
  occurrences: Array<{ occurrenceKey: string; completedAt: string | null; deletedAt: string | null; overrideStartAt?: string | null; overrideDueAt?: string | null; overrideAllDay?: boolean | null; overrideLocalDate?: string | null }> = [],
  recurrenceStartLost = false
): void {
  if (task.status === 'completed' || task.status === 'abandoned') items.push({ entityId: task.id, type: 'task-status', reason: `公开导入格式不能保留 ${task.status === 'completed' ? '已完成' : '不会做'} 状态，导入后将成为未完成任务` })
  if (task.attachments?.length) items.push({ entityId: task.id, type: 'attachments', reason: '附件二进制未写入兼容包', details: { count: task.attachments.length, names: task.attachments.map((item) => item.name) } })
  if (task.checkItems.length) items.push({ entityId: task.id, type: 'check-items', reason: '公开 CSV 格式没有 Doit 检查项字段', details: { count: task.checkItems.length, scheduled: task.checkItems.filter((item) => item.dueAt || item.reminderAt).length } })
  if (task.reminders.length) items.push({ entityId: task.id, type: 'reminders', reason: '公开 CSV 导入列不支持任务提醒集合', details: { count: task.reminders.length } })
  if (task.pinned) items.push({ entityId: task.id, type: 'pinned', reason: '公开 CSV 格式不能保留置顶状态' })
  const multiDayAllDay = Boolean(task.allDay && task.localDate
    && allDayExclusiveEndDate(task.localDate, task.dueAt, task.timezone) !== addCalendarDays(task.localDate, 1))
  if (multiDayAllDay || task.startAt && task.dueAt && task.startAt !== task.dueAt) items.push({ entityId: task.id, type: 'scheduled-range', reason: 'CSV DATE 只能保留一个调度时间，完整起止区间仅保留在 ICS' })
  if (task.repeatRule?.mode === 'completion') items.push({ entityId: task.id, type: 'repeat-mode', reason: '公开导入格式不能表达“完成后重复”语义' })
  if (recurrenceStartLost) items.push({ entityId: task.id, type: 'recurrence-start', reason: 'Todoist CSV 的简单重复表达不能保留原起始日期；起始日期与完整规则保留在 ICS', details: { localDate: task.localDate, startAt: task.startAt, dueAt: task.dueAt } })
  if (repeatDegradedReason) items.push({ entityId: task.id, type: 'repeat-rule', reason: repeatDegradedReason, details: { rrule: task.repeatRule?.rrule } })
  for (const occurrence of occurrences) {
    const entityId = `${task.id}:${occurrence.occurrenceKey}`
    if (occurrence.completedAt) items.push({ entityId, type: 'recurrence-completion', reason: '公开导入格式不能保留重复任务单次完成历史', details: { taskId: task.id, occurrenceKey: occurrence.occurrenceKey, completedAt: occurrence.completedAt } })
    if (occurrence.deletedAt) items.push({ entityId, type: 'recurrence-skip', reason: '跳过的单次仅以 ICS EXDATE 保留，Todoist CSV 不包含该例外', details: { taskId: task.id, occurrenceKey: occurrence.occurrenceKey, deletedAt: occurrence.deletedAt } })
    if (occurrence.overrideStartAt || occurrence.overrideDueAt || occurrence.overrideAllDay !== null && occurrence.overrideAllDay !== undefined || occurrence.overrideLocalDate) items.push({ entityId, type: 'recurrence-override', reason: '公开导入格式不能无损保留重复任务的单次移动、缩放或全天状态', details: { taskId: task.id, occurrenceKey: occurrence.occurrenceKey, startAt: occurrence.overrideStartAt, dueAt: occurrence.overrideDueAt, allDay: occurrence.overrideAllDay, localDate: occurrence.overrideLocalDate } })
  }
}

export function orderTaskTree(tasks: TaskDTO[]): TaskDTO[] {
  const ids = new Set(tasks.map((task) => task.id))
  const children = new Map<string | null, TaskDTO[]>()
  for (const task of tasks) {
    const parent = task.parentTaskId && ids.has(task.parentTaskId) ? task.parentTaskId : null
    const bucket = children.get(parent) ?? []
    bucket.push(task); children.set(parent, bucket)
  }
  for (const bucket of children.values()) bucket.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
  const result: TaskDTO[] = []
  const visit = (parent: string | null) => { for (const task of children.get(parent) ?? []) { result.push(task); visit(task.id) } }
  visit(null)
  return result
}

export function chunkTasks(tasks: TaskDTO[], limit: number): Array<{ tasks: TaskDTO[]; promoted: boolean }> {
  const chunks: Array<{ tasks: TaskDTO[]; promoted: boolean }> = []
  let current: TaskDTO[] = []
  const flush = () => { if (current.length) { chunks.push({ tasks: current, promoted: false }); current = [] } }
  for (const tree of splitTrees(tasks)) {
    if (tree.length <= limit) {
      if (current.length && current.length + tree.length > limit) flush()
      current.push(...tree)
      continue
    }
    flush()
    for (let offset = 0; offset < tree.length; offset += limit) {
      const slice = tree.slice(offset, offset + limit)
      chunks.push({ tasks: slice, promoted: offset > 0 && Boolean(slice[0]?.parentTaskId) })
    }
  }
  flush()
  return chunks
}

export function layoutTaskChunk(tasks: TaskDTO[]): Array<{ task: TaskDTO; indent: number; promoted: boolean }> {
  const indentById = new Map<string, number>()
  return tasks.map((task) => {
    const parentIndent = task.parentTaskId ? indentById.get(task.parentTaskId) : undefined
    const promoted = Boolean(task.parentTaskId && parentIndent === undefined)
    const indent = parentIndent === undefined ? 1 : Math.min(4, parentIndent + 1)
    indentById.set(task.id, indent)
    return { task, indent, promoted }
  })
}

function splitTrees(tasks: TaskDTO[]): TaskDTO[][] {
  const result: TaskDTO[][] = []
  let current: TaskDTO[] = []
  const ids = new Set(tasks.map((task) => task.id))
  for (const task of tasks) {
    const isRoot = !task.parentTaskId || !ids.has(task.parentTaskId)
    if (isRoot && current.length) { result.push(current); current = [] }
    current.push(task)
  }
  if (current.length) result.push(current)
  return result
}

export function exportDate(task: TaskDTO, warnings: string[]): { value: string; language: 'en' | 'zh_CN'; degradedReason?: string; recurrenceStartLost?: boolean } {
  if (task.repeatRule) {
    if (!safeIcsRRule(task.repeatRule.rrule)) {
      const degradedReason = '重复规则无效或包含不安全字符，CSV/ICS 均仅保留首次日期'
      warnings.push(`任务 ${task.id} 的${degradedReason}`)
      return { value: staticExportDate(task), language: 'en', degradedReason }
    }
    const rrule = task.repeatRule.rrule.replace(/^RRULE:/i, '').toUpperCase().replace(/;INTERVAL=1(?=;|$)/, '')
    const value = rrule === 'FREQ=DAILY' ? 'every day' : rrule === 'FREQ=WEEKLY' ? 'every week' : rrule === 'FREQ=MONTHLY' ? 'every month' : rrule === 'FREQ=YEARLY' ? 'every year' : null
    if (value) return { value, language: 'en', recurrenceStartLost: Boolean(staticExportDate(task)) }
    const degradedReason = '复杂重复规则无法无损映射，CSV 仅保留首次日期，完整 RRULE 保留在 ICS'
    warnings.push(`任务 ${task.id} 的${degradedReason}`)
    return { value: staticExportDate(task), language: 'en', degradedReason }
  }
  return { value: staticExportDate(task), language: 'en' }
}

function staticExportDate(task: TaskDTO): string {
  if (task.localDate) return task.localDate
  const value = task.dueAt ?? task.startAt
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: task.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(date)
    const part = (type: 'year' | 'month' | 'day' | 'hour' | 'minute') => parts.find((item) => item.type === type)?.value ?? ''
    return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}`
  } catch { return value }
}

function priorityNumber(task: TaskDTO): string {
  return task.priority === 'high' ? '1' : task.priority === 'medium' ? '2' : task.priority === 'low' ? '3' : '4'
}

export function csvRow(input: { type: 'task' | 'section' | 'note'; content: string; description?: string; priority?: string; indent?: number; date?: string; dateLang?: string; timezone?: string; duration?: string; durationUnit?: string }): string[] {
  return [
    input.type,
    safeSpreadsheetText(input.content),
    safeSpreadsheetText(input.description ?? ''),
    input.priority ?? '4',
    String(input.indent ?? 1),
    '',
    '',
    safeSpreadsheetText(input.date ?? ''),
    input.dateLang ?? 'en',
    safeSpreadsheetText(input.timezone ?? ''),
    safeSpreadsheetText(input.duration ?? ''),
    input.durationUnit ?? 'None'
  ]
}

export function escapeCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

export function safeSpreadsheetText(value: string): string {
  return /^(?:[\t\r\n]|\s*[=+\-@])/.test(value) ? `'${value}` : value
}

export function createTagNameMap(tags: ReturnType<DoitDatabase['getTags']>, warnings: string[]): Map<string, string> {
  const result = new Map<string, string>()
  const used = new Map<string, string>()
  for (const tag of tags) {
    const base = sanitizeLabel(tag.name)
    let next = base
    let key = normalizedNameKey(next)
    if (used.has(key) && used.get(key) !== tag.id) {
      const suffix = tag.id.slice(0, 8) || 'tag'
      let counter = 1
      do {
        next = `${base}_${suffix}${counter === 1 ? '' : `_${counter}`}`
        key = normalizedNameKey(next)
        counter += 1
      } while (used.has(key) && used.get(key) !== tag.id)
      warnings.push(`标签“${tag.name}”转义后重名，已映射为 ${next}`)
    }
    used.set(key, tag.id); result.set(tag.id, next)
  }
  return result
}

function normalizedNameKey(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase()
}

function sanitizeLabel(value: string): string {
  return value.trim().replace(/[\s@,;:"'\\/]+/g, '_').replace(/^_+|_+$/g, '') || 'tag'
}

export function sanitizeFileName(value: string): string {
  const cleaned = value.normalize('NFC').trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/[. ]+$/g, '').slice(0, 80) || 'list'
  return isWindowsReservedPathPart(cleaned) ? `_${cleaned}` : cleaned
}

function uniqueName(base: string, id: string, used: Set<string>): string {
  const key = base.normalize('NFC').toLocaleLowerCase()
  if (!used.has(key)) { used.add(key); return base }
  const suffix = id.slice(0, 8) || 'item'
  let index = 1
  while (true) {
    const next = `${base}-${suffix}${index === 1 ? '' : `-${index}`}`
    const nextKey = next.normalize('NFC').toLocaleLowerCase()
    if (!used.has(nextKey)) { used.add(nextKey); return next }
    index += 1
  }
}

export function createIcs(tasks: TaskDTO[], database: Pick<DoitDatabase, 'taskOccurrenceExceptions'>): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Doit//TickTick Compat//ZH-CN', 'CALSCALE:GREGORIAN']
  const stamp = toIcsUtc(new Date())
  for (const task of tasks) {
    const start = task.localDate ?? task.startAt ?? task.dueAt
    if (!start) continue
    lines.push('BEGIN:VEVENT', `UID:${escapeIcs(`doit-${task.id}@local`)}`, `DTSTAMP:${stamp}`, `SUMMARY:${escapeIcs(task.title)}`)
    if (task.allDay || task.localDate) {
      const date = (task.localDate ?? start).slice(0, 10).replace(/-/g, '')
      lines.push(`DTSTART;VALUE=DATE:${date}`)
      const exclusiveEnd = task.localDate
        ? allDayExclusiveEndDate(task.localDate, task.dueAt, task.timezone).replace(/-/g, '')
        : addIcsDay(date)
      lines.push(`DTEND;VALUE=DATE:${exclusiveEnd}`)
    } else {
      const zone = validTimeZone(task.timezone) ? task.timezone : null
      lines.push(zone
        ? `DTSTART;TZID=${zone}:${toIcsZoned(new Date(task.startAt ?? start), zone)}`
        : `DTSTART:${toIcsUtc(new Date(task.startAt ?? start))}`)
      if (task.dueAt) lines.push(zone
        ? `DTEND;TZID=${zone}:${toIcsZoned(new Date(task.dueAt), zone)}`
        : `DTEND:${toIcsUtc(new Date(task.dueAt))}`)
    }
    if (task.descriptionText) lines.push(`DESCRIPTION:${escapeIcs(task.descriptionText)}`)
    if (task.repeatRule?.rrule) {
      const rule = safeIcsRRule(task.repeatRule.rrule)
      if (rule) {
        lines.push(`RRULE:${rule}`)
        for (const exception of database.taskOccurrenceExceptions(task.id).filter((item) => item.deletedAt)) {
          if (task.allDay || task.localDate) lines.push(`EXDATE;VALUE=DATE:${dateKeyInTimeZone(new Date(exception.occurrenceKey), task.timezone).replace(/-/g, '')}`)
          else if (validTimeZone(task.timezone)) lines.push(`EXDATE;TZID=${task.timezone}:${toIcsZoned(new Date(exception.occurrenceKey), task.timezone)}`)
          else lines.push(`EXDATE:${toIcsUtc(new Date(exception.occurrenceKey))}`)
        }
      }
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.flatMap(foldIcsLine).join('\r\n') + '\r\n'
}

function safeIcsRRule(value: string): string | null {
  const normalized = value.replace(/^RRULE:/i, '')
  if (!normalized || /[\x00-\x1f\x7f]/.test(normalized)) return null
  try { rrulestr(normalized); return normalized }
  catch { return null }
}

function escapeIcs(value: string): string { return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;') }
function toIcsUtc(date: Date): string { return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z') }
function toIcsZoned(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}${value('month')}${value('day')}T${value('hour')}${value('minute')}${value('second')}`
}
function validTimeZone(timeZone: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone }).format(); return /^[A-Za-z0-9_+\-/]+$/.test(timeZone) }
  catch { return false }
}
export function addIcsDay(value: string): string {
  if (!/^\d{8}$/.test(value)) throw new Error('Invalid compact date')
  const date = new Date(Number(value.slice(0, 4)), Number(value.slice(4, 6)) - 1, Number(value.slice(6, 8)), 12)
  date.setDate(date.getDate() + 1)
  return localDateKey(date).replace(/-/g, '')
}
export function foldIcsLine(line: string): string[] {
  const parts: string[] = []
  let payload = ''
  let first = true
  for (const character of line) {
    const limit = first ? 75 : 74
    if (payload && Buffer.byteLength(payload, 'utf8') + Buffer.byteLength(character, 'utf8') > limit) {
      parts.push(first ? payload : ` ${payload}`)
      first = false
      payload = character
    } else payload += character
  }
  if (payload || !parts.length) parts.push(first ? payload : ` ${payload}`)
  return parts
}
function localDateKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
function sha256(value: Buffer): string { return createHash('sha256').update(value).digest('hex') }

function writeZipAtomically(destination: string, files: ExportFile[], manifest: CompatManifest): void {
  const temporary = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.tmp`)
  const previous = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.previous`)
  const zip = new AdmZip()
  for (const file of files) zip.addFile(file.path, file.data)
  let movedPrevious = false
  let committed = false
  try {
    zip.writeZip(temporary)
    const descriptor = openSync(temporary, 'r'); try { fsyncSync(descriptor) } finally { closeSync(descriptor) }
    validateCompatArchiveFile(temporary, manifest)
    if (existsSync(destination)) {
      renameSync(destination, previous)
      movedPrevious = true
    }
    try {
      renameSync(temporary, destination)
      committed = true
      fsyncDirectory(dirname(destination))
    } catch (error) {
      if (movedPrevious && !existsSync(destination) && existsSync(previous)) renameSync(previous, destination)
      throw error
    }
  } finally {
    rmSync(temporary, { force: true })
    if (committed) rmSync(previous, { force: true })
  }
}

export function validateCompatArchiveFile(source: string, expected: CompatManifest): void {
  if (expected.format !== 'doit-ticktick-compat' || expected.version !== 1 || !Array.isArray(expected.files)) throw new Error('兼容包清单无效')
  const zip = new AdmZip(source)
  const entries = zip.getEntries().filter((entry) => !entry.isDirectory)
  const names = new Set(entries.map((entry) => entry.entryName))
  if (names.size !== entries.length || names.size !== expected.files.length + 1 || !names.has('manifest.json')) throw new Error('兼容包文件清单不一致')
  const declared = new Set(expected.files.map((file) => file.path))
  if (declared.size !== expected.files.length || [...declared].some((path) => !names.has(path))) throw new Error('兼容包声明包含重复或缺失文件')
  const manifestEntry = zip.getEntry('manifest.json')
  if (!manifestEntry || manifestEntry.isDirectory || manifestEntry.header.size > 5 * 1024 * 1024) throw new Error('兼容包 manifest.json 无效')
  let actual: CompatManifest
  try { actual = JSON.parse(manifestEntry.getData().toString('utf8')) as CompatManifest }
  catch { throw new Error('兼容包 manifest.json 无法解析') }
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('兼容包 manifest.json 校验失败')
  for (const file of expected.files) {
    if (!Number.isSafeInteger(file.size) || file.size < 0 || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('兼容包文件元数据无效')
    const entry = zip.getEntry(file.path)
    if (!entry || entry.isDirectory || entry.header.size !== file.size) throw new Error(`兼容包文件 ${file.path} 大小不一致`)
    const data = entry.getData()
    if (data.byteLength !== file.size || sha256(data) !== file.sha256) throw new Error(`兼容包文件 ${file.path} 校验失败`)
  }
}

function fsyncDirectory(directory: string): void {
  try { const descriptor = openSync(directory, 'r'); try { fsyncSync(descriptor) } finally { closeSync(descriptor) } }
  catch { /* Windows may reject directory fsync. */ }
}
