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

  it('indexes task and note text for full text search', () => {
    const database = createDatabase()
    const task = database.createTask({ title: '完成季度复盘', descriptionText: '整理销售数据' })
    const note = database.createNote({ title: '会议记录', contentText: '发布节奏与风险' })
    expect(database.search('季度').tasks.map((item) => item.id)).toContain(task.id)
    expect(database.search('风险').notes.map((item) => item.id)).toContain(note.id)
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
