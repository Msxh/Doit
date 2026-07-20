// @vitest-environment node
import { createHash, randomUUID } from 'node:crypto'
import { basename, join } from 'node:path'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import AdmZip from 'adm-zip'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BackupManifest, CreateListInput } from '../src/shared/types'

const electronMocks = vi.hoisted(() => ({ relaunch: vi.fn(), exit: vi.fn() }))
vi.mock('electron', () => ({
  app: { getVersion: () => '0.1.0-test', relaunch: electronMocks.relaunch, exit: electronMocks.exit },
  dialog: { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() },
  shell: { openPath: vi.fn(async () => '') }
}))

import { BackupManager } from './backup'
import { DoitDatabase } from './database'

const directories: string[] = []

afterEach(() => {
  vi.useRealTimers()
  electronMocks.relaunch.mockClear()
  electronMocks.exit.mockClear()
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('BackupManager restore integration', () => {
  it('round-trips a v2 archive with referenced background and avatar assets', async () => {
    const dataDir = createDataDir('doit-backup-v2-')
    const databasePath = join(dataDir, 'doit.db')
    const database = new DoitDatabase(databasePath)
    database.removeSampleWorkspace()
    const list = createList(database, 'v2 恢复验收')
    const original = database.createTask({ title: 'v2 原始任务', listId: list.id, localDate: '2026-08-12', allDay: true })

    const assetData = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00])
    const relativePath = 'background/restore-fixture.png'
    const assetPath = join(dataDir, 'assets', 'background', 'restore-fixture.png')
    mkdirSync(join(dataDir, 'assets', 'background'), { recursive: true })
    writeFileSync(assetPath, assetData)
    const asset = database.createAsset({
      kind: 'background', relativePath, originalName: 'restore-fixture.png', mimeType: 'image/png', size: assetData.byteLength,
      sha256: createHash('sha256').update(assetData).digest('hex')
    })
    const appearance = database.getSettings().appearance!
    database.updateSettings({ appearance: { ...appearance, backgroundAssetId: asset.id } })
    const avatarRelativePath = 'avatar/profile-fixture.png'
    const avatarPath = join(dataDir, 'assets', 'avatar', 'profile-fixture.png')
    mkdirSync(join(dataDir, 'assets', 'avatar'), { recursive: true })
    writeFileSync(avatarPath, assetData)
    const avatar = database.createAsset({
      kind: 'avatar', relativePath: avatarRelativePath, originalName: 'profile-fixture.png', mimeType: 'image/png', size: assetData.byteLength,
      sha256: createHash('sha256').update(assetData).digest('hex')
    })
    database.updateSettings({ profile: { ...database.getSettings().profile!, nickname: '小明', avatarAssetId: avatar.id } })

    const manager = new BackupManager(database, dataDir)
    const archive = await manager.createMigrationProtectionBackup()
    const archiveEntries = new AdmZip(archive).getEntries().map((entry) => entry.entryName)
    expect(archiveEntries).toEqual(expect.arrayContaining(['doit.db', `assets/${relativePath}`, `assets/${avatarRelativePath}`, 'manifest.json']))

    database.updateTask(original.id, { title: 'v2 已被修改' }, original.revision)
    database.createTask({ title: 'v2 备份后新增', listId: list.id })
    await manager.restore(basename(archive))
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(electronMocks.relaunch).toHaveBeenCalledOnce()
    expect(electronMocks.exit).toHaveBeenCalledWith(0)

    BackupManager.recoverInterruptedRestore(dataDir)
    expect(existsSync(join(dataDir, 'restore-state.json'))).toBe(false)
    const restored = new DoitDatabase(databasePath)
    try {
      const tasks = restored.listTasks({ scope: { kind: 'list', listId: list.id }, includeCompleted: true })
      expect(tasks.map((task) => task.title)).toEqual(['v2 原始任务'])
      expect(restored.getSettings().appearance?.backgroundAssetId).toBe(asset.id)
      expect(restored.getSettings().profile).toMatchObject({ nickname: '小明', avatarAssetId: avatar.id })
      expect(restored.getAsset(asset.id)).toMatchObject({ relativePath, sha256: createHash('sha256').update(assetData).digest('hex') })
      expect(existsSync(assetPath)).toBe(true)
      expect(existsSync(avatarPath)).toBe(true)
    } finally { restored.close() }
  })

  it('continues to restore a legacy v1 database-only archive', async () => {
    const dataDir = createDataDir('doit-backup-v1-')
    const databasePath = join(dataDir, 'doit.db')
    const database = new DoitDatabase(databasePath)
    database.removeSampleWorkspace()
    const list = createList(database, 'v1 恢复验收')
    const original = database.createTask({ title: 'v1 原始任务', listId: list.id })
    const snapshot = join(dataDir, 'v1-source.db')
    await database.backupTo(snapshot)

    const manifest: BackupManifest = {
      format: 'doit-backup', version: 1, appVersion: '0.0.1', schemaVersion: database.schemaVersion(), createdAt: '2026-07-17T00:00:00.000Z'
    }
    const archiveName = 'daily-v1-acceptance.doit-backup'
    const archive = new AdmZip()
    archive.addLocalFile(snapshot, '', 'doit.db')
    archive.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
    archive.writeZip(join(dataDir, 'backups', archiveName))

    database.updateTask(original.id, { title: 'v1 已被修改' }, original.revision)
    await new BackupManager(database, dataDir).restore(archiveName)
    await new Promise((resolve) => setTimeout(resolve, 120))
    BackupManager.recoverInterruptedRestore(dataDir)

    const restored = new DoitDatabase(databasePath)
    try {
      expect(restored.listTasks({ scope: { kind: 'list', listId: list.id } }).map((task) => task.title)).toEqual(['v1 原始任务'])
    } finally { restored.close() }
  })

  it('rolls back an interrupted restore after the old database was renamed', () => {
    const dataDir = createDataDir('doit-backup-interrupted-rollback-')
    const token = randomUUID()
    const databasePath = join(dataDir, 'doit.db')
    const rollbackDatabasePath = join(dataDir, `.restore-old-db-${token}`)
    const stagingPath = join(dataDir, `.restore-stage-${token}`)
    mkdirSync(stagingPath)
    const rollback = new DoitDatabase(rollbackDatabasePath)
    rollback.removeSampleWorkspace()
    rollback.createTask({ title: '中断前数据' })
    rollback.close()
    writeFileSync(join(dataDir, 'restore-state.json'), JSON.stringify({
      version: 1, phase: 'old-db-renamed', hadAssets: false, databasePath, assetsPath: join(dataDir, 'assets'), stagingPath,
      rollbackDatabasePath, rollbackAssetsPath: join(dataDir, `.restore-old-assets-${token}`)
    }))

    BackupManager.recoverInterruptedRestore(dataDir)

    expect(existsSync(join(dataDir, 'restore-state.json'))).toBe(false)
    expect(existsSync(rollbackDatabasePath)).toBe(false)
    const recovered = new DoitDatabase(databasePath)
    try { expect(recovered.listTasks({ scope: { kind: 'smart', view: 'all' } }).map((task) => task.title)).toContain('中断前数据') }
    finally { recovered.close() }
  })

  it('finalizes an interrupted restore when the newly installed data is valid', () => {
    const dataDir = createDataDir('doit-backup-interrupted-finalize-')
    const token = randomUUID()
    const databasePath = join(dataDir, 'doit.db')
    const assetsPath = join(dataDir, 'assets')
    const stagingPath = join(dataDir, `.restore-stage-${token}`)
    const rollbackDatabasePath = join(dataDir, `.restore-old-db-${token}`)
    const rollbackAssetsPath = join(dataDir, `.restore-old-assets-${token}`)
    mkdirSync(assetsPath, { recursive: true })
    mkdirSync(stagingPath)
    mkdirSync(rollbackAssetsPath)
    const installed = new DoitDatabase(databasePath)
    installed.removeSampleWorkspace()
    installed.createTask({ title: '已经安装的新数据' })
    installed.close()
    const rollback = new DoitDatabase(rollbackDatabasePath)
    rollback.close()
    writeFileSync(join(dataDir, 'restore-state.json'), JSON.stringify({
      version: 1, phase: 'new-assets-installed', hadAssets: true, databasePath, assetsPath, stagingPath, rollbackDatabasePath, rollbackAssetsPath
    }))

    BackupManager.recoverInterruptedRestore(dataDir)

    expect(existsSync(join(dataDir, 'restore-state.json'))).toBe(false)
    expect(existsSync(stagingPath)).toBe(false)
    expect(existsSync(rollbackDatabasePath)).toBe(false)
    expect(existsSync(rollbackAssetsPath)).toBe(false)
    const recovered = new DoitDatabase(databasePath)
    try { expect(recovered.listTasks({ scope: { kind: 'smart', view: 'all' } }).map((task) => task.title)).toContain('已经安装的新数据') }
    finally { recovered.close() }
  })
})

function createDataDir(prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix))
  directories.push(directory)
  mkdirSync(join(directory, 'backups'), { recursive: true })
  return directory
}

function createList(database: DoitDatabase, name: string, overrides: Partial<CreateListInput> = {}) {
  return database.createList({
    name, folderId: null, color: '#3974F6', icon: 'list', viewType: 'list', contentType: 'task', smartVisibility: 'all', ...overrides
  })
}
