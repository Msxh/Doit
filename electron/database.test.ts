// @vitest-environment node
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { DoitDatabase } from './database'
import type { CreateListInput } from '../src/shared/types'

const directories: string[] = []

function createDatabase() {
  const directory = mkdtempSync(join(tmpdir(), 'doit-test-'))
  directories.push(directory)
  return new DoitDatabase(join(directory, 'doit.db'))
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

afterEach(() => {
  while (directories.length) rmSync(directories.pop()!, { recursive: true, force: true })
})

describe('DoitDatabase', () => {
  it('creates the system inbox without sample tasks', () => {
    const database = createDatabase()
    expect(database.getLists().lists.find((list) => list.id === 'inbox')).toBeTruthy()
    expect(database.listTasks({ view: 'all' })).toEqual([])
    expect(database.schemaVersion()).toBe(2)
    expect(database.getLists().lists.find((list) => list.id === 'inbox')).toMatchObject({ contentType: 'mixed', viewType: 'list', smartVisibility: 'all' })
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
    expect(database.schemaVersion()).toBe(2)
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

  it('upgrades a copied v1 backup when it is opened after restore', () => {
    const directory = mkdtempSync(join(tmpdir(), 'doit-v1-backup-'))
    directories.push(directory)
    const source = join(directory, 'backup.db')
    createV1Database(source).close()
    const target = join(directory, 'doit.db')
    copyFileSync(source, target)
    const database = new DoitDatabase(target)
    expect(database.schemaVersion()).toBe(2)
    expect(database.getLists().lists.find((list) => list.id === 'inbox')?.contentType).toBe('mixed')
    database.close()
  })

  it('searches indexed task text and list names', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '完成季度复盘', descriptionText: '整理销售数据' })
    const list = createList(database, '季度项目')
    expect(database.search({ kind: 'task', text: '季度' }).tasks.map((item) => item.id)).toContain(task.id)
    expect(database.search({ kind: 'list', text: '项目' }).lists.map((item) => item.id)).toContain(list.id)
    database.close()
  })

  it('persists list settings and enforces content compatibility', () => {
    const database = createDatabase()
    const noteList = createList(database, '笔记清单', { contentType: 'note' })
    expect(database.getLists().lists.find((list) => list.id === noteList.id)).toMatchObject({ contentType: 'note', viewType: 'list', smartVisibility: 'all' })
    expect(() => database.createTask({ title: '不能放入', listId: noteList.id })).toThrow('目标清单仅允许笔记')
    expect(() => database.updateList(noteList.id, { viewType: 'board' })).toThrow('只能使用列表视图')
    expect(() => database.updateList(noteList.id, { smartVisibility: 'list-only' })).toThrow('不能设置智能视图范围')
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

  it('moves list contents to inbox before deleting a custom list', () => {
    const database = createDatabase()
    const list = createList(database, '临时项目')
    const task = database.createTask({ title: '保留任务', listId: list.id })
    database.removeList(list.id)
    expect(database.getTask(task.id).listId).toBe('inbox')
    expect(database.getLists().lists.some((item) => item.id === list.id)).toBe(false)
    database.close()
  })

  it('filters list-only tasks from smart views but keeps recovery and search paths', () => {
    const database = createDatabase()
    const hidden = createList(database, '私密项目', { smartVisibility: 'list-only' })
    const today = new Date().toLocaleDateString('sv-SE')
    const task = database.createTask({ title: '隐藏任务', listId: hidden.id, localDate: today, allDay: true, priority: 'high' })
    expect(database.listTasks({ view: 'all' }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ view: 'today' }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ view: 'next7' }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ view: 'quadrant' }).map((item) => item.id)).not.toContain(task.id)
    expect(database.listTasks({ view: 'all', listId: hidden.id }).map((item) => item.id)).toContain(task.id)
    expect(database.search({ kind: 'task', text: '隐藏任务' }).tasks.map((item) => item.id)).toContain(task.id)
    expect(database.calendarRange(`${today}T00:00:00.000Z`, `${today}T23:59:59.999Z`).map((item) => item.taskId)).not.toContain(task.id)
    database.completeTask(task.id)
    expect(database.listTasks({ view: 'completed' }).map((item) => item.id)).toContain(task.id)
    database.removeTask(task.id)
    expect(database.listTasks({ view: 'trash' }).map((item) => item.id)).toContain(task.id)
    database.close()
  })

  it('calendar range carries list colors and completed occurrence state', () => {
    const database = createDatabase()
    const list = createList(database, '日历项目', { color: '#12AB34' })
    database.createTask({ title: '全天任务', listId: list.id, localDate: '2026-09-06', allDay: true })
    const recurring = database.createTask({
      title: '每日复盘',
      listId: list.id,
      dueAt: '2026-09-06T09:00:00.000Z',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' }
    })
    database.completeTask(recurring.id)

    const items = database.calendarRange('2026-09-06T00:00:00.000Z', '2026-09-07T00:00:00.000Z')
    expect(items.find((item) => item.title === '全天任务')?.listColor).toBe('#12AB34')
    const completedOccurrence = items.find((item) => item.taskId === recurring.id && item.occurrenceKey === '2026-09-06T09:00:00.000Z')
    expect(completedOccurrence?.completed).toBe(true)
    expect(completedOccurrence?.listColor).toBe('#12AB34')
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

    const items = database.calendarRange('2026-09-10T00:00:00.000Z', '2026-09-11T00:00:00.000Z')
    expect(items.map((item) => item.taskId)).toContain(spanning.id)
    expect(items.map((item) => item.taskId)).not.toContain(endingAtStart.id)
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

    expect(database.listTasks({ view: 'all', listId: list.id }).map((task) => task.id)).toEqual([active.id])
    expect(database.listTasks({ view: 'all', listId: list.id, includeCompleted: true }).map((task) => task.id)).toEqual([active.id, ...expectedCompletedIds])
    const todayIds = database.listTasks({ view: 'today', listId: list.id, includeCompleted: true }).map((task) => task.id)
    expect(todayIds).toEqual(expect.arrayContaining([active.id, completedToday.id]))
    expect(todayIds).not.toContain(completedTomorrow.id)
    expect(todayIds).not.toContain(completedElsewhere.id)
    const next7Ids = database.listTasks({ view: 'next7', listId: list.id, includeCompleted: true }).map((task) => task.id)
    expect(next7Ids).toEqual(expect.arrayContaining([active.id, completedToday.id, completedTomorrow.id, completedLastNext7Day.id]))
    expect(next7Ids).not.toContain(completedOutsideNext7.id)
    expect(next7Ids).not.toContain(completedElsewhere.id)
    expect(database.listTasks({ view: 'all', listId: list.id, includeCompleted: true, limit: 1 }).map((task) => task.id)).toEqual([active.id])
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

  it('restores soft-deleted tasks and permanently clears trash on demand', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '待删除任务' })
    database.removeTask(task.id)
    expect(database.listTasks({ view: 'trash' })).toHaveLength(1)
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
})
