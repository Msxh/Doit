// @vitest-environment node
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { DoitDatabase } from './database'
import type { CreateListInput, FilterExpression } from '../src/shared/types'

const directories: string[] = []

function createDatabase(withSamples = false) {
  const directory = mkdtempSync(join(tmpdir(), 'doit-test-'))
  directories.push(directory)
  const database = new DoitDatabase(join(directory, 'doit.db'))
  if (!withSamples) { database.removeSampleWorkspace(); database.emptyTrash() }
  return database
}

function createList(database: DoitDatabase, name: string, overrides: Partial<CreateListInput> = {}) {
  return database.createList({
    name,
    folderId: null,
    color: '#3974F6',
    icon: 'list',
    viewType: 'list',
    contentType: 'task',
    smartVisibility: 'all',
    ...overrides
  })
}

function createV1Database(file: string) {
  const database = new Database(file)
  database.exec(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
    CREATE TABLE folders (id TEXT PRIMARY KEY, name TEXT NOT NULL, position REAL NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE lists (
      id TEXT PRIMARY KEY,
      folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3974F6',
      icon TEXT NOT NULL DEFAULT 'list',
      system INTEGER NOT NULL DEFAULT 0,
      position REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE tasks (
      id TEXT PRIMARY KEY, list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE RESTRICT,
      title TEXT NOT NULL, description_json TEXT NOT NULL DEFAULT '{}', description_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active', priority TEXT NOT NULL DEFAULT 'none', pinned INTEGER NOT NULL DEFAULT 0,
      start_at TEXT, due_at TEXT, all_day INTEGER NOT NULL DEFAULT 0, local_date TEXT, timezone TEXT NOT NULL,
      repeat_rule TEXT, position REAL NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT, deleted_at TEXT
    );
    CREATE TABLE notes (
      id TEXT PRIMARY KEY, list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE RESTRICT,
      title TEXT NOT NULL, content_json TEXT NOT NULL DEFAULT '{}', content_text TEXT NOT NULL DEFAULT '',
      pinned INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', position REAL NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
    );
    INSERT INTO schema_migrations VALUES (1, '2026-07-14T00:00:00.000Z');
    INSERT INTO lists VALUES ('inbox', NULL, '收集箱', '#3974F6', 'inbox', 1, 0, '2026-07-14T00:00:00.000Z');
  `)
  return database
}

function createV2Database(file: string) {
  const database = createV1Database(file)
  database.exec(`
    ALTER TABLE lists ADD COLUMN view_type TEXT NOT NULL DEFAULT 'list';
    ALTER TABLE lists ADD COLUMN content_type TEXT NOT NULL DEFAULT 'mixed';
    ALTER TABLE lists ADD COLUMN smart_visibility TEXT NOT NULL DEFAULT 'all';
    CREATE TABLE subtasks (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      position REAL NOT NULL
    );
    CREATE TABLE tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      color TEXT NOT NULL DEFAULT '#64748B',
      created_at TEXT NOT NULL
    );
    CREATE TABLE task_tags (
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY(task_id, tag_id)
    );
    INSERT INTO schema_migrations VALUES (2, '2026-07-14T01:00:00.000Z');
  `)
  return database
}

afterEach(() => {
  while (directories.length) rmSync(directories.pop()!, { recursive: true, force: true })
})

describe('DoitDatabase', () => {
  it('seeds the three default importance tags with their TickTick colours', () => {
    const database = createDatabase()
    const tags = new Map(database.getTags().map((tag) => [tag.name, tag.color]))

    expect(tags.get('次要')).toBe('#FFD324')
    expect(tags.get('重要')).toBe('#FFAC38')
    expect(tags.get('紧急')).toBe('#FF6161')
    const defaultNames = new Set(['次要', '重要', '紧急'])
    expect(database.getTags().filter((tag) => defaultNames.has(tag.name)).map((tag) => tag.name)).toEqual(['次要', '重要', '紧急'])
    database.close()
  })

  it('creates the system inbox and the sample workspace for a fresh database', () => {
    const database = createDatabase(true)
    expect(database.getLists().lists.find((list) => list.id === 'inbox')).toBeTruthy()
    expect(database.listTasks({ scope: { kind: 'smart', view: 'all' } }).length).toBeGreaterThan(0)
    expect(database.getLists().folders.some((folder) => folder.name === '示例工作区')).toBe(true)
    expect(database.schemaVersion()).toBe(15)
    expect(database.getLists().lists.find((list) => list.id === 'inbox')).toMatchObject({ contentType: 'mixed', viewType: 'list', smartVisibility: 'all' })
    database.close()
  })

  it('reports smart-list and per-content sidebar counts', () => {
    const database = createDatabase()
    const mixed = database.getLists().lists.find((list) => list.id === 'inbox')!
    database.createTask({ title: '计数任务', listId: mixed.id })
    database.createNote({ title: '计数笔记', listId: mixed.id })
    const abandoned = database.createTask({ title: '不会做计数', listId: mixed.id })
    database.abandonTask(abandoned.id)

    const result = database.getLists()
    expect(result.lists.find((list) => list.id === mixed.id)).toMatchObject({ itemCount: 2, taskCount: 1, noteCount: 1 })
    expect(result.smartCounts.all).toBeGreaterThanOrEqual(1)
    expect(result.smartCounts.abandoned).toBe(1)
    database.close()
  })

  it('applies duration, reminder, tag, and insertion-position task defaults', () => {
    const database = createDatabase()
    const tag = database.createTag('默认标签')
    const first = database.createTask({ title: '原任务' })
    database.updateSettings({
      defaultDate: 'today',
      defaultDurationMinutes: 45,
      defaultTimedReminderMinutes: -10,
      defaultAllDayReminderMinutes: -540,
      defaultTagIds: [tag.id],
      defaultTaskPosition: 'top'
    })
    const startAt = '2026-07-16T01:00:00.000Z'
    const timed = database.createTask({ title: '定时默认值', startAt })
    const allDay = database.createTask({ title: '全天默认值', localDate: '2026-07-17', timezone: 'Asia/Shanghai' })
    const defaultDated = database.createTask({ title: '默认日期' })
    const explicitUndated = database.createTask({ title: '明确无日期', startAt: null, dueAt: null, localDate: null, allDay: false })

    expect(timed).toMatchObject({ dueAt: '2026-07-16T01:45:00.000Z' })
    expect(timed.reminders).toEqual([expect.objectContaining({ offsetMinutes: -10 })])
    expect(timed.tags.map((item) => item.id)).toEqual([tag.id])
    expect(timed.position).toBeLessThan(first.position)
    expect(allDay.reminders).toEqual([expect.objectContaining({ offsetMinutes: -540 })])
    expect(defaultDated.localDate).toBe(new Date().toLocaleDateString('sv-SE'))
    expect(explicitUndated).toMatchObject({ startAt: null, dueAt: null, localDate: null, allDay: false })
    database.removeTag(tag.id)
    expect(database.getSettings().defaultTagIds).toEqual([])
    database.close()
  })

  it('keeps sidebar organization visibility backward compatible and persistent', () => {
    const database = createDatabase()
    expect(database.getSettings().sidebarSections).toEqual({ tags: true, filters: true })
    database.updateSettings({ sidebarSections: { tags: false, filters: true } })
    expect(database.getSettings().sidebarSections).toEqual({ tags: false, filters: true })
    database.close()
  })

  it('merges local profile defaults and persists personal information', () => {
    const database = createDatabase()
    expect(database.getSettings().profile).toEqual({ nickname: '', gender: 'unset', phone: '', email: '', signature: '', avatarAssetId: null })

    database.updateSettings({ profile: { nickname: '小明', signature: '保持专注' } as any })
    expect(database.getSettings().profile).toEqual({ nickname: '小明', gender: 'unset', phone: '', email: '', signature: '保持专注', avatarAssetId: null })
    const databasePath = database.filePath
    database.close()
    const reopened = new DoitDatabase(databasePath)
    expect(reopened.getSettings().profile).toMatchObject({ nickname: '小明', signature: '保持专注' })
    reopened.close()
  })

  it('fills legacy activity orders and persists a custom complete order', () => {
    const database = createDatabase()
    const defaultOrder = ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search']
    expect(database.getSettings().features?.order).toEqual(defaultOrder)

    database.updateSettings({ features: { quadrant: false } as any })
    expect(database.getSettings().features).toMatchObject({ quadrant: false, order: defaultOrder })
    const customOrder = ['habits', 'tasks', 'quadrant', 'focus', 'calendar', 'search'] as const
    database.updateSettings({ features: { ...database.getSettings().features!, order: [...customOrder] } })
    const databasePath = database.filePath
    database.close()

    const reopened = new DoitDatabase(databasePath)
    expect(reopened.getSettings().features?.order).toEqual(customOrder)
    reopened.close()
  })

  it('derives image mode for a legacy appearance setting that contains a background', () => {
    const database = createDatabase()
    database.updateSettings({ appearance: { backgroundPreset: 'city-tokyo' } as any })

    expect(database.getSettings().appearance).toMatchObject({ backgroundPreset: 'city-tokyo', themeSource: 'image' })
    database.close()
  })

  it('migrates the previous calendar list-colour default to the theme until the user selects a display mode', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-calendar-theme-migration-'))
    directories.push(directory)
    const databasePath = join(directory, 'doit.db')
    let database = new DoitDatabase(databasePath)
    database.close()

    const raw = new Database(databasePath)
    raw.prepare("UPDATE settings SET value = '\"list\"' WHERE key = 'calendarColorMode'").run()
    raw.prepare("DELETE FROM settings WHERE key = 'calendar_theme_color_migrated'").run()
    raw.close()

    database = new DoitDatabase(databasePath)
    expect(database.getSettings().calendarColorMode).toBe('theme')
    database.updateSettings({ calendarColorMode: 'list' })
    database.close()

    database = new DoitDatabase(databasePath)
    expect(database.getSettings().calendarColorMode).toBe('list')
    database.close()
  })

  it('defaults the sidebar to TickTick’s three primary smart lists', () => {
    const database = createDatabase()
    expect(database.getSettings().smartLists).toMatchObject({
      today: 'show',
      next7: 'show',
      inbox: 'show',
      tomorrow: 'hide',
      all: 'hide'
    })
    database.close()
  })

  it('upgrades untouched legacy sidebar defaults to TickTick’s primary smart lists', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-smart-list-migration-'))
    directories.push(directory)
    const databasePath = join(directory, 'doit.db')
    let database = new DoitDatabase(databasePath)
    database.updateSettings({
      smartLists: { inbox: 'show', today: 'show', tomorrow: 'show', next7: 'show', all: 'show', completed: 'show', abandoned: 'nonempty', trash: 'show' }
    })
    database.close()

    database = new DoitDatabase(databasePath)
    expect(database.getSettings().smartLists).toMatchObject({
      today: 'show',
      next7: 'show',
      inbox: 'show',
      tomorrow: 'hide',
      all: 'hide'
    })
    database.close()
  })

  it('does not delete a user tag reused by an optional sample workspace', () => {
    const database = createDatabase(true)
    database.removeSampleWorkspace()
    database.emptyTrash()
    const userTag = database.createTag('电脑前', '#112233')
    database.addSampleWorkspace()
    database.removeSampleWorkspace()
    expect(database.getTags().find((tag) => tag.id === userTag.id)).toMatchObject({ name: '电脑前', color: '#112233' })
    database.close()
  })

  it('atomically migrates v1 list types without losing soft-deleted content', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v1-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = createV1Database(file)
    raw.exec(`
      INSERT INTO lists VALUES ('tasks-only', NULL, '任务', '#3974F6', 'list', 0, 1, '2026-07-14T00:00:00.000Z');
      INSERT INTO lists VALUES ('notes-only', NULL, '笔记', '#3974F6', 'list', 0, 2, '2026-07-14T00:00:00.000Z');
      INSERT INTO lists VALUES ('mixed', NULL, '混合', '#3974F6', 'list', 0, 3, '2026-07-14T00:00:00.000Z');
      INSERT INTO lists VALUES ('empty', NULL, '空清单', '#3974F6', 'list', 0, 4, '2026-07-14T00:00:00.000Z');
      INSERT INTO tasks(id, list_id, title, status, timezone, position, created_at, updated_at) VALUES
        ('t1', 'tasks-only', '任务', 'completed', 'Asia/Shanghai', 1, '2026-07-14', '2026-07-14'),
        ('t2', 'mixed', '已删除任务', 'deleted', 'Asia/Shanghai', 1, '2026-07-14', '2026-07-14');
      INSERT INTO notes(id, list_id, title, status, position, created_at, updated_at) VALUES
        ('n1', 'notes-only', '笔记', 'deleted', 1, '2026-07-14', '2026-07-14'),
        ('n2', 'mixed', '混合笔记', 'active', 1, '2026-07-14', '2026-07-14');
    `)
    raw.close()

    const database = new DoitDatabase(file)
    const lists = Object.fromEntries(database.getLists().lists.map((list) => [list.id, list]))
    expect(lists['tasks-only'].contentType).toBe('task')
    expect(lists['notes-only'].contentType).toBe('note')
    expect(lists.mixed.contentType).toBe('mixed')
    expect(lists.empty.contentType).toBe('task')
    expect(database.schemaVersion()).toBe(15)
    database.close()
  })

  it('rolls back every migration 2 step when list inference fails', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v1-fail-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = createV1Database(file)
    raw.exec(`CREATE TRIGGER fail_migration BEFORE UPDATE ON lists BEGIN SELECT RAISE(ABORT, 'migration-test'); END;`)
    raw.close()

    expect(() => new DoitDatabase(file)).toThrow('migration-test')
    const inspected = new Database(file, { readonly: true })
    expect((inspected.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number }).version).toBe(1)
    const columns = inspected.pragma('table_info(lists)') as Array<{ name: string }>
    expect(columns.map((column) => column.name)).not.toContain('content_type')
    inspected.close()
  })

  it('rolls back the complete v1-to-v8 sequence when the latest migration fails', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v8-sequence-fail-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = createV1Database(file)
    raw.exec(`
      CREATE TRIGGER fail_v8_migration
      BEFORE INSERT ON schema_migrations
      WHEN NEW.version = 8
      BEGIN SELECT RAISE(ABORT, 'migration-v8-test'); END;
    `)
    raw.close()

    expect(() => new DoitDatabase(file)).toThrow('migration-v8-test')
    const inspected = new Database(file, { readonly: true })
    expect((inspected.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number }).version).toBe(1)
    expect((inspected.pragma('table_info(lists)') as Array<{ name: string }>).map((column) => column.name)).not.toContain('content_type')
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'focus_sessions'").get()).toBeUndefined()
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'habits'").get()).toBeUndefined()
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assets'").get()).toBeUndefined()
    inspected.close()
  })

  it('rejects a future schema before running any initialization SQL', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-future-schema-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = new Database(file)
    raw.exec(`
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations(version, applied_at) VALUES (16, '2026-07-21T00:00:00.000Z');
      CREATE TABLE future_marker (value TEXT NOT NULL);
      INSERT INTO future_marker(value) VALUES ('preserve-me');
    `)
    raw.close()

    expect(() => new DoitDatabase(file)).toThrow('数据库来自更高版本')

    const inspected = new Database(file, { readonly: true })
    expect(inspected.prepare('SELECT value FROM future_marker').pluck().get()).toBe('preserve-me')
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'folders'").get()).toBeUndefined()
    inspected.close()
  })

  it('migrates v7 focus records to explicit pomodoro counts', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v7-focus-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    new DoitDatabase(file).close()
    const raw = new Database(file)
    raw.exec(`
      DROP INDEX idx_focus_records_started;
      ALTER TABLE focus_records RENAME TO focus_records_v8;
      CREATE TABLE focus_records (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL CHECK(mode IN ('pomodoro','stopwatch')),
        linked_kind TEXT,
        linked_id TEXT,
        linked_title TEXT,
        started_at TEXT NOT NULL,
        ended_at TEXT NOT NULL,
        duration_seconds INTEGER NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      INSERT INTO focus_records(id, mode, started_at, ended_at, duration_seconds, created_at) VALUES
        ('old-pomodoro', 'pomodoro', '2026-07-16T08:00:00.000Z', '2026-07-16T08:25:00.000Z', 1500, '2026-07-16T08:25:00.000Z'),
        ('old-stopwatch', 'stopwatch', '2026-07-16T09:00:00.000Z', '2026-07-16T09:30:00.000Z', 1800, '2026-07-16T09:30:00.000Z');
      DROP TABLE focus_records_v8;
      CREATE INDEX idx_focus_records_started ON focus_records(started_at);
      DELETE FROM schema_migrations WHERE version = 8;
    `)
    raw.close()

    const migrated = new DoitDatabase(file)
    expect(migrated.schemaVersion()).toBe(15)
    expect(migrated.listFocusRecords().map((record) => ({ id: record.id, pomodoroCount: record.pomodoroCount }))).toEqual([
      { id: 'old-stopwatch', pomodoroCount: 0 },
      { id: 'old-pomodoro', pomodoroCount: 1 }
    ])
    migrated.close()
  })

  it('opens recovery mode without running initialization SQL when migration protection fails', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-recovery-readonly-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = new Database(file)
    raw.exec("CREATE TABLE sentinel(value TEXT); INSERT INTO sentinel(value) VALUES ('unchanged');")
    raw.close()

    const database = new DoitDatabase(file, true, false, false)
    expect(database.requiresRecovery()).toBe(true)
    database.close()

    const verification = new Database(file, { readonly: true })
    expect(verification.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all()).toEqual([{ name: 'sentinel' }])
    expect(verification.prepare('SELECT value FROM sentinel').pluck().get()).toBe('unchanged')
    verification.close()
  })

  it('upgrades a copied v1 backup when it is opened after restore', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v1-backup-'))
    directories.push(directory)
    const source = join(directory, 'backup.db')
    const legacy = createV1Database(source)
    legacy.prepare(`
      INSERT INTO tasks(id, list_id, title, status, timezone, position, created_at, updated_at, completed_at, deleted_at)
      VALUES ('legacy-activity', 'inbox', '历史任务', 'deleted', 'Asia/Shanghai', 1,
        '2026-07-10T08:00:00.000Z', '2026-07-12T08:00:00.000Z', '2026-07-11T08:00:00.000Z', '2026-07-12T08:00:00.000Z')
    `).run()
    legacy.close()
    const target = join(directory, 'doit.db')
    copyFileSync(source, target)
    const database = new DoitDatabase(target)
    expect(database.schemaVersion()).toBe(15)
    expect(database.getLists().lists.find((list) => list.id === 'inbox')?.contentType).toBe('mixed')
    expect(database.listActivities('inbox').items.filter((item) => item.taskId === 'legacy-activity').map((item) => item.action)).toEqual(['deleted', 'completed', 'created'])
    database.close()
  })

  it('renames legacy v2 subtasks to stable check items without changing IDs', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v2-check-items-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = createV2Database(file)
    raw.exec(`
      INSERT INTO tasks(id, list_id, title, timezone, position, created_at, updated_at)
      VALUES ('legacy-task', 'inbox', '旧任务', 'Asia/Shanghai', 1, '2026-07-14', '2026-07-14');
      INSERT INTO subtasks(id, task_id, title, completed, position)
      VALUES ('legacy-check', 'legacy-task', '旧检查事项', 1, 7);
    `)
    raw.close()

    const database = new DoitDatabase(file)
    expect(database.getTask('legacy-task').checkItems).toEqual([
      { id: 'legacy-check', taskId: 'legacy-task', title: '旧检查事项', completed: true, position: 7, dueAt: null, reminderAt: null }
    ])
    expect(database.schemaVersion()).toBe(15)
    database.close()

    const inspected = new Database(file, { readonly: true })
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'subtasks'").get()).toBeUndefined()
    inspected.close()
  })

  it('rolls back every v3 schema change when the migration fails', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v3-fail-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const raw = createV2Database(file)
    raw.exec(`
      INSERT INTO tags(id, name, color, created_at) VALUES ('legacy-tag', '旧标签', '#64748B', '2026-07-14');
      CREATE TRIGGER fail_v3_migration BEFORE UPDATE ON tags BEGIN SELECT RAISE(ABORT, 'migration-v3-test'); END;
    `)
    raw.close()

    expect(() => new DoitDatabase(file)).toThrow('migration-v3-test')
    const inspected = new Database(file, { readonly: true })
    expect((inspected.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number }).version).toBe(2)
    expect((inspected.pragma('table_info(tasks)') as Array<{ name: string }>).map((column) => column.name)).not.toContain('parent_task_id')
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sections'").get()).toBeUndefined()
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'check_items'").get()).toBeUndefined()
    expect(inspected.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'subtasks'").get()).toBeTruthy()
    inspected.close()

    const recovery = new DoitDatabase(file, true)
    expect(recovery.requiresRecovery()).toBe(true)
    expect(recovery.integrityCheck()).toBe(false)
    recovery.close()
  })

  it('searches indexed task text and list names', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '完成季度复盘', descriptionText: '整理销售数据' })
    const list = createList(database, '季度项目')
    expect(database.search({ kind: 'task', text: '季度' }).tasks.map((item) => item.id)).toContain(task.id)
    expect(database.search({ kind: 'list', text: '项目' }).lists.map((item) => item.id)).toContain(list.id)
    database.close()
  })

  it('separates completed and abandoned task search results', () => {
    const database = createDatabase()
    const completed = database.createTask({ title: '已完成搜索项' })
    const abandoned = database.createTask({ title: '不会做搜索项' })
    database.completeTask(completed.id)
    database.abandonTask(abandoned.id)

    expect(database.search({ kind: 'task', status: 'completed' }).tasks.map((item) => item.id)).toContain(completed.id)
    expect(database.search({ kind: 'task', status: 'completed' }).tasks.map((item) => item.id)).not.toContain(abandoned.id)
    expect(database.search({ kind: 'task', status: 'abandoned' }).tasks.map((item) => item.id)).toEqual([abandoned.id])
    database.close()
  })

  it('persists list settings and enforces content compatibility', () => {
    const database = createDatabase()
    const noteList = createList(database, '笔记清单', { contentType: 'note' })
    expect(database.getLists().lists.find((list) => list.id === noteList.id)).toMatchObject({ contentType: 'note', viewType: 'list', smartVisibility: 'all' })
    expect(() => database.createTask({ title: '不能放入', listId: noteList.id })).toThrow('目标清单仅允许笔记')
    expect(() => database.updateList(noteList.id, { viewType: 'board' })).toThrow('只能使用列表视图')
    expect(() => database.updateList(noteList.id, { smartVisibility: 'list-only' })).toThrow('不能设置智能视图范围')
    expect(() => database.updateViewPreference({ kind: 'list', listId: noteList.id }, { layout: 'board' })).toThrow('只能使用列表视图')
    expect(() => database.updateViewPreference({ kind: 'list', listId: noteList.id }, { groupMode: 'time' })).toThrow('仅支持栏目或标签分组')
    expect(() => database.updateViewPreference({ kind: 'list', listId: noteList.id }, { sortMode: 'due' })).toThrow('不支持日期或优先级排序')
    const note = database.createNote({ title: '可以放入', listId: noteList.id })
    expect(note.listId).toBe(noteList.id)
    database.close()
  })

  it('persists semantic list icons and normalizes legacy values on the next save', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-icons-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const database = new DoitDatabase(file)
    const list = createList(database, '工作任务', { icon: 'work' })
    expect(database.updateList(list.id, { icon: 'personal' }).icon).toBe('personal')
    database.close()

    const raw = new Database(file)
    raw.prepare('UPDATE lists SET icon = ? WHERE id = ?').run('legacy-icon', list.id)
    raw.close()

    const reopened = new DoitDatabase(file)
    expect(reopened.getLists().lists.find((item) => item.id === list.id)?.icon).toBe('list')
    reopened.updateList(list.id, { name: '更新后的任务' })
    reopened.close()

    const inspected = new Database(file, { readonly: true })
    expect((inspected.prepare('SELECT icon FROM lists WHERE id = ?').get(list.id) as { icon: string }).icon).toBe('list')
    inspected.close()
  })

  it('persists list pinning, duplication, and archive lifecycle without leaking archived tasks into smart views', () => {
    const database = createDatabase()
    const list = createList(database, '发布计划')
    const task = database.createTask({ title: '上线检查', listId: list.id, localDate: new Date().toLocaleDateString('sv-SE'), allDay: true })

    expect(database.pinList(list.id, true)).toMatchObject({ pinned: true })
    const duplicate = database.duplicateList(list.id)
    expect(duplicate).toMatchObject({ name: '发布计划 副本', pinned: false, archivedAt: null })
    expect(duplicate.id).not.toBe(list.id)

    expect(database.archiveList(list.id)).toMatchObject({ archivedAt: expect.any(String) })
    expect(database.getLists().lists.map((item) => item.id)).not.toContain(list.id)
    expect(database.getLists(true).lists.find((item) => item.id === list.id)).toMatchObject({ archivedAt: expect.any(String) })
    expect(database.listTasks({ scope: { kind: 'smart', view: 'today' } }).map((item) => item.id)).not.toContain(task.id)

    expect(database.restoreList(list.id)).toMatchObject({ archivedAt: null, pinned: true })
    expect(database.getLists().lists.map((item) => item.id)).toContain(list.id)
    database.close()
  })

  it('persists filter pinning and orders pinned filters before unpinned filters', () => {
    const database = createDatabase()
    const first = database.createFilter('普通过滤器', { kind: 'condition', field: 'keyword', operator: 'contains', value: '普通' })
    const second = database.createFilter('置顶过滤器', { kind: 'condition', field: 'keyword', operator: 'contains', value: '置顶' })
    database.updateFilter(first.id, { position: 1 })
    expect(database.updateFilter(second.id, { position: 2, pinned: true })).toMatchObject({ pinned: true })
    expect(database.getFilters().map((filter) => filter.id)).toEqual([second.id, first.id])

    const databasePath = database.filePath
    database.close()
    const reopened = new DoitDatabase(databasePath)
    expect(reopened.getFilters().find((filter) => filter.id === second.id)).toMatchObject({ pinned: true })
    expect(reopened.updateFilter(second.id, { pinned: false })).toMatchObject({ pinned: false })
    reopened.close()
  })

  it('duplicates a saved filter with an independent id, name, and pin state', () => {
    const database = createDatabase()
    const source = database.createFilter('本周重点', { kind: 'condition', field: 'keyword', operator: 'contains', value: '重点' })
    database.updateFilter(source.id, { pinned: true })

    const duplicate = database.duplicateFilter(source.id)

    expect(duplicate).toMatchObject({
      name: '本周重点 副本',
      expression: source.expression,
      pinned: false
    })
    expect(duplicate.id).not.toBe(source.id)
    expect(database.getFilters().map((filter) => filter.id)).toContain(duplicate.id)
    database.close()
  })

  it('migrates version 12 filters to unpinned version 13 rows', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-filter-pin-migration-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const database = new DoitDatabase(file)
    const filter = database.createFilter('旧过滤器', { kind: 'condition', field: 'keyword', operator: 'contains', value: '旧' })
    database.close()

    const raw = new Database(file)
    raw.exec(`
      DROP INDEX IF EXISTS idx_filters_pinned_position;
      CREATE TABLE filters_v12 (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        expression_json TEXT NOT NULL,
        position REAL NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO filters_v12(id, name, expression_json, position, created_at, updated_at)
        SELECT id, name, expression_json, position, created_at, updated_at FROM filters;
      DROP TABLE filters;
      ALTER TABLE filters_v12 RENAME TO filters;
      CREATE INDEX idx_filters_position ON filters(position);
      DELETE FROM schema_migrations WHERE version = 13;
    `)
    raw.close()

    const migrated = new DoitDatabase(file)
    expect(migrated.schemaVersion()).toBe(15)
    expect(migrated.getFilters().find((item) => item.id === filter.id)).toMatchObject({ pinned: false })
    migrated.close()
  })

  it('migrates version 14 view preferences to the default day timeline scale', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-timeline-scale-migration-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    const database = new DoitDatabase(file)
    const list = createList(database, '旧时间线清单')
    database.updateViewPreference({ kind: 'list', listId: list.id }, { layout: 'timeline' })
    database.close()

    const raw = new Database(file)
    raw.exec(`
      ALTER TABLE view_preferences DROP COLUMN timeline_scale;
      DELETE FROM schema_migrations WHERE version = 15;
    `)
    raw.close()

    const migrated = new DoitDatabase(file)
    expect(migrated.schemaVersion()).toBe(15)
    expect(migrated.getViewPreference({ kind: 'list', listId: list.id })).toMatchObject({ layout: 'timeline', timelineScale: 'day' })
    migrated.close()
  })

  it('merges tag assignments, defaults, filters, and child placement into the selected tag', () => {
    const database = createDatabase()
    const source = database.createTag('待合并', '#F43F5E')
    const target = database.createTag('目标标签', '#3974F6')
    const child = database.createTag('子标签', '#22C55E', source.id)
    const task = database.createTask({ title: '保留标签任务', tags: [source.id, target.id] })
    const note = database.createNote({ title: '保留标签笔记', tags: [source.id] })
    const filter = database.createFilter('待合并筛选', { kind: 'condition', field: 'tag', operator: 'any', value: [source.id] })
    database.updateSettings({ defaultTagIds: [source.id, target.id] })

    expect(database.mergeTags(source.id, target.id)).toMatchObject({ id: target.id })
    expect(database.getTags().map((tag) => tag.id)).not.toContain(source.id)
    expect(database.getTask(task.id).tags.map((tag) => tag.id)).toEqual([target.id])
    expect(database.getNote(note.id).tags.map((tag) => tag.id)).toEqual([target.id])
    expect(database.getTags().find((tag) => tag.id === child.id)?.parentTagId).toBe(target.id)
    expect(database.getFilters().find((item) => item.id === filter.id)?.expression).toMatchObject({ value: [target.id] })
    expect(database.getSettings().defaultTagIds).toEqual([target.id])
    database.close()
  })

  it('protects inbox and rejects invalid database-level custom icons', () => {
    const database = createDatabase()
    expect(database.getLists().lists.find((list) => list.id === 'inbox')?.icon).toBe('inbox')
    expect(() => database.updateList('inbox', { icon: 'work' })).toThrow('系统清单不能编辑')
    expect(() => database.createList({ name: '非法', folderId: null, color: '#3974F6', icon: 'inbox' as never, viewType: 'list', contentType: 'task', smartVisibility: 'all' })).toThrow('清单图标不受支持')
    database.close()
  })

  it('keeps deleted content in type-change checks until trash is emptied', () => {
    const database = createDatabase()
    const noteList = createList(database, '资料', { contentType: 'note' })
    const note = database.createNote({ title: '历史笔记', listId: noteList.id })
    database.removeNote(note.id)
    expect(() => database.updateList(noteList.id, { contentType: 'task' })).toThrow('清单仍包含笔记')
    database.emptyTrash()
    expect(database.updateList(noteList.id, { contentType: 'task' }).contentType).toBe('task')
    database.close()
  })

  it('moves list contents to the inbox trash before deleting a custom list', () => {
    const database = createDatabase()
    const list = createList(database, '临时项目')
    const section = database.createSection(list.id, '进行中')
    const task = database.createTask({ title: '保留任务', listId: list.id, sectionId: section.id })
    const child = database.createTask({ title: '保留子任务', parentTaskId: task.id })
    database.removeList(list.id)
    expect(database.getTask(task.id)).toMatchObject({ listId: 'inbox', sectionId: null, status: 'deleted' })
    expect(database.getTask(child.id)).toMatchObject({ listId: 'inbox', sectionId: null, status: 'deleted', parentTaskId: task.id })
    expect(database.getLists().lists.some((item) => item.id === list.id)).toBe(false)
    database.close()
  })

  it('filters list-only tasks from smart views but keeps recovery and search paths', () => {
    const database = createDatabase()
    const hidden = createList(database, '私密项目', { smartVisibility: 'list-only' })
    const today = new Date().toLocaleDateString('sv-SE')
    const task = database.createTask({ title: '隐藏任务', listId: hidden.id, localDate: today, allDay: true, priority: 'high' })
    expect(database.listTasks({ scope: { kind: 'smart', view: 'all' } }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'today' } }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'next7' } }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'quadrant' } }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ scope: { kind: 'list', listId: hidden.id } }).map((item) => item.id)).toContain(task.id)
    expect(database.search({ kind: 'task', text: '隐藏任务' }).tasks.map((item) => item.id)).toContain(task.id)
    expect(database.calendarRange(`${today}T00:00:00.000Z`, `${today}T23:59:59.999Z`).map((item) => item.taskId)).not.toContain(task.id)
    database.completeTask(task.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'completed' } }).map((item) => item.id)).toContain(task.id)
    database.removeTask(task.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'trash' } }).map((item) => item.id)).toContain(task.id)
    database.close()
  })

  it('shows only next-day tasks in the tomorrow smart list', () => {
    const database = createDatabase()
    const list = createList(database, '明日计划')
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const todayTask = database.createTask({ title: '今天任务', listId: list.id, localDate: today.toLocaleDateString('sv-SE'), allDay: true })
    const tomorrowTask = database.createTask({ title: '明天任务', listId: list.id, localDate: tomorrow.toLocaleDateString('sv-SE'), allDay: true })
    const ids = database.listTasks({ scope: { kind: 'smart', view: 'tomorrow' } }).map((task) => task.id)
    expect(ids).toContain(tomorrowTask.id)
    expect(ids).not.toContain(todayTask.id)
    database.close()
  })

  it('keeps a spanning task in today, tomorrow, and recent seven-day smart lists', () => {
    const database = createDatabase()
    const list = createList(database, '跨日期计划')
    const start = new Date()
    const end = new Date()
    start.setDate(start.getDate() - 2)
    end.setDate(end.getDate() + 9)
    const spanning = database.createTask({ title: '持续进行的任务', listId: list.id, startAt: start.toISOString(), dueAt: end.toISOString(), allDay: false })

    expect(database.listTasks({ scope: { kind: 'smart', view: 'today' } }).map((task) => task.id)).toContain(spanning.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'tomorrow' } }).map((task) => task.id)).toContain(spanning.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'next7' } }).map((task) => task.id)).toContain(spanning.id)
    expect(database.getLists().smartCounts).toMatchObject({ today: 1, tomorrow: 1, next7: 1 })
    database.close()
  })

  it('includes overdue tasks in the recent 7 days smart list and count', () => {
    const database = createDatabase()
    const list = createList(database, '近期计划')
    const today = new Date()
    const overdue = new Date(today)
    const finalDay = new Date(today)
    const outsideRange = new Date(today)
    overdue.setDate(overdue.getDate() - 1)
    finalDay.setDate(finalDay.getDate() + 7)
    outsideRange.setDate(outsideRange.getDate() + 8)
    const localDate = (date: Date) => date.toLocaleDateString('sv-SE')
    const overdueTask = database.createTask({ title: '逾期任务', listId: list.id, localDate: localDate(overdue), allDay: true })
    const todayTask = database.createTask({ title: '今天任务', listId: list.id, localDate: localDate(today), allDay: true })
    const finalDayTask = database.createTask({ title: '第七天任务', listId: list.id, localDate: localDate(finalDay), allDay: true })
    const outsideRangeTask = database.createTask({ title: '范围外任务', listId: list.id, localDate: localDate(outsideRange), allDay: true })

    const ids = database.listTasks({ scope: { kind: 'smart', view: 'next7' } }).map((task) => task.id)

    expect(ids).toEqual(expect.arrayContaining([overdueTask.id, todayTask.id, finalDayTask.id]))
    expect(ids).not.toContain(outsideRangeTask.id)
    expect(database.getLists().smartCounts.next7).toBe(3)
    database.close()
  })

  it('calendar range carries list colors and completed occurrence state', () => {
    const database = createDatabase()
    const list = createList(database, '日历项目', { color: '#12AB34' })
    const tag = database.createTag('日历标签', '#3974F6')
    database.createTask({ title: '全天任务', listId: list.id, tags: [tag.id], localDate: '2026-09-06', allDay: true })
    const spanning = database.createTask({
      title: '跨三天全天任务',
      listId: list.id,
      localDate: '2026-09-06',
      allDay: true,
      timezone: 'Asia/Shanghai',
      startAt: '2026-09-05T16:00:00.000Z',
      dueAt: '2026-09-08T16:00:00.000Z'
    })
    const recurring = database.createTask({
      title: '每日复盘',
      listId: list.id,
      dueAt: '2026-09-06T09:00:00.000Z',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' }
    })
    const completed = database.createTask({ title: '认识2', listId: list.id, localDate: '2026-09-06', allDay: true })
    database.completeTask(recurring.id)
    database.completeTask(completed.id)

    const items = database.calendarRange('2026-09-06T00:00:00.000Z', '2026-09-07T00:00:00.000Z')
    expect(items.find((item) => item.title === '全天任务')?.listColor).toBe('#12AB34')
    expect(items.find((item) => item.title === '全天任务')?.listId).toBe(list.id)
    expect(items.find((item) => item.title === '全天任务')?.tagIds).toEqual([tag.id])
    expect(items.find((item) => item.taskId === completed.id)).toMatchObject({ title: '认识2', completed: true })
    expect(items.find((item) => item.taskId === spanning.id)).toMatchObject({
      start: '2026-09-06', end: '2026-09-09', allDay: true
    })
    expect(database.getTask(spanning.id).dueAt).toBe('2026-09-08T15:59:59.999Z')
    const completedOccurrence = items.find((item) => item.taskId === recurring.id && item.occurrenceKey === '2026-09-06T09:00:00.000Z')
    expect(completedOccurrence?.completed).toBe(true)
    expect(completedOccurrence?.listColor).toBe('#12AB34')
    database.close()
  })

  it('keeps all-day recurrence dates stable across DST and finds moved single occurrences by their override date', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '纽约全天重复',
      allDay: true,
      localDate: '2026-03-07',
      timezone: 'America/New_York',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' }
    })
    const beforeMove = database.calendarRange('2026-03-07T00:00:00.000Z', '2026-03-10T00:00:00.000Z').filter((item) => item.taskId === task.id)
    expect(beforeMove.map((item) => [item.start, item.end])).toEqual([
      ['2026-03-07', '2026-03-08'],
      ['2026-03-08', '2026-03-09'],
      ['2026-03-09', '2026-03-10']
    ])

    database.updateOccurrence({
      taskId: task.id,
      occurrenceKey: '2026-03-07T05:00:00.000Z',
      startAt: '2026-03-10T04:00:00.000Z',
      dueAt: '2026-03-11T04:00:00.000Z',
      allDay: true,
      localDate: '2026-03-10',
      scope: 'occurrence'
    })
    expect(database.calendarRange('2026-03-07T00:00:00.000Z', '2026-03-08T00:00:00.000Z').some((item) => item.occurrenceKey === '2026-03-07T05:00:00.000Z')).toBe(false)
    expect(database.calendarRange('2026-03-10T00:00:00.000Z', '2026-03-11T12:00:00.000Z').find((item) => item.occurrenceKey === '2026-03-07T05:00:00.000Z')).toMatchObject({
      start: '2026-03-10', end: '2026-03-11', allDay: true
    })
    expect(database.taskOccurrenceExceptions(task.id)[0]).toMatchObject({ overrideAllDay: true, overrideLocalDate: '2026-03-10' })
    database.close()
  })

  it('stores FullCalendar exclusive all-day ends as inclusive due instants when moving a series', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '跨天整组拖拽',
      allDay: true,
      localDate: '2026-09-06',
      timezone: 'Asia/Shanghai',
      dueAt: '2026-09-08T15:59:59.999Z',
      repeatRule: { rrule: 'FREQ=WEEKLY;COUNT=2', mode: 'scheduled' },
      reminders: [{ offsetMinutes: -10, triggerAt: null }]
    })
    const reminder = database.reminderCandidates().find((item) => item.taskId === task.id)!
    database.markReminderFired(reminder.reminderId)

    database.updateOccurrence({
      taskId: task.id,
      occurrenceKey: null,
      startAt: '2026-09-07T16:00:00.000Z',
      dueAt: '2026-09-10T16:00:00.000Z',
      allDay: true,
      localDate: '2026-09-08',
      scope: 'series'
    })

    expect(database.getTask(task.id)).toMatchObject({
      localDate: '2026-09-08',
      dueAt: '2026-09-10T15:59:59.999Z'
    })
    expect(database.calendarRange('2026-09-07T16:00:00.000Z', '2026-09-11T16:00:00.000Z').find((item) => item.taskId === task.id)).toMatchObject({
      start: '2026-09-08', end: '2026-09-11', allDay: true
    })
    expect(database.reminderCandidates().find((item) => item.reminderId === reminder.reminderId)).toMatchObject({ firedAt: null, snoozedUntil: null })
    database.close()
  })

  it('includes non-recurring tasks whose interval fully contains the requested calendar range', () => {
    const database = createDatabase()
    const list = createList(database, '跨日项目')
    const spanning = database.createTask({
      title: '跨周任务',
      listId: list.id,
      startAt: '2026-09-01T09:00:00.000Z',
      dueAt: '2026-09-30T18:00:00.000Z'
    })
    const endingAtStart = database.createTask({
      title: '边界外任务',
      listId: list.id,
      startAt: '2026-09-09T09:00:00.000Z',
      dueAt: '2026-09-10T00:00:00.000Z'
    })
    const allDaySpanning = database.createTask({
      title: '跨越视窗的全天任务',
      listId: list.id,
      allDay: true,
      localDate: '2026-09-01',
      timezone: 'Asia/Shanghai',
      dueAt: '2026-09-10T15:59:59.999Z'
    })
    const recurringAllDaySpanning = database.createTask({
      title: '跨入视窗的重复全天任务',
      listId: list.id,
      allDay: true,
      localDate: '2026-09-01',
      timezone: 'Asia/Shanghai',
      dueAt: '2026-09-03T15:59:59.999Z',
      repeatRule: { rrule: 'FREQ=WEEKLY;COUNT=2', mode: 'scheduled' }
    })

    const items = database.calendarRange('2026-09-10T00:00:00.000Z', '2026-09-11T00:00:00.000Z')
    expect(items.map((item) => item.taskId)).toContain(spanning.id)
    expect(items.map((item) => item.taskId)).not.toContain(endingAtStart.id)
    const middleItems = database.calendarRange('2026-09-05T00:00:00.000Z', '2026-09-06T00:00:00.000Z')
    expect(middleItems.map((item) => item.taskId)).toContain(spanning.id)
    expect(middleItems.map((item) => item.taskId)).toContain(allDaySpanning.id)
    expect(database.calendarRange('2026-09-03T00:00:00.000Z', '2026-09-04T00:00:00.000Z').map((item) => item.taskId)).toContain(recurringAllDaySpanning.id)
    database.close()
  })

  it('includes completed tasks in ordinary list queries without changing their scope or crowding out active tasks', () => {
    const database = createDatabase()
    const list = createList(database, '本周工作')
    const otherList = createList(database, '其他工作')
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const lastNext7Day = new Date(today)
    lastNext7Day.setDate(lastNext7Day.getDate() + 7)
    const outsideNext7 = new Date(today)
    outsideNext7.setDate(outsideNext7.getDate() + 8)
    const localDate = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
    const active = database.createTask({ title: '进行中', listId: list.id, localDate: localDate(today), allDay: true })
    const completedToday = database.createTask({ title: '今天完成', listId: list.id, localDate: localDate(today), allDay: true })
    const completedTomorrow = database.createTask({ title: '明天计划', listId: list.id, localDate: localDate(tomorrow), allDay: true })
    const completedLastNext7Day = database.createTask({ title: '第七天计划', listId: list.id, localDate: localDate(lastNext7Day), allDay: true })
    const completedOutsideNext7 = database.createTask({ title: '第八天计划', listId: list.id, localDate: localDate(outsideNext7), allDay: true })
    const completedElsewhere = database.createTask({ title: '其他清单', listId: otherList.id, localDate: localDate(today), allDay: true })
    const completedInList = [completedToday, completedTomorrow, completedLastNext7Day, completedOutsideNext7].map((task) => database.completeTask(task.id))
    database.completeTask(completedElsewhere.id)
    const expectedCompletedIds = completedInList
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '') || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
      .map((task) => task.id)

    expect(database.listTasks({ scope: { kind: 'list', listId: list.id } }).map((task) => task.id)).toEqual([active.id])
    expect(database.listTasks({ scope: { kind: 'list', listId: list.id }, includeCompleted: true }).map((task) => task.id)).toEqual([active.id, ...expectedCompletedIds])
    const todayFilter = database.createFilter('本清单今天', { kind: 'group', operator: 'and', children: [
      { kind: 'condition', field: 'list', operator: 'any-of', value: [list.id] },
      { kind: 'condition', field: 'date', operator: 'is', value: 'today' },
      { kind: 'condition', field: 'status', operator: 'is', value: 'all' }
    ] })
    const todayIds = database.listTasks({ scope: { kind: 'filter', filterId: todayFilter.id } }).map((task) => task.id)
    expect(todayIds).toEqual(expect.arrayContaining([active.id, completedToday.id]))
    expect(todayIds).not.toContain(completedTomorrow.id)
    expect(todayIds).not.toContain(completedElsewhere.id)
    const next7Filter = database.createFilter('本清单七天', { kind: 'group', operator: 'and', children: [
      { kind: 'condition', field: 'list', operator: 'any-of', value: [list.id] },
      { kind: 'condition', field: 'date', operator: 'is', value: 'next7' },
      { kind: 'condition', field: 'status', operator: 'is', value: 'all' }
    ] })
    const next7Ids = database.listTasks({ scope: { kind: 'filter', filterId: next7Filter.id } }).map((task) => task.id)
    expect(next7Ids).toEqual(expect.arrayContaining([active.id, completedToday.id, completedTomorrow.id, completedLastNext7Day.id]))
    expect(next7Ids).not.toContain(completedOutsideNext7.id)
    expect(next7Ids).not.toContain(completedElsewhere.id)
    expect(database.listTasks({ scope: { kind: 'list', listId: list.id }, includeCompleted: true, limit: 1 }).map((task) => task.id)).toEqual([active.id])
    database.close()
  })

  it('combines task list, tag, date, priority, and status filters', () => {
    const database = createDatabase()
    const list = createList(database, '产品发布')
    const tag = database.createTag('关键路径')
    const today = new Date()
    const localDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-')
    const matching = database.createTask({ title: '发布检查', listId: list.id, tags: [tag.id], localDate, priority: 'high' })
    database.createTask({ title: '其他检查', listId: list.id, localDate, priority: 'low' })

    const filtered = database.search({ kind: 'task', listId: list.id, tagId: tag.id, date: 'today', priority: 'high' })
    expect(filtered.tasks.map((item) => item.id)).toEqual([matching.id])

    database.completeTask(matching.id)
    expect(database.search({ kind: 'task', text: '发布', status: 'completed' }).tasks.map((item) => item.id)).toContain(matching.id)
    database.close()
  })

  it('enforces revision conflicts for autosave', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '初始标题' })
    database.updateTask(task.id, { title: '第一次更新' }, task.revision)
    expect(() => database.updateTask(task.id, { title: '过期写入' }, task.revision)).toThrow('任务已在其他操作中更新')
    database.close()
  })

  it('rejects partial all-day transitions and reversed timed task ranges', () => {
    const database = createDatabase()
    expect(() => database.createTask({
      title: '反向时间',
      startAt: '2026-09-06T10:00:00.000Z',
      dueAt: '2026-09-06T09:00:00.000Z'
    })).toThrow('结束时间不能早于开始时间')

    const task = database.createTask({ title: '定时任务', dueAt: '2026-09-06T10:00:00.000Z' })
    expect(() => database.updateTask(task.id, { allDay: true }, task.revision)).toThrow('全天任务需要有效的本地日期')
    expect(() => database.updateTask(task.id, {
      startAt: '2026-09-06T10:00:00.000Z',
      dueAt: '2026-09-06T09:00:00.000Z',
      allDay: false,
      localDate: null
    }, task.revision)).toThrow('结束时间不能早于开始时间')
    database.close()
  })

  it('restores soft-deleted tasks and permanently clears trash on demand', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '待删除任务' })
    database.removeTask(task.id)
    expect(database.listTasks({ scope: { kind: 'smart', view: 'trash' } })).toHaveLength(1)
    database.restoreTask(task.id)
    expect(database.getTask(task.id).status).toBe('active')
    database.removeTask(task.id)
    database.emptyTrash()
    expect(() => database.getTask(task.id)).toThrow('任务不存在')
    database.close()
  })

  it('restores a completed task without changing its original task fields', () => {
    const database = createDatabase()
    const list = createList(database, '项目任务')
    const dueAt = '2026-07-21T09:00:00.000Z'
    const task = database.createTask({
      title: '准备周报',
      listId: list.id,
      dueAt,
      priority: 'high'
    })

    const completed = database.completeTask(task.id)
    expect(completed.status).toBe('completed')

    const restored = database.restoreTask(task.id)
    expect(restored).toMatchObject({
      status: 'active',
      completedAt: null,
      listId: list.id,
      dueAt,
      priority: 'high'
    })
    database.close()
  })

  it('advances a recurring task after completion', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '每日复盘',
      dueAt: '2026-07-14T13:00:00.000Z',
      repeatRule: { rrule: 'FREQ=DAILY;INTERVAL=1;COUNT=3', mode: 'scheduled' }
    })
    const next = database.completeTask(task.id)
    expect(next.status).toBe('active')
    expect(next.dueAt).not.toBe(task.dueAt)
    database.close()
  })

  it('enforces five task levels, rejects cycles, and moves a whole subtree atomically', () => {
    const database = createDatabase()
    const source = createList(database, '来源')
    const target = createList(database, '目标')
    const section = database.createSection(source.id, '进行中')
    const root = database.createTask({ title: '一级', listId: source.id, sectionId: section.id })
    const second = database.createTask({ title: '二级', parentTaskId: root.id })
    const third = database.createTask({ title: '三级', parentTaskId: second.id })
    const fourth = database.createTask({ title: '四级', parentTaskId: third.id })
    const fifth = database.createTask({ title: '五级', parentTaskId: fourth.id })
    expect(fifth.parentPath.map((item) => item.title)).toEqual(['一级', '二级', '三级', '四级'])
    expect(() => database.createTask({ title: '第六级', parentTaskId: fifth.id })).toThrow('最多支持五级')
    expect(() => database.relocateTask({ taskId: root.id, parentTaskId: fifth.id, expectedRevision: root.revision })).toThrow('不能形成循环')
    const branch = database.createTask({ title: '两级分支', listId: source.id })
    database.createTask({ title: '分支子任务', parentTaskId: branch.id })
    expect(() => database.relocateTask({ taskId: branch.id, parentTaskId: fourth.id, expectedRevision: branch.revision })).toThrow('最多支持五级')

    const moved = database.relocateTask({ taskId: root.id, listId: target.id, sectionId: null, expectedRevision: root.revision })
    expect(moved.listId).toBe(target.id)
    expect(database.getTask(fifth.id)).toMatchObject({ listId: target.id, sectionId: null })
    database.close()
  })

  it('keeps check-item IDs stable and completes a task when every item is checked', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '发布', checkItems: [{ title: '测试', completed: false, position: 1 }, { title: '发布说明', completed: false, position: 2 }] })
    const existing = task.checkItems[0]
    const second = task.checkItems[1]
    const renamed = database.updateCheckItem(existing.id, { title: '回归测试' })
    expect(renamed).toMatchObject({ id: existing.id, title: '回归测试' })
    expect(database.reorderCheckItems(task.id, [second.id, existing.id]).map((item) => item.id)).toEqual([second.id, existing.id])
    database.updateCheckItem(existing.id, { completed: true })
    expect(database.getTask(task.id).status).toBe('active')
    database.updateCheckItem(second.id, { completed: true })
    expect(database.getTask(task.id).status).toBe('completed')
    database.close()
  })

  it('moves tasks and notes to the ungrouped area when a section is deleted', () => {
    const database = createDatabase()
    const section = database.createSection('inbox', '临时栏目')
    const task = database.createTask({ title: '栏目任务', sectionId: section.id })
    const note = database.createNote({ title: '栏目笔记', sectionId: section.id })
    database.removeSection(section.id)
    expect(database.getTask(task.id).sectionId).toBeNull()
    expect(database.getNote(note.id).sectionId).toBeNull()
    database.close()
  })

  it('completes a non-recurring subtree but restores only the selected parent', () => {
    const database = createDatabase()
    const parent = database.createTask({ title: '父任务' })
    const child = database.createTask({ title: '子任务', parentTaskId: parent.id })
    database.completeTask(parent.id)
    expect(database.getTask(parent.id).status).toBe('completed')
    expect(database.getTask(child.id).status).toBe('completed')
    database.restoreTask(parent.id)
    expect(database.getTask(parent.id).status).toBe('active')
    expect(database.getTask(child.id).status).toBe('completed')
    database.close()
  })

  it('deletes and restores a subtree with each task previous status', () => {
    const database = createDatabase()
    const parent = database.createTask({ title: '父任务' })
    const activeChild = database.createTask({ title: '未完成子任务', parentTaskId: parent.id })
    const completedChild = database.createTask({ title: '已完成子任务', parentTaskId: parent.id })
    const alreadyDeletedChild = database.createTask({ title: '此前已删除子任务', parentTaskId: parent.id })
    database.completeTask(completedChild.id)
    database.removeTask(alreadyDeletedChild.id)
    database.removeTask(parent.id)
    expect(database.getTask(activeChild.id).status).toBe('deleted')
    database.restoreTask(parent.id)
    expect(database.getTask(parent.id).status).toBe('active')
    expect(database.getTask(activeChild.id).status).toBe('active')
    expect(database.getTask(completedChild.id).status).toBe('completed')
    expect(database.getTask(alreadyDeletedChild.id).status).toBe('deleted')
    database.restoreTask(alreadyDeletedChild.id)
    expect(database.getTask(alreadyDeletedChild.id).status).toBe('active')
    database.close()
  })

  it('does not cascade recurring parent completion into child series', () => {
    const database = createDatabase()
    const parent = database.createTask({ title: '每周计划', dueAt: '2026-07-14T09:00:00.000Z', repeatRule: { rrule: 'FREQ=WEEKLY;COUNT=3', mode: 'scheduled' } })
    const child = database.createTask({ title: '独立子周期', parentTaskId: parent.id, dueAt: '2026-07-14T10:00:00.000Z', repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' } })
    database.completeTask(parent.id, null, true)
    expect(database.getTask(child.id)).toMatchObject({ status: 'active', dueAt: child.dueAt })
    database.close()
  })

  it('supports two-level tags, filter preview, and per-scope view preferences', () => {
    const database = createDatabase()
    const list = createList(database, '发布计划')
    const parent = database.createTag('场景')
    const child = database.createTag('电脑前', '#3974F6', parent.id)
    const matching = database.createTask({ title: '近期发布', listId: list.id, priority: 'high', tags: [child.id] })
    const expression: FilterExpression = { kind: 'group', operator: 'and', children: [
      { kind: 'condition', field: 'list', operator: 'any-of', value: [list.id] },
      { kind: 'condition', field: 'tag', operator: 'all', value: [child.id] },
      { kind: 'condition', field: 'priority', operator: 'any-of', value: ['high'] }
    ] }
    const filter = database.createFilter('发布重点', expression)
    expect(database.previewFilter(expression).map((task) => task.id)).toEqual([matching.id])
    expect(database.listTasks({ scope: { kind: 'filter', filterId: filter.id } }).map((task) => task.id)).toEqual([matching.id])
    expect(database.updateViewPreference({ kind: 'list', listId: list.id }, { layout: 'board', timelineScale: 'week', groupMode: 'custom', sortDirection: 'desc' })).toMatchObject({ layout: 'board', timelineScale: 'week', groupMode: 'custom', sortDirection: 'desc' })
    expect(database.getViewPreference({ kind: 'smart', view: 'today' })).toMatchObject({ timelineScale: 'day' })
    expect(database.updateViewPreference({ kind: 'smart', view: 'today' }, { timelineScale: 'week' })).toMatchObject({ timelineScale: 'week' })
    expect(database.getViewPreference({ kind: 'smart', view: 'inbox' })).toMatchObject({ timelineScale: 'day' })
    database.removeTag(parent.id)
    expect(database.getTags().find((tag) => tag.id === child.id)?.parentTagId).toBeNull()
    database.close()
  })

  it('separates completed and abandoned task filters', () => {
    const database = createDatabase()
    const completed = database.createTask({ title: '正常完成' })
    const abandoned = database.createTask({ title: '决定不做' })
    database.completeTask(completed.id)
    database.abandonTask(abandoned.id)
    const completedExpression: FilterExpression = { kind: 'condition', field: 'status', operator: 'is', value: 'completed' }
    const abandonedExpression: FilterExpression = { kind: 'condition', field: 'status', operator: 'is', value: 'abandoned' }

    expect(database.previewFilter(completedExpression).map((task) => task.id)).toEqual([completed.id])
    expect(database.previewFilter(abandonedExpression).map((task) => task.id)).toEqual([abandoned.id])
    database.close()
  })

  it('rejects task scopes whose referenced entity no longer exists', () => {
    const database = createDatabase()
    expect(() => database.listTasks({ scope: { kind: 'list', listId: 'missing-list' } })).toThrow('清单不存在')
    expect(() => database.listTasks({ scope: { kind: 'folder', folderId: 'missing-folder' } })).toThrow('文件夹不存在')
    expect(() => database.listTasks({ scope: { kind: 'tag', tagId: 'missing-tag' } })).toThrow('标签不存在')
    expect(() => database.listTasks({ scope: { kind: 'filter', filterId: 'missing-filter' } })).toThrow('过滤器不存在')
    database.close()
  })

  it('supports an explicit preflight phase before upgrading an old database', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v1-preflight-'))
    directories.push(directory)
    const file = join(directory, 'doit.db')
    createV1Database(file).close()
    const database = new DoitDatabase(file, true, false)
    expect(database.schemaVersion()).toBe(1)
    database.migrateToLatest()
    expect(database.schemaVersion()).toBe(15)
    database.close()
  })

  it('keeps abandoned tasks separate and restores them to active', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '停止推进' })
    expect(database.abandonTask(task.id).status).toBe('abandoned')
    expect(database.listTasks({ scope: { kind: 'smart', view: 'abandoned' } }).map((item) => item.id)).toEqual([task.id])
    expect(database.listTasks({ scope: { kind: 'smart', view: 'completed' } })).toHaveLength(0)
    expect(database.restoreTask(task.id)).toMatchObject({ status: 'active', abandonedAt: null })
    database.close()
  })

  it('stores a complete task template snapshot and applies safe overrides', () => {
    const database = createDatabase()
    const list = createList(database, '项目')
    const tag = database.createTag('交付')
    const task = database.createTask({
      title: '发布版本', listId: list.id, descriptionText: '检查发布说明', priority: 'high', localDate: '2026-07-20', allDay: true,
      estimatedFocusMinutes: 50, tags: [tag.id], checkItems: [{ title: '验收', completed: false, position: 1 }], reminders: [{ offsetMinutes: -10, triggerAt: null }]
    })
    const template = database.createTemplate('发布模板', task.id)
    expect(template.snapshot).toMatchObject({ title: task.title, listId: list.id, priority: 'high', estimatedFocusMinutes: 50, tags: [tag.id] })
    expect(database.createTaskFromTemplate(template.id, { title: '发布补丁', listId: 'inbox' })).toMatchObject({ title: '发布补丁', listId: 'inbox', priority: 'high', estimatedFocusMinutes: 50 })
    database.close()
  })

  it('duplicates the complete task subtree and keeps relation snapshots independent', () => {
    const database = createDatabase()
    const list = createList(database, '副本清单')
    const tag = database.createTag('副本标签', '#3974F6')
    const source = database.createTask({
      title: '父任务', listId: list.id, priority: 'high', localDate: '2026-08-20', allDay: true,
      description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '保留正文' }] }] }, descriptionText: '保留正文',
      tags: [tag.id], checkItems: [{ title: '检查项', completed: false, position: 1 }], reminders: [{ offsetMinutes: 10, triggerAt: null }]
    })
    database.createTask({ title: '子任务', parentTaskId: source.id })
    const duplicate = database.duplicateTask(source.id)
    expect(duplicate).toMatchObject({ title: source.title, priority: 'high', localDate: '2026-08-20', descriptionText: '保留正文' })
    expect(duplicate.id).not.toBe(source.id)
    expect(duplicate.tags.map((item) => item.id)).toEqual([tag.id])
    expect(duplicate.checkItems.map((item) => item.title)).toEqual(['检查项'])
    expect(duplicate.reminders).toHaveLength(1)
    expect(database.listTasks({ scope: { kind: 'list', listId: list.id } }).find((item) => item.parentTaskId === duplicate.id)?.title).toBe('子任务')
    database.close()
  })

  it('creates an active duplicate from a completed source but rejects trash', () => {
    const database = createDatabase()
    const completed = database.completeTask(database.createTask({ title: '已完成来源' }).id)
    expect(database.duplicateTask(completed.id)).toMatchObject({ title: '已完成来源', status: 'active' })
    const deleted = database.createTask({ title: '回收站来源' })
    database.removeTask(deleted.id)
    expect(() => database.duplicateTask(deleted.id)).toThrow('不能复制回收站任务')
    database.close()
  })

  it('keeps all-day recurrence semantics across a daylight-saving boundary', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '跨夏令时重复',
      allDay: true,
      localDate: '2026-03-07',
      dueAt: '2026-03-09T03:59:59.999Z',
      timezone: 'America/New_York',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' },
      checkItems: [{ title: '每日步骤', completed: true, position: 0 }]
    })

    expect(database.completeTask(task.id)).toMatchObject({
      status: 'active',
      allDay: true,
      localDate: '2026-03-08',
      startAt: null,
      dueAt: '2026-03-10T03:59:59.999Z'
    })
    expect(database.getTask(task.id).checkItems[0].completed).toBe(false)
    expect(database.taskOccurrenceExceptions(task.id)).toEqual([
      { occurrenceKey: '2026-03-07T05:00:00.000Z', completedAt: expect.any(String), deletedAt: null, overrideStartAt: null, overrideDueAt: null, overrideAllDay: null, overrideLocalDate: null }
    ])
    database.skipTaskOccurrence(task.id, '2026-03-08T05:00:00.000Z')
    expect(database.getTask(task.id)).toMatchObject({
      status: 'active', localDate: '2026-03-09', dueAt: '2026-03-11T03:59:59.999Z'
    })
    database.close()
  })

  it('honors recurrence COUNT and skips processed future occurrences while advancing', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '有限重复',
      startAt: '2026-07-16T01:00:00.000Z',
      dueAt: '2026-07-16T02:00:00.000Z',
      timezone: 'Asia/Shanghai',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' }
    })
    database.skipTaskOccurrence(task.id, '2026-07-17T01:00:00.000Z')

    expect(database.completeTask(task.id)).toMatchObject({ startAt: '2026-07-18T01:00:00.000Z', status: 'active' })
    expect(database.completeTask(task.id)).toMatchObject({ status: 'completed' })
    expect(database.calendarRange('2026-07-16T00:00:00.000Z', '2026-07-25T00:00:00.000Z')).toHaveLength(0)
    database.close()
  })

  it('converts a task into a same-list note while retaining the source in trash', () => {
    const database = createDatabase()
    const list = createList(database, '转换清单')
    const tag = database.createTag('转换标签', '#3974F6')
    const task = database.createTask({ title: '待转换', listId: list.id, descriptionText: '任务正文', tags: [tag.id], reminders: [{ offsetMinutes: 5, triggerAt: null }] })
    const note = database.convertTaskToNote(task.id, task.revision)
    expect(note).toMatchObject({ title: '待转换', listId: list.id, contentText: '任务正文' })
    expect(note.tags.map((item) => item.id)).toEqual([tag.id])
    expect(database.getTask(task.id).status).toBe('deleted')
    expect(database.getLists().lists.find((item) => item.id === list.id)?.contentType).toBe('mixed')
    expect(database.restoreTask(task.id).status).toBe('active')
    database.close()
  })

  it('reference-counts shared task attachment assets', () => {
    const database = createDatabase()
    const firstTask = database.createTask({ title: '任务一' })
    const secondTask = database.createTask({ title: '任务二' })
    const asset = database.createAsset({ kind: 'attachment', relativePath: 'attachment/shared.pdf', originalName: 'shared.pdf', mimeType: 'application/pdf', size: 10, sha256: 'a'.repeat(64) })
    const first = database.attachAssetToTask(firstTask.id, asset.id, 'shared.pdf')
    const second = database.attachAssetToTask(secondTask.id, asset.id, 'shared.pdf')
    expect(() => database.removeAsset(asset.id)).toThrow('附件仍被任务引用')
    expect(database.removeTaskAttachment(first.id)).toMatchObject({ taskId: firstTask.id, asset: null })
    expect(database.getAsset(asset.id).id).toBe(asset.id)
    expect(database.removeTaskAttachment(second.id).asset?.id).toBe(asset.id)
    expect(() => database.getAsset(asset.id)).toThrow('资源不存在')
    database.close()
  })

  it('reclaims unreferenced attachment assets when trash is emptied', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '待永久删除' })
    const asset = database.createAsset({ kind: 'attachment', relativePath: 'attachment/trash.pdf', originalName: 'trash.pdf', mimeType: 'application/pdf', size: 10, sha256: 'b'.repeat(64) })
    database.attachAssetToTask(task.id, asset.id, 'trash.pdf')
    database.removeTask(task.id)

    expect(database.emptyTrash().map((item) => item.id)).toEqual([asset.id])
    expect(() => database.getAsset(asset.id)).toThrow('资源不存在')
    database.close()
  })

  it('persists focus timestamps and records only focus phases', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '专注实现' })
    const session = database.startFocus({ mode: 'pomodoro', linkKind: 'task', linkId: task.id, targetSeconds: 60 })
    expect(database.currentFocus()).toMatchObject({ id: session.id, linkedTitle: task.title, status: 'running' })
    expect(database.pauseFocus().status).toBe('paused')
    expect(database.resumeFocus().status).toBe('running')
    const targetEnd = new Date(Date.parse(session.startedAt) + 60_000).toISOString()
    expect(database.finishFocus(undefined, { endedAt: targetEnd, durationSeconds: 60 })).toMatchObject({ linkedId: task.id, linkedTitle: task.title, endedAt: targetEnd, durationSeconds: 60, pomodoroCount: 1 })
    const rest = database.startFocus({ mode: 'pomodoro', phase: 'short-break', targetSeconds: 60 })
    expect(database.finishFocus()).toBeNull()
    expect(database.currentFocus()).toBeNull()
    expect(rest.phase).toBe('short-break')
    expect(database.startFocus({ mode: 'stopwatch', phase: 'long-break' }).phase).toBe('focus')
    const immediateStopwatch = database.finishFocus()!
    expect(immediateStopwatch).toMatchObject({ mode: 'stopwatch', durationSeconds: 1, pomodoroCount: 0 })
    expect(Date.parse(immediateStopwatch.endedAt) - Date.parse(immediateStopwatch.startedAt)).toBeGreaterThanOrEqual(1000)
    database.close()
  })

  it('separates start-based focus statistics from calendar overlap boundaries', () => {
    const database = createDatabase()
    database.addFocusRecord({
      mode: 'stopwatch',
      startedAt: '2026-07-16T23:30:00.000Z',
      endedAt: '2026-07-17T00:00:00.000Z',
      durationSeconds: 1800
    })
    const overlapping = database.addFocusRecord({
      mode: 'stopwatch',
      startedAt: '2026-07-16T23:59:00.000Z',
      endedAt: '2026-07-17T00:01:00.000Z',
      durationSeconds: 120
    })
    const inside = database.addFocusRecord({
      mode: 'pomodoro',
      startedAt: '2026-07-17T00:01:00.000Z',
      endedAt: '2026-07-17T00:02:00.000Z',
      durationSeconds: 60
    })

    expect(database.listFocusRecords('2026-07-17T00:00:00.000Z', '2026-07-18T00:00:00.000Z').map((record) => record.id)).toEqual([inside.id])
    expect(database.focusStats('2026-07-17T00:00:00.000Z', '2026-07-18T00:00:00.000Z')).toMatchObject({ totalSeconds: 60, sessionCount: 1 })
    expect(database.calendarEntries('2026-07-17T00:00:00.000Z', '2026-07-18T00:00:00.000Z', { tasks: false, habits: false, focus: true }).map((entry) => entry.id)).toEqual([`focus:${inside.id}`, `focus:${overlapping.id}`])
    database.close()
  })

  it('counts stored tomatoes instead of stopwatch records in focus statistics', () => {
    const database = createDatabase()
    database.addFocusRecord({
      mode: 'pomodoro',
      startedAt: '2026-07-17T08:00:00.000Z',
      endedAt: '2026-07-17T09:00:00.000Z',
      durationSeconds: 3600,
      pomodoroCount: 3
    })
    database.addFocusRecord({
      mode: 'stopwatch',
      startedAt: '2026-07-17T09:00:00.000Z',
      endedAt: '2026-07-17T10:00:00.000Z',
      durationSeconds: 3600,
      pomodoroCount: 0
    })

    expect(database.focusStats('2026-07-17T00:00:00.000Z', '2026-07-18T00:00:00.000Z')).toMatchObject({
      totalSeconds: 7200,
      sessionCount: 3,
      daily: [{ seconds: 7200, sessions: 3 }]
    })
    database.close()
  })

  it('evaluates weekly habit targets by completed calendar weeks', () => {
    const database = createDatabase()
    const habit = database.createHabit({ name: '运动', frequency: { type: 'weekly', target: 2, daysOfWeek: [] } })
    for (const date of ['2026-06-01', '2026-06-03', '2026-06-08', '2026-06-10']) database.setHabitCheckIn(habit.id, date, 1)
    expect(database.habitStats(habit.id, '2026-06-01', '2026-06-15')).toMatchObject({ completedDays: 4, bestStreak: 2 })
    database.close()
  })

  it('keeps cumulative habit totals and streaks outside the requested heatmap range', () => {
    const database = createDatabase()
    const habit = database.createHabit({
      name: '跨年阅读',
      checkInMode: 'manual',
      targetAmount: 1,
      frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2025-12-30', endDate: '2026-01-01' }
    })
    database.setHabitCheckIn(habit.id, '2025-12-30', 2)
    database.setHabitCheckIn(habit.id, '2025-12-31', 3)
    database.setHabitCheckIn(habit.id, '2026-01-01', 4)

    expect(database.habitStats(habit.id, '2026-01-01', '2026-01-02')).toMatchObject({
      completedDays: 1,
      bestStreak: 3,
      totalAmount: 9,
      checkIns: [expect.objectContaining({ localDate: '2026-01-01' })]
    })
    database.close()
  })

  it('rejects check-ins outside a habit schedule or after archival', () => {
    const database = createDatabase()
    const habit = database.createHabit({ name: '周一复盘', frequency: { type: 'specific-days', target: 1, daysOfWeek: [1], startDate: '2026-07-01', endDate: null } })
    expect(() => database.setHabitCheckIn(habit.id, '2026-07-14', 1)).toThrow('该日期不能打卡')
    database.archiveHabit(habit.id)
    expect(() => database.setHabitCheckIn(habit.id, '2026-07-13', 1)).toThrow('已归档习惯不能新增打卡')
    database.close()
  })

  it('keeps habit calendar entries inside the exclusive range end', () => {
    const database = createDatabase()
    const habit = database.createHabit({ name: '阅读', frequency: { type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-07-01', endDate: null } })
    database.setHabitCheckIn(habit.id, '2026-07-03', 1)

    const entries = database.calendarEntries(
      new Date(2026, 6, 1).toISOString(),
      new Date(2026, 6, 3).toISOString(),
      { tasks: false, habits: true, focus: false }
    )

    expect(entries.map((entry) => entry.start)).toEqual(['2026-07-01T09:00:00', '2026-07-02T09:00:00'])
    expect(entries.some((entry) => entry.id === `habit:${habit.id}:2026-07-03`)).toBe(false)
    database.close()
  })

  it('schedules interval habits from their local start-date anchor', () => {
    const database = createDatabase()
    const habit = database.createHabit({ name: '隔天复盘', frequency: { type: 'interval', target: 1, daysOfWeek: [], intervalDays: 2, startDate: '2026-07-01', endDate: null } })

    const entries = database.calendarEntries(
      new Date(2026, 6, 1).toISOString(),
      new Date(2026, 6, 6).toISOString(),
      { tasks: false, habits: true, focus: false }
    )

    expect(entries.map((entry) => entry.id)).toEqual([
      `habit:${habit.id}:2026-07-01`,
      `habit:${habit.id}:2026-07-03`,
      `habit:${habit.id}:2026-07-05`
    ])
    expect(() => database.setHabitCheckIn(habit.id, '2026-07-02', 1)).toThrow('该日期不能打卡')
    database.close()
  })

  it('stops weekly habit reminders after the weekly target is met', () => {
    const database = createDatabase()
    const habit = database.createHabit({ name: '运动', frequency: { type: 'weekly', target: 2, daysOfWeek: [] }, reminderTimes: ['09:00'] })
    database.setHabitCheckIn(habit.id, '2026-07-13', 1)
    database.setHabitCheckIn(habit.id, '2026-07-15', 1)
    const candidates = database.habitReminderCandidates(new Date('2026-07-16T08:00:00+08:00'))
    expect(candidates.some((item) => item.habitId === habit.id)).toBe(false)
    database.close()
  })

  it('surfaces check-item reminders and persists their fired state', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '发布', checkItems: [{ title: '验收', completed: false, position: 1, reminderAt: '2026-07-16T08:00:00.000Z' }] })
    const candidate = database.reminderCandidates().find((item) => item.kind === 'check-item')!
    expect(candidate).toMatchObject({ taskId: task.id, checkItemId: task.checkItems[0].id })
    database.markReminderFired(candidate.reminderId)
    expect(database.reminderCandidates().find((item) => item.reminderId === candidate.reminderId)?.firedAt).not.toBeNull()
    database.close()
  })

  it('rearms relative reminders when a task is rescheduled without replacing its reminders', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '改期发布',
      dueAt: '2026-07-16T08:00:00.000Z',
      reminders: [
        { offsetMinutes: -10, triggerAt: null },
        { offsetMinutes: null, triggerAt: '2026-07-16T07:30:00.000Z' }
      ]
    })
    const initialCandidates = database.reminderCandidates().filter((item) => item.taskId === task.id)
    const relative = initialCandidates.find((item) => item.offsetMinutes !== null)!
    const absolute = initialCandidates.find((item) => item.triggerAt !== null)!
    database.markReminderFired(relative.reminderId)
    database.markReminderFired(absolute.reminderId)

    const rescheduled = database.updateTask(task.id, { dueAt: '2026-07-17T08:00:00.000Z' }, task.revision)
    const afterReschedule = database.reminderCandidates().filter((item) => item.taskId === task.id)
    expect(afterReschedule.find((item) => item.reminderId === relative.reminderId)).toMatchObject({ firedAt: null, snoozedUntil: null })
    expect(afterReschedule.find((item) => item.reminderId === absolute.reminderId)?.firedAt).not.toBeNull()

    database.snoozeReminder(relative.reminderId, 10)
    const rescheduledAgain = database.updateTask(task.id, { dueAt: '2026-07-18T08:00:00.000Z' }, rescheduled.revision)
    expect(rescheduledAgain.dueAt).toBe('2026-07-18T08:00:00.000Z')
    expect(database.reminderCandidates().find((item) => item.reminderId === relative.reminderId)).toMatchObject({ firedAt: null, snoozedUntil: null })
    database.close()
  })

  it('rearms only relative reminders when a recurring task advances', () => {
    const database = createDatabase()
    const task = database.createTask({
      title: '每日发布',
      dueAt: '2026-09-06T09:00:00.000Z',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=2', mode: 'scheduled' },
      reminders: [
        { offsetMinutes: -10, triggerAt: null },
        { offsetMinutes: null, triggerAt: '2026-09-06T08:30:00.000Z' }
      ],
      checkItems: [{ title: '检查版本', completed: true, position: 1, reminderAt: '2026-09-06T08:45:00.000Z' }]
    })
    const initial = database.reminderCandidates().filter((item) => item.taskId === task.id)
    const relative = initial.find((item) => item.kind === 'task' && item.offsetMinutes !== null)!
    const absolute = initial.find((item) => item.kind === 'task' && item.triggerAt !== null)!
    const checkItem = database.getTask(task.id).checkItems[0]
    database.updateCheckItem(checkItem.id, { completed: false })
    const checkReminder = database.reminderCandidates().find((item) => item.checkItemId === checkItem.id)!
    for (const reminder of [relative, absolute, checkReminder]) database.markReminderFired(reminder.reminderId)
    database.updateCheckItem(checkItem.id, { completed: true })

    const advanced = database.completeTask(task.id, '2026-09-06T09:00:00.000Z')
    expect(advanced.dueAt).toBe('2026-09-07T09:00:00.000Z')
    expect(advanced.checkItems[0].completed).toBe(false)
    const candidates = database.reminderCandidates().filter((item) => item.taskId === task.id)
    expect(candidates.find((item) => item.reminderId === relative.reminderId)?.firedAt).toBeNull()
    expect(candidates.find((item) => item.reminderId === absolute.reminderId)?.firedAt).not.toBeNull()
    expect(candidates.find((item) => item.reminderId === checkReminder.reminderId)?.firedAt).not.toBeNull()
    database.close()
  })

  it('moves a section and all of its contents to a compatible list', () => {
    const database = createDatabase()
    const source = createList(database, '来源', { contentType: 'task' })
    const target = createList(database, '目标', { contentType: 'task' })
    const noteOnly = createList(database, '笔记', { contentType: 'note' })
    const section = database.createSection(source.id, '进行中')
    const task = database.createTask({ title: '栏目任务', listId: source.id, sectionId: section.id })

    expect(() => database.moveSection(section.id, noteOnly.id)).toThrow('目标清单仅支持笔记')
    expect(database.moveSection(section.id, target.id)).toMatchObject({ id: section.id, listId: target.id })
    expect(database.getTask(task.id)).toMatchObject({ listId: target.id, sectionId: section.id })
    expect(database.getSections(source.id)).toEqual([])
    expect(database.getSections(target.id).map((item) => item.id)).toContain(section.id)
    database.close()
  })

  it('records task lifecycle activity, paginates stably, and retains snapshots after permanent deletion', () => {
    const database = createDatabase()
    const list = createList(database, '动态清单')
    const parent = database.createTask({ title: '父任务', listId: list.id })
    const child = database.createTask({ title: '子任务', listId: list.id, parentTaskId: parent.id })

    database.completeTask(parent.id)
    database.restoreTask(parent.id)
    database.removeTask(child.id)

    const firstPage = database.listActivities(list.id, undefined, 3)
    const secondPage = database.listActivities(list.id, firstPage.nextCursor ?? undefined, 3)
    expect(firstPage.nextCursor).not.toBeNull()
    expect(new Set([...firstPage.items, ...secondPage.items].map((item) => item.id)).size).toBe(firstPage.items.length + secondPage.items.length)
    expect(database.listActivities(list.id).items.filter((item) => item.action === 'completed').map((item) => item.taskId)).toEqual(expect.arrayContaining([parent.id, child.id]))

    database.emptyTrash()
    const deletedSnapshot = database.listActivities(list.id).items.find((item) => item.taskId === child.id && item.action === 'deleted')
    expect(deletedSnapshot).toMatchObject({ taskTitle: '子任务', taskExists: false })
    database.close()
  })

  it('clears activity when its list is deleted', () => {
    const database = createDatabase()
    const list = createList(database, '待删除清单')
    database.createTask({ title: '会被清理的动态', listId: list.id })
    expect(database.listActivities(list.id).items).toHaveLength(1)
    database.removeList(list.id)
    const raw = new Database(database.filePath, { readonly: true })
    expect((raw.prepare('SELECT COUNT(*) AS count FROM list_activities WHERE list_id = ?').get(list.id) as { count: number }).count).toBe(0)
    raw.close()
    database.close()
  })
})
