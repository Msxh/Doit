import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import rrule from 'rrule'
import type {
  CalendarItemDTO,
  CreateListInput,
  CreateNoteInput,
  CreateTaskInput,
  FolderDTO,
  ListDTO,
  ListContentType,
  ListViewType,
  NoteDTO,
  NotePatchInput,
  Priority,
  ReminderDTO,
  RepeatRuleDTO,
  SearchQuery,
  SearchResultDTO,
  SettingsDTO,
  SubtaskDTO,
  TagDTO,
  TaskDTO,
  TaskPatchInput,
  TaskQuery,
  SmartVisibility,
  UpdateListInput,
  UpdateTaskOccurrenceInput
} from '../src/shared/types'
import { EMPTY_DOCUMENT } from '../src/shared/types'
import { isCustomListIcon, normalizeListIcon } from '../src/shared/listIcons'
import { AppException } from './errors'

const { rrulestr } = rrule

type Sqlite = Database.Database
type Row = Record<string, unknown>

interface ReminderCandidate {
  reminderId: string
  taskId: string
  title: string
  dueAt: string | null
  offsetMinutes: number | null
  triggerAt: string | null
  snoozedUntil: string | null
  firedAt: string | null
}

const DEFAULT_SETTINGS: SettingsDTO = {
  theme: 'system',
  globalShortcut: 'CommandOrControl+Shift+A',
  launchAtLogin: false,
  notificationsEnabled: true,
  defaultListId: 'inbox',
  weekStartsOn: 1
}

export class DoitDatabase {
  private db: Sqlite

  constructor(public readonly filePath: string) {
    mkdirSync(dirname(filePath), { recursive: true })
    this.db = new Database(filePath)
    try { this.initialize() } catch (error) { this.db.close(); throw error }
  }

  private initialize(): void {
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.db.pragma('busy_timeout = 5000')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS folders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        position REAL NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS lists (
        id TEXT PRIMARY KEY,
        folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#3974F6',
        icon TEXT NOT NULL DEFAULT 'list',
        system INTEGER NOT NULL DEFAULT 0,
        position REAL NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        description_json TEXT NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}',
        description_text TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','deleted')),
        priority TEXT NOT NULL DEFAULT 'none' CHECK(priority IN ('none','low','medium','high')),
        pinned INTEGER NOT NULL DEFAULT 0,
        start_at TEXT,
        due_at TEXT,
        all_day INTEGER NOT NULL DEFAULT 0,
        local_date TEXT,
        timezone TEXT NOT NULL,
        repeat_rule TEXT,
        position REAL NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_list_status ON tasks(list_id, status, position);
      CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(status, due_at);

      CREATE TABLE IF NOT EXISTS subtasks (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        position REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        content_json TEXT NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}',
        content_text TEXT NOT NULL DEFAULT '',
        pinned INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','deleted')),
        position REAL NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_notes_list_status ON notes(list_id, status, position);

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        color TEXT NOT NULL DEFAULT '#64748B',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS task_tags (
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY(task_id, tag_id)
      );

      CREATE TABLE IF NOT EXISTS note_tags (
        note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY(note_id, tag_id)
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        offset_minutes INTEGER,
        trigger_at TEXT,
        snoozed_until TEXT,
        fired_at TEXT,
        CHECK(offset_minutes IS NOT NULL OR trigger_at IS NOT NULL)
      );

      CREATE TABLE IF NOT EXISTS task_occurrences (
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        occurrence_key TEXT NOT NULL,
        override_start_at TEXT,
        override_due_at TEXT,
        completed_at TEXT,
        deleted_at TEXT,
        PRIMARY KEY(task_id, occurrence_key)
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS task_fts USING fts5(id UNINDEXED, title, content, tokenize='unicode61');
      CREATE VIRTUAL TABLE IF NOT EXISTS note_fts USING fts5(id UNINDEXED, title, content, tokenize='unicode61');
    `)

    const now = new Date().toISOString()
    this.db.prepare(`
      INSERT OR IGNORE INTO lists (id, folder_id, name, color, icon, system, position, created_at)
      VALUES ('inbox', NULL, '收集箱', '#3974F6', 'inbox', 1, 0, ?)
    `).run(now)
    this.db.prepare('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (1, ?)').run(now)

    this.migrate()

    const insertSetting = this.db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)')
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(key, JSON.stringify(value))
  }

  private migrate(): void {
    if (this.schemaVersion() >= 2) return
    this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE lists ADD COLUMN view_type TEXT NOT NULL DEFAULT 'list';
        ALTER TABLE lists ADD COLUMN content_type TEXT NOT NULL DEFAULT 'mixed';
        ALTER TABLE lists ADD COLUMN smart_visibility TEXT NOT NULL DEFAULT 'all';
      `)
      this.db.exec(`
        UPDATE lists
        SET view_type = 'list',
            smart_visibility = 'all',
            content_type = CASE
              WHEN system = 1 THEN 'mixed'
              WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.list_id = lists.id)
               AND EXISTS (SELECT 1 FROM notes n WHERE n.list_id = lists.id) THEN 'mixed'
              WHEN EXISTS (SELECT 1 FROM notes n WHERE n.list_id = lists.id) THEN 'note'
              ELSE 'task'
            END
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (2, ?)').run(new Date().toISOString())
    })()
  }

  integrityCheck(): boolean {
    return this.db.pragma('integrity_check', { simple: true }) === 'ok'
  }

  schemaVersion(): number {
    const row = this.db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number | null }
    return row.version ?? 1
  }

  async backupTo(destination: string): Promise<void> {
    await this.db.backup(destination)
  }

  close(): void {
    this.db.close()
  }

  getLists(): { folders: FolderDTO[]; lists: ListDTO[] } {
    const folders = this.db.prepare('SELECT id, name, position FROM folders ORDER BY position').all() as FolderDTO[]
    const rows = this.db.prepare(`
      SELECT l.id, l.folder_id, l.name, l.color, l.icon, l.system, l.position,
             l.view_type, l.content_type, l.smart_visibility,
             CASE l.content_type
               WHEN 'task' THEN (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
               WHEN 'note' THEN (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
               ELSE (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                  + (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
             END AS item_count
      FROM lists l ORDER BY l.position
    `).all() as Row[]
    return {
      folders,
      lists: rows.map(hydrateList)
    }
  }

  createList(input: CreateListInput): ListDTO {
    const config = { ...input, name: input.name.trim() }
    this.validateListConfiguration(config, false)
    const id = randomUUID()
    const position = Date.now()
    this.db.prepare(`
      INSERT INTO lists(id, folder_id, name, color, icon, system, position, created_at, view_type, content_type, smart_visibility)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `).run(id, config.folderId, config.name, config.color, config.icon, position, new Date().toISOString(), config.viewType, config.contentType, config.smartVisibility)
    return this.getList(id)
  }

  updateList(id: string, patch: UpdateListInput): ListDTO {
    const current = this.getList(id)
    if (current.system) throw new AppException('VALIDATION_ERROR', '系统清单不能编辑')
    const next = {
      name: patch.name?.trim() ?? current.name,
      folderId: patch.folderId === undefined ? current.folderId : patch.folderId,
      color: patch.color ?? current.color,
      icon: patch.icon ?? normalizeListIcon(current.icon),
      viewType: patch.viewType ?? current.viewType,
      contentType: patch.contentType ?? current.contentType,
      smartVisibility: patch.smartVisibility ?? current.smartVisibility
    }
    this.validateListConfiguration(next, current.contentType === 'mixed' && next.contentType === 'mixed')
    if (next.contentType !== current.contentType) this.assertListCanChangeType(id, next.contentType)
    this.db.prepare(`
      UPDATE lists
      SET name = ?, folder_id = ?, color = ?, icon = ?, view_type = ?, content_type = ?, smart_visibility = ?
      WHERE id = ?
    `).run(next.name, next.folderId, next.color, next.icon, next.viewType, next.contentType, next.smartVisibility, id)
    return this.getList(id)
  }

  private getList(id: string): ListDTO {
    const row = this.db.prepare(`
      SELECT l.id, l.folder_id, l.name, l.color, l.icon, l.system, l.position,
             l.view_type, l.content_type, l.smart_visibility,
             CASE l.content_type
               WHEN 'task' THEN (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
               WHEN 'note' THEN (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
               ELSE (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                  + (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
             END AS item_count
      FROM lists l WHERE l.id = ?
    `).get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '清单不存在')
    return hydrateList(row)
  }

  private validateListConfiguration(config: {
    name: string
    folderId: string | null
    color: string
    icon: unknown
    viewType: ListViewType
    contentType: ListContentType
    smartVisibility: SmartVisibility
  }, allowMixed: boolean): void {
    if (!config.name) throw new AppException('VALIDATION_ERROR', '清单名称不能为空')
    if (!/^#[0-9A-Fa-f]{6}$/.test(config.color)) throw new AppException('VALIDATION_ERROR', '清单颜色格式不正确')
    if (!isCustomListIcon(config.icon)) throw new AppException('VALIDATION_ERROR', '清单图标不受支持')
    if (config.folderId && !this.db.prepare('SELECT 1 FROM folders WHERE id = ?').get(config.folderId)) throw new AppException('NOT_FOUND', '文件夹不存在')
    if (config.contentType === 'mixed' && !allowMixed) throw new AppException('VALIDATION_ERROR', '不能新建混合清单')
    if (config.contentType !== 'task' && config.viewType !== 'list') throw new AppException('VALIDATION_ERROR', '笔记或兼容清单只能使用列表视图')
    if (config.contentType === 'note' && config.smartVisibility !== 'all') throw new AppException('VALIDATION_ERROR', '笔记清单不能设置智能视图范围')
  }

  private assertListCanChangeType(id: string, contentType: ListContentType): void {
    if (contentType === 'task' && this.db.prepare('SELECT 1 FROM notes WHERE list_id = ? LIMIT 1').get(id)) {
      throw new AppException('VALIDATION_ERROR', '清单仍包含笔记，请先恢复并移动回收站内容，或清空回收站')
    }
    if (contentType === 'note' && this.db.prepare('SELECT 1 FROM tasks WHERE list_id = ? LIMIT 1').get(id)) {
      throw new AppException('VALIDATION_ERROR', '清单仍包含任务，请先恢复并移动回收站内容，或清空回收站')
    }
  }

  private assertListAccepts(id: string, kind: 'task' | 'note'): void {
    const row = this.db.prepare('SELECT content_type FROM lists WHERE id = ?').get(id) as { content_type: ListContentType } | undefined
    if (!row) throw new AppException('NOT_FOUND', '清单不存在')
    if (row.content_type !== 'mixed' && row.content_type !== kind) throw new AppException('VALIDATION_ERROR', kind === 'task' ? '目标清单仅允许笔记' : '目标清单仅允许任务')
  }

  createFolder(name: string): FolderDTO {
    const folder = { id: randomUUID(), name: name.trim(), position: Date.now() }
    this.db.prepare('INSERT INTO folders(id, name, position, created_at) VALUES (?, ?, ?, ?)')
      .run(folder.id, folder.name, folder.position, new Date().toISOString())
    return folder
  }

  removeList(id: string): void {
    const row = this.db.prepare('SELECT system FROM lists WHERE id = ?').get(id) as { system: number } | undefined
    if (!row) throw new AppException('NOT_FOUND', '清单不存在')
    if (row.system) throw new AppException('VALIDATION_ERROR', '系统清单不能删除')
    this.db.transaction(() => {
      this.db.prepare(`UPDATE tasks SET list_id = 'inbox', revision = revision + 1, updated_at = ? WHERE list_id = ?`).run(new Date().toISOString(), id)
      this.db.prepare(`UPDATE notes SET list_id = 'inbox', revision = revision + 1, updated_at = ? WHERE list_id = ?`).run(new Date().toISOString(), id)
      this.db.prepare('DELETE FROM lists WHERE id = ?').run(id)
    })()
  }

  getTags(): TagDTO[] {
    return this.db.prepare('SELECT id, name, color FROM tags ORDER BY name COLLATE NOCASE').all() as TagDTO[]
  }

  createTag(name: string, color = '#64748B'): TagDTO {
    const tag = { id: randomUUID(), name: name.trim(), color }
    try {
      this.db.prepare('INSERT INTO tags(id, name, color, created_at) VALUES (?, ?, ?, ?)')
        .run(tag.id, tag.name, tag.color, new Date().toISOString())
      return tag
    } catch {
      const existing = this.db.prepare('SELECT id, name, color FROM tags WHERE name = ? COLLATE NOCASE').get(tag.name) as TagDTO | undefined
      if (existing) return existing
      throw new AppException('DATABASE_ERROR', '标签创建失败')
    }
  }

  listTasks(query: TaskQuery = {}): TaskDTO[] {
    const where: string[] = []
    const params: unknown[] = []
    const view = query.view ?? 'all'
    const includeCompleted = query.includeCompleted === true && view !== 'completed' && view !== 'trash'

    if (view === 'completed') where.push(`t.status = 'completed'`)
    else if (view === 'trash') where.push(`t.status = 'deleted'`)
    else if (includeCompleted) where.push(`t.status IN ('active', 'completed')`)
    else where.push(`t.status = 'active'`)

    if (view === 'inbox') where.push(`t.list_id = 'inbox'`)
    if (view === 'today') where.push(`COALESCE(t.local_date, date(t.due_at, 'localtime'), date(t.start_at, 'localtime')) <= date('now', 'localtime')`)
    if (view === 'next7') where.push(`COALESCE(t.local_date, date(t.due_at, 'localtime'), date(t.start_at, 'localtime')) BETWEEN date('now', 'localtime') AND date('now', '+7 days', 'localtime')`)
    if (!query.listId && ['all', 'today', 'next7', 'quadrant'].includes(view)) {
      where.push(`EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.smart_visibility = 'all')`)
    }
    if (query.listId) { where.push('t.list_id = ?'); params.push(query.listId) }
    if (query.tagId) { where.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = ?)'); params.push(query.tagId) }
    if (query.search?.trim()) { where.push('(t.title LIKE ? OR t.description_text LIKE ?)'); params.push(`%${query.search.trim()}%`, `%${query.search.trim()}%`) }

    const order = sortClause(query.sort ?? 'manual')
    const ordered = includeCompleted
      ? `CASE WHEN t.status = 'active' THEN 0 ELSE 1 END,
         CASE WHEN t.status = 'completed' THEN t.completed_at END DESC,
         CASE WHEN t.status = 'completed' THEN t.updated_at END DESC,
         CASE WHEN t.status = 'completed' THEN t.id END ASC,
         t.pinned DESC, ${order}`
      : `t.pinned DESC, ${order}`
    const limit = Math.min(Math.max(query.limit ?? 1000, 1), 10000)
    const offset = Math.max(query.offset ?? 0, 0)
    const rows = this.db.prepare(`SELECT t.* FROM tasks t WHERE ${where.join(' AND ')} ORDER BY ${ordered} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset) as Row[]
    return rows.map((row) => this.hydrateTask(row))
  }

  getTask(id: string): TaskDTO {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '任务不存在')
    return this.hydrateTask(row)
  }

  createTask(input: CreateTaskInput): TaskDTO {
    const id = randomUUID()
    const now = new Date().toISOString()
    const timezone = input.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    const listId = input.listId ?? 'inbox'
    this.assertListAccepts(listId, 'task')
    this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO tasks(id, list_id, title, description_json, description_text, priority, start_at, due_at, all_day, local_date, timezone, repeat_rule, position, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        listId,
        input.title.trim(),
        JSON.stringify(input.description ?? EMPTY_DOCUMENT),
        input.descriptionText ?? '',
        input.priority ?? 'none',
        input.startAt ?? null,
        input.dueAt ?? null,
        input.allDay ? 1 : 0,
        input.localDate ?? null,
        timezone,
        input.repeatRule ? JSON.stringify(input.repeatRule) : null,
        Date.now(),
        now,
        now
      )
      this.replaceTaskRelations(id, input.tags, input.subtasks, input.reminders)
      this.syncTaskFts(id, input.title.trim(), input.descriptionText ?? '')
    })()
    return this.getTask(id)
  }

  updateTask(id: string, patch: TaskPatchInput, expectedRevision: number): TaskDTO {
    const current = this.db.prepare('SELECT revision FROM tasks WHERE id = ?').get(id) as { revision: number } | undefined
    if (!current) throw new AppException('NOT_FOUND', '任务不存在')
    if (current.revision !== expectedRevision) throw new AppException('CONFLICT', '任务已在其他操作中更新，请重试')
    if (patch.listId !== undefined) this.assertListAccepts(patch.listId, 'task')

    this.db.transaction(() => {
      const values: unknown[] = []
      const fields: string[] = []
      const fieldMap: Array<[keyof TaskPatchInput, string, (value: unknown) => unknown]> = [
        ['title', 'title', (value) => String(value).trim()],
        ['listId', 'list_id', String],
        ['description', 'description_json', JSON.stringify],
        ['descriptionText', 'description_text', String],
        ['priority', 'priority', String],
        ['pinned', 'pinned', (value) => value ? 1 : 0],
        ['startAt', 'start_at', identity],
        ['dueAt', 'due_at', identity],
        ['allDay', 'all_day', (value) => value ? 1 : 0],
        ['localDate', 'local_date', identity],
        ['timezone', 'timezone', String],
        ['repeatRule', 'repeat_rule', (value) => value ? JSON.stringify(value) : null],
        ['position', 'position', Number]
      ]
      for (const [key, column, transform] of fieldMap) {
        if (patch[key] !== undefined) { fields.push(`${column} = ?`); values.push(transform(patch[key])) }
      }
      if (fields.length) {
        fields.push('revision = revision + 1', 'updated_at = ?')
        values.push(new Date().toISOString(), id, expectedRevision)
        const result = this.db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND revision = ?`).run(...values)
        if (!result.changes) throw new AppException('CONFLICT', '任务更新冲突')
      } else if (patch.tags !== undefined || patch.subtasks !== undefined || patch.reminders !== undefined) {
        const result = this.db.prepare('UPDATE tasks SET revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?')
          .run(new Date().toISOString(), id, expectedRevision)
        if (!result.changes) throw new AppException('CONFLICT', '任务更新冲突')
      }
      this.replaceTaskRelations(id, patch.tags, patch.subtasks, patch.reminders)
      const task = this.db.prepare('SELECT title, description_text FROM tasks WHERE id = ?').get(id) as { title: string; description_text: string }
      this.syncTaskFts(id, task.title, task.description_text)
    })()
    return this.getTask(id)
  }

  completeTask(id: string, occurrenceKey?: string | null): TaskDTO {
    const task = this.getTask(id)
    const now = new Date().toISOString()
    if (task.repeatRule) {
      const key = occurrenceKey ?? task.startAt ?? task.dueAt ?? now
      this.db.transaction(() => {
        this.db.prepare(`
          INSERT INTO task_occurrences(task_id, occurrence_key, completed_at)
          VALUES (?, ?, ?) ON CONFLICT(task_id, occurrence_key) DO UPDATE SET completed_at = excluded.completed_at
        `).run(id, key, now)
        const anchor = new Date(task.startAt ?? task.dueAt ?? now)
        const next = this.nextOccurrence(task.repeatRule!, task.repeatRule!.mode === 'completion' ? new Date(now) : anchor)
        if (!next) {
          this.db.prepare(`UPDATE tasks SET status = 'completed', completed_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, now, id)
        } else {
          const duration = task.startAt && task.dueAt ? new Date(task.dueAt).getTime() - new Date(task.startAt).getTime() : 0
          const nextStart = task.startAt ? next.toISOString() : null
          const nextDue = task.dueAt ? new Date(next.getTime() + duration).toISOString() : next.toISOString()
          this.db.prepare(`UPDATE tasks SET start_at = ?, due_at = ?, local_date = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`)
            .run(nextStart, nextDue, now, id)
          this.db.prepare('UPDATE reminders SET fired_at = NULL, snoozed_until = NULL WHERE task_id = ?').run(id)
        }
      })()
    } else {
      this.db.prepare(`UPDATE tasks SET status = 'completed', completed_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, now, id)
    }
    return this.getTask(id)
  }

  removeTask(id: string): void {
    const now = new Date().toISOString()
    const result = this.db.prepare(`UPDATE tasks SET status = 'deleted', deleted_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, now, id)
    if (!result.changes) throw new AppException('NOT_FOUND', '任务不存在')
  }

  restoreTask(id: string): TaskDTO {
    const current = this.db.prepare('SELECT list_id FROM tasks WHERE id = ?').get(id) as { list_id: string } | undefined
    if (!current) throw new AppException('NOT_FOUND', '任务不存在')
    this.assertListAccepts(current.list_id, 'task')
    const now = new Date().toISOString()
    const result = this.db.prepare(`UPDATE tasks SET status = 'active', deleted_at = NULL, completed_at = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, id)
    if (!result.changes) throw new AppException('NOT_FOUND', '任务不存在')
    return this.getTask(id)
  }

  listNotes(listId?: string, status: 'active' | 'deleted' = 'active'): NoteDTO[] {
    const rows = listId
      ? this.db.prepare(`SELECT * FROM notes WHERE status = ? AND list_id = ? ORDER BY pinned DESC, position`).all(status, listId)
      : this.db.prepare(`SELECT * FROM notes WHERE status = ? ORDER BY pinned DESC, position`).all(status)
    return (rows as Row[]).map((row) => this.hydrateNote(row))
  }

  getNote(id: string): NoteDTO {
    const row = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '笔记不存在')
    return this.hydrateNote(row)
  }

  createNote(input: CreateNoteInput): NoteDTO {
    const id = randomUUID()
    const now = new Date().toISOString()
    const listId = input.listId ?? 'inbox'
    this.assertListAccepts(listId, 'note')
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO notes(id, list_id, title, content_json, content_text, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, listId, input.title.trim(), JSON.stringify(input.content ?? EMPTY_DOCUMENT), input.contentText ?? '', Date.now(), now, now)
      this.replaceNoteTags(id, input.tags)
      this.syncNoteFts(id, input.title.trim(), input.contentText ?? '')
    })()
    return this.getNote(id)
  }

  updateNote(id: string, patch: NotePatchInput, expectedRevision: number): NoteDTO {
    const current = this.db.prepare('SELECT revision FROM notes WHERE id = ?').get(id) as { revision: number } | undefined
    if (!current) throw new AppException('NOT_FOUND', '笔记不存在')
    if (current.revision !== expectedRevision) throw new AppException('CONFLICT', '笔记已更新，请重试')
    if (patch.listId !== undefined) this.assertListAccepts(patch.listId, 'note')
    this.db.transaction(() => {
      const fields: string[] = []
      const values: unknown[] = []
      const add = (condition: boolean, sql: string, value: unknown) => { if (condition) { fields.push(sql); values.push(value) } }
      add(patch.title !== undefined, 'title = ?', patch.title?.trim())
      add(patch.listId !== undefined, 'list_id = ?', patch.listId)
      add(patch.content !== undefined, 'content_json = ?', patch.content ? JSON.stringify(patch.content) : null)
      add(patch.contentText !== undefined, 'content_text = ?', patch.contentText)
      add(patch.pinned !== undefined, 'pinned = ?', patch.pinned ? 1 : 0)
      add(patch.position !== undefined, 'position = ?', patch.position)
      if (fields.length) {
        fields.push('revision = revision + 1', 'updated_at = ?')
        values.push(new Date().toISOString(), id, expectedRevision)
        this.db.prepare(`UPDATE notes SET ${fields.join(', ')} WHERE id = ? AND revision = ?`).run(...values)
      } else if (patch.tags !== undefined) {
        const result = this.db.prepare('UPDATE notes SET revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?')
          .run(new Date().toISOString(), id, expectedRevision)
        if (!result.changes) throw new AppException('CONFLICT', '笔记更新冲突')
      }
      this.replaceNoteTags(id, patch.tags)
      const note = this.db.prepare('SELECT title, content_text FROM notes WHERE id = ?').get(id) as { title: string; content_text: string }
      this.syncNoteFts(id, note.title, note.content_text)
    })()
    return this.getNote(id)
  }

  removeNote(id: string): void {
    const now = new Date().toISOString()
    const result = this.db.prepare(`UPDATE notes SET status = 'deleted', deleted_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, now, id)
    if (!result.changes) throw new AppException('NOT_FOUND', '笔记不存在')
  }

  restoreNote(id: string): NoteDTO {
    const current = this.db.prepare('SELECT list_id FROM notes WHERE id = ?').get(id) as { list_id: string } | undefined
    if (!current) throw new AppException('NOT_FOUND', '笔记不存在')
    this.assertListAccepts(current.list_id, 'note')
    const result = this.db.prepare(`UPDATE notes SET status = 'active', deleted_at = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), id)
    if (!result.changes) throw new AppException('NOT_FOUND', '笔记不存在')
    return this.getNote(id)
  }

  emptyTrash(): void {
    this.db.transaction(() => {
      const taskIds = this.db.prepare(`SELECT id FROM tasks WHERE status = 'deleted'`).all() as Array<{ id: string }>
      const noteIds = this.db.prepare(`SELECT id FROM notes WHERE status = 'deleted'`).all() as Array<{ id: string }>
      const deleteTaskFts = this.db.prepare('DELETE FROM task_fts WHERE id = ?')
      const deleteNoteFts = this.db.prepare('DELETE FROM note_fts WHERE id = ?')
      for (const { id } of taskIds) deleteTaskFts.run(id)
      for (const { id } of noteIds) deleteNoteFts.run(id)
      this.db.prepare(`DELETE FROM tasks WHERE status = 'deleted'`).run()
      this.db.prepare(`DELETE FROM notes WHERE status = 'deleted'`).run()
    })()
  }

  search(query: SearchQuery): SearchResultDTO {
    const text = query.text?.trim() ?? ''
    if (query.kind === 'list') {
      if (!text) return { tasks: [], lists: [] }
      const rows = this.db.prepare(`
        SELECT l.id, l.folder_id, l.name, l.color, l.icon, l.system, l.position,
               l.view_type, l.content_type, l.smart_visibility,
               CASE l.content_type
                 WHEN 'task' THEN (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                 WHEN 'note' THEN (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
                 ELSE (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                    + (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
               END AS item_count
        FROM lists l
        WHERE l.name LIKE ? COLLATE NOCASE
        ORDER BY l.system DESC, l.position
        LIMIT 100
      `).all(`%${text}%`) as Row[]
      return {
        tasks: [],
        lists: rows.map(hydrateList)
      }
    }

    const hasFilter = Boolean(query.listId || query.tagId || query.date || query.priority !== undefined || query.status)
    if (!text && !hasFilter) return { tasks: [], lists: [] }

    const buildPredicates = (textPredicate?: { sql: string; params: unknown[] }) => {
      const where: string[] = []
      const params: unknown[] = []
      if (textPredicate) { where.push(textPredicate.sql); params.push(...textPredicate.params) }

      if (query.status === 'all') where.push(`t.status IN ('active', 'completed')`)
      else if (query.status === 'completed') where.push(`t.status = 'completed'`)
      else where.push(`t.status = 'active'`)

      if (query.listId) { where.push('t.list_id = ?'); params.push(query.listId) }
      if (query.tagId) { where.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = ?)'); params.push(query.tagId) }
      if (query.priority !== undefined) { where.push('t.priority = ?'); params.push(query.priority) }

      const localDate = `COALESCE(t.local_date, date(t.due_at, 'localtime'), date(t.start_at, 'localtime'))`
      if (query.date === 'overdue') where.push(`${localDate} < date('now', 'localtime')`)
      if (query.date === 'today') where.push(`${localDate} = date('now', 'localtime')`)
      if (query.date === 'tomorrow') where.push(`${localDate} = date('now', '+1 day', 'localtime')`)
      if (query.date === 'next7') where.push(`${localDate} BETWEEN date('now', 'localtime') AND date('now', '+7 days', 'localtime')`)
      if (query.date === 'no-date') where.push('t.local_date IS NULL AND t.due_at IS NULL AND t.start_at IS NULL')
      return { where, params }
    }

    const selectTasks = (join: string, textPredicate?: { sql: string; params: unknown[] }) => {
      const { where, params } = buildPredicates(textPredicate)
      return this.db.prepare(`
        SELECT t.* FROM tasks t ${join}
        WHERE ${where.join(' AND ')}
        ORDER BY t.pinned DESC, t.updated_at DESC
        LIMIT 100
      `).all(...params) as Row[]
    }

    let rows: Row[]
    if (!text) rows = selectTasks('')
    else {
      try {
        const match = text.split(/\s+/).map((part) => `"${part.replaceAll('"', '""')}"*`).join(' AND ')
        rows = selectTasks('JOIN task_fts ON task_fts.id = t.id', { sql: 'task_fts MATCH ?', params: [match] })
      } catch {
        const pattern = `%${text}%`
        rows = selectTasks('', { sql: '(t.title LIKE ? OR t.description_text LIKE ?)', params: [pattern, pattern] })
      }
    }
    return { tasks: rows.map((row) => this.hydrateTask(row)), lists: [] }
  }

  calendarRange(startIso: string, endIso: string): CalendarItemDTO[] {
    const rangeStart = new Date(startIso)
    const rangeEnd = new Date(endIso)
    const rows = this.db.prepare(`
      SELECT t.*, l.color AS list_color FROM tasks t
      JOIN lists l ON l.id = t.list_id
      WHERE t.status = 'active' AND l.smart_visibility = 'all' AND (
        t.repeat_rule IS NOT NULL
        OR (t.start_at IS NOT NULL AND t.due_at IS NOT NULL AND t.start_at < ? AND t.due_at > ?)
        OR (t.start_at IS NOT NULL AND t.due_at IS NULL AND t.start_at >= ? AND t.start_at < ?)
        OR (t.start_at IS NULL AND t.due_at IS NOT NULL AND t.due_at >= ? AND t.due_at < ?)
        OR (t.local_date IS NOT NULL AND t.local_date >= date(?) AND t.local_date < date(?))
      )
    `).all(endIso, startIso, startIso, endIso, startIso, endIso, startIso, endIso) as Row[]
    const items: CalendarItemDTO[] = []
    for (const row of rows) {
      const task = this.hydrateTask(row)
      const listColor = String(row.list_color ?? '#3974F6')
      const baseStart = task.startAt ?? task.dueAt
      if (!baseStart && !task.localDate) continue
      if (!task.repeatRule) {
        items.push({ id: task.id, taskId: task.id, occurrenceKey: null, title: task.title, start: task.localDate ?? baseStart!, end: task.dueAt, allDay: task.allDay, priority: task.priority, completed: false, listColor })
        continue
      }
      const anchor = new Date(baseStart ?? `${task.localDate}T00:00:00`)
      const duration = task.startAt && task.dueAt ? new Date(task.dueAt).getTime() - new Date(task.startAt).getTime() : 0
      let dates: Date[] = []
      try { dates = rrulestr(task.repeatRule.rrule, { dtstart: anchor }).between(rangeStart, rangeEnd, true) } catch { dates = [anchor] }
      const seenOccurrenceKeys = new Set<string>()
      for (const date of dates) {
        const key = date.toISOString()
        seenOccurrenceKeys.add(key)
        const occurrence = this.db.prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_key = ?').get(task.id, key) as Row | undefined
        if (occurrence?.deleted_at) continue
        const itemStart = nullableString(occurrence?.override_start_at) ?? date.toISOString()
        const itemEnd = nullableString(occurrence?.override_due_at) ?? (duration ? new Date(date.getTime() + duration).toISOString() : task.dueAt ? date.toISOString() : null)
        items.push({ id: `${task.id}:${key}`, taskId: task.id, occurrenceKey: key, title: task.title, start: itemStart, end: itemEnd, allDay: task.allDay, priority: task.priority, completed: Boolean(occurrence?.completed_at), listColor })
      }
      const completedOccurrences = this.db.prepare(`
        SELECT * FROM task_occurrences
        WHERE task_id = ? AND completed_at IS NOT NULL AND deleted_at IS NULL
          AND occurrence_key >= ? AND occurrence_key < ?
      `).all(task.id, startIso, endIso) as Row[]
      for (const occurrence of completedOccurrences) {
        const key = String(occurrence.occurrence_key)
        if (seenOccurrenceKeys.has(key)) continue
        const occurrenceDate = new Date(key)
        const itemStart = nullableString(occurrence.override_start_at) ?? key
        const itemEnd = nullableString(occurrence.override_due_at) ?? (duration ? new Date(occurrenceDate.getTime() + duration).toISOString() : task.dueAt ? key : null)
        items.push({ id: `${task.id}:${key}`, taskId: task.id, occurrenceKey: key, title: task.title, start: itemStart, end: itemEnd, allDay: task.allDay, priority: task.priority, completed: true, listColor })
      }
    }
    return items
  }

  updateOccurrence(input: UpdateTaskOccurrenceInput): void {
    if (input.scope === 'series' || !input.occurrenceKey) {
      this.db.prepare(`UPDATE tasks SET start_at = ?, due_at = ?, local_date = ?, all_day = ?, revision = revision + 1, updated_at = ? WHERE id = ?`)
        .run(input.startAt, input.dueAt, input.localDate, input.allDay ? 1 : 0, new Date().toISOString(), input.taskId)
      return
    }
    this.db.prepare(`
      INSERT INTO task_occurrences(task_id, occurrence_key, override_start_at, override_due_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(task_id, occurrence_key) DO UPDATE SET override_start_at = excluded.override_start_at, override_due_at = excluded.override_due_at
    `).run(input.taskId, input.occurrenceKey, input.startAt, input.dueAt)
  }

  getSettings(): SettingsDTO {
    const result = { ...DEFAULT_SETTINGS }
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{ key: keyof SettingsDTO; value: string }>
    for (const row of rows) {
      if (row.key in result) (result as unknown as Record<string, unknown>)[row.key] = safeJson(row.value, result[row.key])
    }
    return result
  }

  updateSettings(patch: Partial<SettingsDTO>): SettingsDTO {
    const statement = this.db.prepare(`INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(patch)) statement.run(key, JSON.stringify(value))
    })()
    return this.getSettings()
  }

  reminderCandidates(): ReminderCandidate[] {
    return this.db.prepare(`
      SELECT r.id AS reminder_id, r.task_id, t.title, t.due_at, r.offset_minutes, r.trigger_at, r.snoozed_until, r.fired_at
      FROM reminders r JOIN tasks t ON t.id = r.task_id
      WHERE t.status = 'active'
    `).all().map((row: any) => ({
      reminderId: row.reminder_id,
      taskId: row.task_id,
      title: row.title,
      dueAt: row.due_at,
      offsetMinutes: row.offset_minutes,
      triggerAt: row.trigger_at,
      snoozedUntil: row.snoozed_until,
      firedAt: row.fired_at
    }))
  }

  markReminderFired(id: string): void {
    this.db.prepare('UPDATE reminders SET fired_at = ?, snoozed_until = NULL WHERE id = ?').run(new Date().toISOString(), id)
  }

  snoozeReminder(id: string, minutes: number): void {
    this.db.prepare('UPDATE reminders SET snoozed_until = ?, fired_at = NULL WHERE id = ?')
      .run(new Date(Date.now() + minutes * 60_000).toISOString(), id)
  }

  private hydrateTask(row: Row): TaskDTO {
    const id = String(row.id)
    const tags = this.db.prepare(`SELECT g.id, g.name, g.color FROM tags g JOIN task_tags tt ON tt.tag_id = g.id WHERE tt.task_id = ? ORDER BY g.name`).all(id) as TagDTO[]
    const subtasks = (this.db.prepare(`SELECT id, task_id, title, completed, position FROM subtasks WHERE task_id = ? ORDER BY position`).all(id) as Row[]).map((item) => ({
      id: String(item.id), taskId: String(item.task_id), title: String(item.title), completed: Boolean(item.completed), position: Number(item.position)
    }))
    const reminders = (this.db.prepare(`SELECT id, task_id, offset_minutes, trigger_at, snoozed_until, fired_at FROM reminders WHERE task_id = ?`).all(id) as Row[]).map((item) => ({
      id: String(item.id), taskId: String(item.task_id), offsetMinutes: nullableNumber(item.offset_minutes), triggerAt: nullableString(item.trigger_at), snoozedUntil: nullableString(item.snoozed_until), firedAt: nullableString(item.fired_at)
    }))
    return {
      id,
      listId: String(row.list_id),
      title: String(row.title),
      description: safeJson(String(row.description_json), EMPTY_DOCUMENT),
      descriptionText: String(row.description_text ?? ''),
      status: row.status as TaskDTO['status'],
      priority: row.priority as Priority,
      pinned: Boolean(row.pinned),
      startAt: nullableString(row.start_at),
      dueAt: nullableString(row.due_at),
      allDay: Boolean(row.all_day),
      localDate: nullableString(row.local_date),
      timezone: String(row.timezone),
      repeatRule: row.repeat_rule ? safeJson(String(row.repeat_rule), null as RepeatRuleDTO | null) : null,
      position: Number(row.position),
      revision: Number(row.revision),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      completedAt: nullableString(row.completed_at),
      deletedAt: nullableString(row.deleted_at),
      tags,
      subtasks,
      reminders
    }
  }

  private hydrateNote(row: Row): NoteDTO {
    const id = String(row.id)
    const tags = this.db.prepare(`SELECT g.id, g.name, g.color FROM tags g JOIN note_tags nt ON nt.tag_id = g.id WHERE nt.note_id = ? ORDER BY g.name`).all(id) as TagDTO[]
    return {
      id,
      listId: String(row.list_id),
      title: String(row.title),
      content: safeJson(String(row.content_json), EMPTY_DOCUMENT),
      contentText: String(row.content_text ?? ''),
      pinned: Boolean(row.pinned),
      status: row.status as NoteDTO['status'],
      position: Number(row.position),
      revision: Number(row.revision),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      deletedAt: nullableString(row.deleted_at),
      tags
    }
  }

  private replaceTaskRelations(
    taskId: string,
    tags?: string[],
    subtasks?: Array<Pick<SubtaskDTO, 'title' | 'completed' | 'position'>>,
    reminders?: Array<Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>>
  ): void {
    if (tags !== undefined) {
      this.db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId)
      const insert = this.db.prepare('INSERT OR IGNORE INTO task_tags(task_id, tag_id) VALUES (?, ?)')
      for (const tagId of tags) insert.run(taskId, tagId)
    }
    if (subtasks !== undefined) {
      this.db.prepare('DELETE FROM subtasks WHERE task_id = ?').run(taskId)
      const insert = this.db.prepare('INSERT INTO subtasks(id, task_id, title, completed, position) VALUES (?, ?, ?, ?, ?)')
      for (const item of subtasks) insert.run(randomUUID(), taskId, item.title.trim(), item.completed ? 1 : 0, item.position)
    }
    if (reminders !== undefined) {
      this.db.prepare('DELETE FROM reminders WHERE task_id = ?').run(taskId)
      const insert = this.db.prepare('INSERT INTO reminders(id, task_id, offset_minutes, trigger_at) VALUES (?, ?, ?, ?)')
      for (const reminder of reminders) insert.run(randomUUID(), taskId, reminder.offsetMinutes, reminder.triggerAt)
    }
  }

  private replaceNoteTags(noteId: string, tags?: string[]): void {
    if (tags === undefined) return
    this.db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(noteId)
    const insert = this.db.prepare('INSERT OR IGNORE INTO note_tags(note_id, tag_id) VALUES (?, ?)')
    for (const tagId of tags) insert.run(noteId, tagId)
  }

  private syncTaskFts(id: string, title: string, content: string): void {
    this.db.prepare('DELETE FROM task_fts WHERE id = ?').run(id)
    this.db.prepare('INSERT INTO task_fts(id, title, content) VALUES (?, ?, ?)').run(id, title, content)
  }

  private syncNoteFts(id: string, title: string, content: string): void {
    this.db.prepare('DELETE FROM note_fts WHERE id = ?').run(id)
    this.db.prepare('INSERT INTO note_fts(id, title, content) VALUES (?, ?, ?)').run(id, title, content)
  }

  private nextOccurrence(rule: RepeatRuleDTO, anchor: Date): Date | null {
    try { return rrulestr(rule.rrule, { dtstart: anchor }).after(anchor, false) } catch { return null }
  }
}

function sortClause(sort: TaskQuery['sort']): string {
  switch (sort) {
    case 'due': return `CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END, t.due_at, t.position`
    case 'priority': return `CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END, t.position`
    case 'title': return `t.title COLLATE NOCASE, t.position`
    case 'created': return `t.created_at DESC`
    default: return `t.position`
  }
}

function hydrateList(row: Row): ListDTO {
  return {
    id: String(row.id),
    folderId: nullableString(row.folder_id),
    name: String(row.name),
    color: String(row.color),
    icon: normalizeListIcon(row.icon, Boolean(row.system)),
    system: Boolean(row.system),
    position: Number(row.position),
    itemCount: Number(row.item_count),
    viewType: row.view_type as ListViewType,
    contentType: row.content_type as ListContentType,
    smartVisibility: row.smart_visibility as SmartVisibility
  }
}

function safeJson<T>(value: string, fallback: T): T {
  try { return JSON.parse(value) as T } catch { return fallback }
}

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value)
}

function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}

function identity(value: unknown): unknown {
  return value
}

export type { ReminderCandidate }
