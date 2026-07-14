// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { DoitDatabase } from './database'

const directories: string[] = []

function createDatabase() {
  const directory = mkdtempSync(join(tmpdir(), 'doit-test-'))
  directories.push(directory)
  return new DoitDatabase(join(directory, 'doit.db'))
}

afterEach(() => {
  while (directories.length) rmSync(directories.pop()!, { recursive: true, force: true })
})

describe('DoitDatabase', () => {
  it('creates the system inbox without sample tasks', () => {
    const database = createDatabase()
    expect(database.getLists().lists.find((list) => list.id === 'inbox')).toBeTruthy()
    expect(database.listTasks({ view: 'all' })).toEqual([])
    database.close()
  })

  it('searches indexed task text and list names', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '完成季度复盘', descriptionText: '整理销售数据' })
    const list = database.createList('季度项目')
    expect(database.search({ kind: 'task', text: '季度' }).tasks.map((item) => item.id)).toContain(task.id)
    expect(database.search({ kind: 'list', text: '项目' }).lists.map((item) => item.id)).toContain(list.id)
    database.close()
  })

  it('combines task list, tag, date, priority, and status filters', () => {
    const database = createDatabase()
    const list = database.createList('产品发布')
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
    const list = database.createList('项目任务')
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
