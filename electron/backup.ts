import { createHash, randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { app, dialog } from 'electron'
import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import type { BackupInfoDTO, BackupManifest } from '../src/shared/types'
import { AppException } from './errors'
import { DoitDatabase, LATEST_SCHEMA_VERSION } from './database'
import { inspectAssetFile, validateAssetRelativePath } from './assets'
import { isWindowsReservedPathPart } from './windowsPaths'

const MAX_PAYLOAD_FILES = 999
const MAX_PAYLOAD_BYTES = 950 * 1024 * 1024
const RESTORE_STATE = 'restore-state.json'

type RestorePhase = 'staged' | 'old-db-renamed' | 'old-assets-renamed' | 'new-db-installed' | 'new-assets-installed' | 'verified'

interface RestoreState {
  version: 1
  phase: RestorePhase
  hadAssets: boolean
  databasePath: string
  assetsPath: string
  stagingPath: string
  rollbackDatabasePath: string
  rollbackAssetsPath: string
}

interface StoredAppearance {
  backgroundAssetId?: string | null
  fontAssetId?: string | null
  fontFamily?: string
  [key: string]: unknown
}

interface StoredProfile {
  avatarAssetId?: string | null
  [key: string]: unknown
}

export class BackupManager {
  private readonly backupDir: string
  private readonly assetDir: string

  constructor(private readonly database: DoitDatabase, private readonly dataDir: string) {
    this.backupDir = join(dataDir, 'backups')
    this.assetDir = join(dataDir, 'assets')
    mkdirSync(this.backupDir, { recursive: true })
    mkdirSync(this.assetDir, { recursive: true })
  }

  /** Creates the migration guard before DoitDatabase performs its first writable open. */
  static async createPreflightMigrationProtectionBackup(dataDir: string, databasePath: string, targetSchemaVersion: number): Promise<string | null> {
    if (!existsSync(databasePath) || statSync(databasePath).size === 0) return null
    const source = new Database(databasePath, { readonly: true, fileMustExist: true })
    const temporary = join(dataDir, `.migration-snapshot-${randomUUID()}.db`)
    let sourceVersion = 0
    try {
      const hasMigrations = source.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'").get()
      sourceVersion = hasMigrations ? Number((source.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version?: number }).version ?? 0) : 0
      if (sourceVersion > targetSchemaVersion) throw new AppException('BACKUP_ERROR', '数据库来自更高版本的 Doit，当前版本只能以恢复模式打开')
      if (sourceVersion === targetSchemaVersion) return null
      if (source.pragma('integrity_check', { simple: true }) !== 'ok') throw new AppException('BACKUP_ERROR', '迁移前数据库完整性校验失败')
      await source.backup(temporary)
    } finally { source.close() }

    const backupDir = join(dataDir, 'backups')
    const assetDir = join(dataDir, 'assets')
    mkdirSync(backupDir, { recursive: true }); mkdirSync(assetDir, { recursive: true })
    const destination = join(backupDir, `protection-migration-v${targetSchemaVersion}-${dateKey(new Date())}-${Date.now()}.doit-backup`)
    try {
      const payload: Array<{ path: string; data: Buffer }> = [{ path: 'doit.db', data: readFileSync(temporary) }]
      for (const file of listFiles(assetDir)) payload.push({ path: `assets/${relative(assetDir, file).split(sep).join('/')}`, data: readFileSync(file) })
      assertPayloadQuota(payload.map((item) => ({ path: item.path, size: item.data.byteLength })))
      const manifest: BackupManifest = {
        format: 'doit-backup', version: 2, appVersion: app.getVersion(), schemaVersion: sourceVersion, createdAt: new Date().toISOString(),
        files: payload.map((item) => ({ path: item.path, size: item.data.byteLength, sha256: sha256(item.data) }))
      }
      writeZipAtomically(destination, payload, manifest)
      return destination
    } finally { removeDatabaseSnapshotArtifacts(temporary) }
  }

  static recoverInterruptedRestore(dataDir: string): void {
    const statePath = join(dataDir, RESTORE_STATE)
    if (!existsSync(statePath)) return
    let state: RestoreState
    try { state = JSON.parse(readFileSync(statePath, 'utf8')) as RestoreState }
    catch { throw new AppException('BACKUP_ERROR', '恢复状态日志损坏，请保留数据目录并联系支持') }
    validateRestoreState(dataDir, state)
    if (state.phase === 'verified') {
      cleanupRestore(state, statePath)
      return
    }
    if (state.phase === 'new-assets-installed' && validateInstalledData(state.databasePath, state.assetsPath)) {
      writeRestoreState(statePath, { ...state, phase: 'verified' })
      cleanupRestore({ ...state, phase: 'verified' }, statePath)
      return
    }
    rollbackRestore(state)
    rmSync(state.stagingPath, { recursive: true, force: true })
    rmSync(statePath, { force: true })
    fsyncDirectory(dataDir)
  }

  async runAutomaticBackup(): Promise<void> {
    cleanupOrphanedArchiveSnapshots(this.backupDir)
    const today = dateKey(new Date())
    const backupFiles = listBackupFileNames(this.backupDir)
    const existing = backupFiles.some((file) => file.startsWith(`daily-${today}`))
    if (!existing) await this.createAutomaticBackup('daily', today)
    const week = localWeekStartKey(new Date())
    const weeklyExists = backupFiles.some((file) => file.startsWith(`weekly-${week}`))
    if (!weeklyExists) await this.createAutomaticBackup('weekly', week)
    this.prune('daily', 7)
    this.prune('weekly', 4)
  }

  list(): BackupInfoDTO[] {
    return listBackupFileNames(this.backupDir)
      .map((file) => {
        const stats = statSync(join(this.backupDir, file))
        const kind: BackupInfoDTO['kind'] = file.startsWith('weekly-') ? 'weekly' : file.startsWith('protection-') ? 'protection' : 'daily'
        return { fileName: file, createdAt: stats.birthtime.toISOString(), size: stats.size, kind }
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async export(): Promise<string | null> {
    const result = await dialog.showSaveDialog({
      title: '导出 Doit 完整备份', defaultPath: `Doit-${dateKey(new Date())}.doit-backup`,
      filters: [{ name: 'Doit 备份', extensions: ['doit-backup'] }]
    })
    if (result.canceled || !result.filePath) return null
    await this.writeV2Archive(result.filePath)
    return result.filePath
  }

  async createMigrationProtectionBackup(): Promise<string> {
    const destination = join(this.backupDir, `protection-migration-v${LATEST_SCHEMA_VERSION}-${dateKey(new Date())}-${Date.now()}.doit-backup`)
    await this.writeV2Archive(destination)
    return destination
  }

  health(): boolean { return this.database.integrityCheck() }

  async import(): Promise<boolean> {
    const result = await dialog.showOpenDialog({
      title: '导入 Doit 完整备份', properties: ['openFile'], filters: [{ name: 'Doit 备份', extensions: ['doit-backup'] }]
    })
    if (result.canceled || !result.filePaths[0]) return false
    await this.importArchive(result.filePaths[0])
    return true
  }

  async restore(fileName: string): Promise<boolean> {
    const safeName = basename(fileName)
    if (safeName !== fileName || !isBackupFileName(safeName)) throw new AppException('BACKUP_ERROR', '备份文件名无效')
    const source = join(this.backupDir, safeName)
    if (!existsSync(source)) throw new AppException('BACKUP_ERROR', '备份文件不存在')
    const sourceStats = lstatSync(source)
    if (!sourceStats.isFile() || sourceStats.isSymbolicLink()) throw new AppException('BACKUP_ERROR', '备份文件不是普通文件')
    if (source.endsWith('.doit-backup')) await this.importArchive(source)
    else if (source.endsWith('.db')) {
      this.validateDatabase(source)
      const staging = this.createStagingDirectory()
      try {
        writeFileSync(join(staging, 'doit.db'), readFileSync(source))
        mkdirSync(join(staging, 'assets'), { recursive: true })
        for (const asset of listFiles(this.assetDir)) {
          const destination = join(staging, 'assets', relative(this.assetDir, asset))
          mkdirSync(dirname(destination), { recursive: true }); writeFileSync(destination, readFileSync(asset))
        }
        await this.createFullProtectionBackup()
        await this.installStaging(staging)
      } catch (error) {
        rmSync(staging, { recursive: true, force: true })
        throw error
      }
    } else throw new AppException('BACKUP_ERROR', '不支持的备份文件')
    return true
  }

  private async writeV2Archive(destination: string): Promise<void> {
    const temporary = join(this.backupDir, `archive-${randomUUID()}.db`)
    try {
      await this.database.backupTo(temporary)
      const payload: Array<{ path: string; data: Buffer }> = [{ path: 'doit.db', data: readFileSync(temporary) }]
      const availableAssets = new Map(listFiles(this.assetDir).map((file) => [relative(this.assetDir, file).split(sep).join('/'), file]))
      for (const asset of snapshotAssets(temporary)) {
        const file = availableAssets.get(asset.relativePath)
        if (!file) throw new AppException('BACKUP_ERROR', `资源 ${asset.relativePath} 在备份期间发生变化，请重试`)
        const inspected = inspectAssetFile(file, asset.kind)
        const data = readFileSync(file)
        if (inspected.mimeType !== asset.mimeType || data.byteLength !== asset.size || sha256(data) !== asset.sha256) {
          throw new AppException('BACKUP_ERROR', `资源 ${asset.relativePath} 与数据库快照不一致，请重新导入或重试`)
        }
        payload.push({ path: `assets/${asset.relativePath}`, data })
      }
      assertPayloadQuota(payload.map((item) => ({ path: item.path, size: item.data.byteLength })))
      const manifest: BackupManifest = {
        format: 'doit-backup', version: 2, appVersion: app.getVersion(), schemaVersion: this.database.schemaVersion(), createdAt: new Date().toISOString(),
        files: payload.map((item) => ({ path: item.path, size: item.data.byteLength, sha256: sha256(item.data) }))
      }
      writeZipAtomically(destination, payload, manifest)
    } finally { removeDatabaseSnapshotArtifacts(temporary) }
  }

  private async importArchive(source: string): Promise<void> {
    const sourceStats = statSync(source)
    if (!sourceStats.isFile() || sourceStats.size <= 0 || sourceStats.size > MAX_PAYLOAD_BYTES + 5 * 1024 * 1024) {
      throw new AppException('BACKUP_ERROR', '备份归档大小无效')
    }
    const zip = new AdmZip(source)
    const entries = zip.getEntries()
    const names = new Set<string>()
    for (const entry of entries) {
      const name = entry.entryName
      if (!name || /[\x00-\x1f<>:"|?*]/.test(name) || name.includes('\\') || name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.split('/').some((part) => part === '..' || /[. ]$/.test(part) || isWindowsReservedPathPart(part)) || names.has(name)) throw new AppException('BACKUP_ERROR', '备份包含不安全或重复路径')
      if (isZipSymbolicLink(entry.attr)) throw new AppException('BACKUP_ERROR', '备份包含不支持的符号链接')
      names.add(name)
    }
    const manifestEntry = zip.getEntry('manifest.json')
    const databaseEntry = zip.getEntry('doit.db')
    if (!manifestEntry || !databaseEntry) throw new AppException('BACKUP_ERROR', '备份包缺少必要文件')
    if (manifestEntry.header.size > 5 * 1024 * 1024) throw new AppException('BACKUP_ERROR', '备份清单异常过大')
    const manifest = JSON.parse(manifestEntry.getData().toString('utf8')) as BackupManifest
    if (manifest.format !== 'doit-backup' || ![1, 2].includes(manifest.version)) throw new AppException('BACKUP_ERROR', '不支持的备份格式')
    if (!Number.isInteger(manifest.schemaVersion) || manifest.schemaVersion < 0 || manifest.schemaVersion > LATEST_SCHEMA_VERSION) throw new AppException('BACKUP_ERROR', '备份数据库版本无效或来自更高版本的 Doit')
    const staging = this.createStagingDirectory()
    try {
      if (manifest.version === 1) {
        if (databaseEntry.isDirectory || databaseEntry.header.size <= 0 || databaseEntry.header.size > MAX_PAYLOAD_BYTES) throw new AppException('BACKUP_ERROR', 'v1 备份数据库大小无效')
        writeFileSync(join(staging, 'doit.db'), databaseEntry.getData())
        mkdirSync(join(staging, 'assets'), { recursive: true })
        for (const file of listFiles(this.assetDir)) {
          const destination = join(staging, 'assets', relative(this.assetDir, file))
          mkdirSync(dirname(destination), { recursive: true }); writeFileSync(destination, readFileSync(file))
        }
        repairMissingAssetReferences(join(staging, 'doit.db'), join(staging, 'assets'))
      } else {
        if (!Array.isArray(manifest.files) || !manifest.files.length) throw new AppException('BACKUP_ERROR', 'v2 备份缺少文件清单')
        if (manifest.files.some((file) => typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256))) throw new AppException('BACKUP_ERROR', '备份文件哈希清单无效')
        assertPayloadQuota(manifest.files)
        const declared = new Set(manifest.files.map((item) => item.path))
        if (declared.size !== manifest.files.length) throw new AppException('BACKUP_ERROR', '备份清单包含重复路径')
        const actual = entries.filter((entry) => !entry.isDirectory && entry.entryName !== 'manifest.json').map((entry) => entry.entryName)
        if (actual.length !== declared.size || actual.some((name) => !declared.has(name))) throw new AppException('BACKUP_ERROR', '备份文件清单与归档内容不一致')
        for (const file of manifest.files) {
          validatePayloadPath(file.path)
          const entry = zip.getEntry(file.path)
          if (!entry || entry.isDirectory) throw new AppException('BACKUP_ERROR', `备份缺少 ${file.path}`)
          if (entry.header.size !== file.size) throw new AppException('BACKUP_ERROR', `备份文件 ${file.path} 声明大小不一致`)
          const data = entry.getData()
          if (data.byteLength !== file.size || sha256(data) !== file.sha256) throw new AppException('BACKUP_ERROR', `备份文件 ${file.path} 校验失败`)
          const relativeTarget = file.path === 'doit.db' ? 'doit.db' : file.path
          const target = safeChild(staging, relativeTarget)
          mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, data); fsyncFile(target)
        }
        mkdirSync(join(staging, 'assets'), { recursive: true })
      }
      this.validateDatabase(join(staging, 'doit.db'))
      if (readSchemaVersion(join(staging, 'doit.db')) !== manifest.schemaVersion) throw new AppException('BACKUP_ERROR', '备份清单与数据库版本不一致')
      if (!validateInstalledData(join(staging, 'doit.db'), join(staging, 'assets'))) throw new AppException('BACKUP_ERROR', '备份数据库引用的资源不完整')
      cleanupUnreferencedAssets(join(staging, 'doit.db'), join(staging, 'assets'))
      await this.createFullProtectionBackup()
      await this.installStaging(staging)
    } catch (error) {
      rmSync(staging, { recursive: true, force: true })
      throw error
    }
  }

  private async installStaging(staging: string): Promise<void> {
    const token = randomUUID()
    const statePath = join(this.dataDir, RESTORE_STATE)
    const state: RestoreState = {
      version: 1, phase: 'staged', hadAssets: existsSync(this.assetDir), databasePath: this.database.filePath, assetsPath: this.assetDir, stagingPath: staging,
      rollbackDatabasePath: join(this.dataDir, `.restore-old-db-${token}`), rollbackAssetsPath: join(this.dataDir, `.restore-old-assets-${token}`)
    }
    writeRestoreState(statePath, state)
    this.database.close()
    rmSync(`${state.databasePath}-wal`, { force: true }); rmSync(`${state.databasePath}-shm`, { force: true })
    try {
      renameSync(state.databasePath, state.rollbackDatabasePath); fsyncDirectory(this.dataDir)
      state.phase = 'old-db-renamed'; writeRestoreState(statePath, state)
      if (state.hadAssets) renameSync(state.assetsPath, state.rollbackAssetsPath)
      fsyncDirectory(this.dataDir); state.phase = 'old-assets-renamed'; writeRestoreState(statePath, state)
      renameSync(join(staging, 'doit.db'), state.databasePath); fsyncDirectory(this.dataDir)
      state.phase = 'new-db-installed'; writeRestoreState(statePath, state)
      renameSync(join(staging, 'assets'), state.assetsPath); fsyncDirectory(this.dataDir)
      state.phase = 'new-assets-installed'; writeRestoreState(statePath, state)
      if (!validateInstalledData(state.databasePath, state.assetsPath)) throw new AppException('BACKUP_ERROR', '恢复后的数据完整性校验失败')
      state.phase = 'verified'; writeRestoreState(statePath, state)
      app.relaunch(); setTimeout(() => app.exit(0), 100)
    } catch (error) {
      try { BackupManager.recoverInterruptedRestore(this.dataDir) } finally { app.relaunch(); setTimeout(() => app.exit(0), 100) }
      throw error
    }
  }

  private createStagingDirectory(): string {
    const staging = join(this.dataDir, `.restore-stage-${randomUUID()}`)
    mkdirSync(staging, { recursive: false })
    return staging
  }

  private async createFullProtectionBackup(): Promise<string> {
    const destination = join(this.backupDir, `protection-${dateKey(new Date())}-${Date.now()}.doit-backup`)
    await this.writeV2Archive(destination)
    return destination
  }

  private async createAutomaticBackup(kind: 'daily' | 'weekly', key: string): Promise<string> {
    const destination = join(this.backupDir, `${kind}-${key}.doit-backup`)
    await this.writeV2Archive(destination)
    return destination
  }

  private validateDatabase(file: string): void {
    const candidate = new Database(file, { readonly: true })
    try {
      if (candidate.pragma('integrity_check', { simple: true }) !== 'ok') throw new AppException('BACKUP_ERROR', '备份数据库完整性校验失败')
      if ((candidate.pragma('foreign_key_check') as unknown[]).length) throw new AppException('BACKUP_ERROR', '备份数据库外键校验失败')
      const tables = candidate.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN ('tasks','notes','lists')`).all()
      if (tables.length !== 3) throw new AppException('BACKUP_ERROR', '备份数据库结构不完整')
    } finally { candidate.close() }
  }

  private prune(kind: 'daily' | 'weekly', keep: number): void {
    const files = listBackupFileNames(this.backupDir).filter((file) => file.startsWith(`${kind}-`))
      .map((file) => ({ file, time: statSync(join(this.backupDir, file)).mtimeMs })).sort((a, b) => b.time - a.time)
    for (const item of files.slice(keep)) rmSync(join(this.backupDir, item.file), { force: true })
  }
}

function validateInstalledData(databasePath: string, assetsPath: string): boolean {
  if (!existsSync(databasePath)) return false
  let candidate: Database.Database | null = null
  try {
    candidate = new Database(databasePath, { readonly: true })
    if (candidate.pragma('integrity_check', { simple: true }) !== 'ok') return false
    if ((candidate.pragma('foreign_key_check') as unknown[]).length) return false
    const hasAssets = candidate.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assets'").get()
    if (hasAssets) {
      const rows = candidate.prepare('SELECT kind, relative_path, mime_type, size, sha256 FROM assets').all() as Array<{ kind: 'attachment' | 'font' | 'background' | 'avatar'; relative_path: string; mime_type: string; size: number; sha256: string }>
      for (const row of rows) {
        validateAssetRelativePath(row.relative_path)
        if (!row.relative_path.startsWith(`${row.kind}/`)) return false
        const file = safeChild(assetsPath, row.relative_path)
        if (!existsSync(file)) return false
        const inspected = inspectAssetFile(file, row.kind)
        if (inspected.mimeType !== row.mime_type || inspected.size !== row.size || inspected.sha256 !== row.sha256) return false
      }
    }
    return true
  } catch { return false } finally { candidate?.close() }
}

function readSchemaVersion(databasePath: string): number {
  const candidate = new Database(databasePath, { readonly: true, fileMustExist: true })
  try {
    const hasMigrations = candidate.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'").get()
    if (!hasMigrations) return 0
    return Number((candidate.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version?: number }).version ?? 0)
  } finally { candidate.close() }
}

function snapshotAssets(databasePath: string): Array<{ kind: 'attachment' | 'font' | 'background' | 'avatar'; relativePath: string; mimeType: string; size: number; sha256: string }> {
  const candidate = new Database(databasePath, { readonly: true, fileMustExist: true })
  try {
    const hasAssets = candidate.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assets'").get()
    if (!hasAssets) return []
    const rows = candidate.prepare('SELECT kind, relative_path, mime_type, size, sha256 FROM assets ORDER BY relative_path').all() as Array<{ kind: 'attachment' | 'font' | 'background' | 'avatar'; relative_path: string; mime_type: string; size: number; sha256: string }>
    for (const row of rows) {
      validateAssetRelativePath(row.relative_path)
      validatePayloadPath(`assets/${row.relative_path}`)
      if (!row.relative_path.startsWith(`${row.kind}/`) || !Number.isSafeInteger(row.size) || row.size <= 0 || !/^[a-f0-9]{64}$/.test(row.sha256)) throw new AppException('BACKUP_ERROR', '数据库资源清单无效')
    }
    if (new Set(rows.map((row) => row.relative_path)).size !== rows.length) throw new AppException('BACKUP_ERROR', '资源清单包含重复路径')
    return rows.map((row) => ({ kind: row.kind, relativePath: row.relative_path, mimeType: row.mime_type, size: row.size, sha256: row.sha256 }))
  } finally { candidate.close() }
}

function repairMissingAssetReferences(databasePath: string, assetsPath: string): void {
  const candidate = new Database(databasePath)
  try {
    const hasAssets = candidate.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assets'").get()
    if (!hasAssets) return
    const rows = candidate.prepare('SELECT id, relative_path FROM assets').all() as Array<{ id: string; relative_path: string }>
    const missing = rows.filter((row) => !existsSync(safeChild(assetsPath, row.relative_path)))
    if (!missing.length) return
    candidate.transaction(() => {
      const appearance = readAppearanceSetting(candidate)
      const profile = readProfileSetting(candidate)
      for (const row of missing) {
        candidate.prepare('DELETE FROM task_attachments WHERE asset_id = ?').run(row.id)
        if (appearance.backgroundAssetId === row.id) appearance.backgroundAssetId = null
        if (appearance.fontAssetId === row.id) { appearance.fontAssetId = null; appearance.fontFamily = 'Segoe UI Variable, Microsoft YaHei UI, sans-serif' }
        if (profile.avatarAssetId === row.id) profile.avatarAssetId = null
        candidate.prepare('DELETE FROM assets WHERE id = ?').run(row.id)
      }
      writeAppearanceSetting(candidate, appearance)
      writeProfileSetting(candidate, profile)
    })()
  } finally { candidate.close() }
}

function cleanupUnreferencedAssets(databasePath: string, assetsPath: string): void {
  const candidate = new Database(databasePath)
  const removedPaths: string[] = []
  try {
    const hasAssets = candidate.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assets'").get()
    if (!hasAssets) return
    const appearance = readAppearanceSetting(candidate)
    const profile = readProfileSetting(candidate)
    const rows = candidate.prepare('SELECT id, kind, relative_path FROM assets').all() as Array<{ id: string; kind: string; relative_path: string }>
    candidate.transaction(() => {
      for (const row of rows) {
        const attached = row.kind === 'attachment' && candidate.prepare('SELECT 1 FROM task_attachments WHERE asset_id = ? LIMIT 1').get(row.id)
        const usedByAppearance = appearance.backgroundAssetId === row.id || appearance.fontAssetId === row.id
        const usedByProfile = profile.avatarAssetId === row.id
        if (row.kind === 'font' || attached || usedByAppearance || usedByProfile) continue
        candidate.prepare('DELETE FROM task_attachments WHERE asset_id = ?').run(row.id)
        candidate.prepare('DELETE FROM assets WHERE id = ?').run(row.id)
        removedPaths.push(row.relative_path)
      }
    })()
    for (const relativePath of removedPaths) rmSync(safeChild(assetsPath, relativePath), { force: true })
    const retained = new Set((candidate.prepare('SELECT relative_path FROM assets').all() as Array<{ relative_path: string }>).map((row) => resolve(safeChild(assetsPath, row.relative_path))))
    for (const file of listFiles(assetsPath)) if (!retained.has(resolve(file))) rmSync(file, { force: true })
  } finally { candidate.close() }
}

function readAppearanceSetting(database: Database.Database): StoredAppearance {
  const row = database.prepare("SELECT value FROM settings WHERE key = 'appearance'").get() as { value?: string } | undefined
  try { return row?.value ? JSON.parse(row.value) as StoredAppearance : {} }
  catch { return {} }
}

function writeAppearanceSetting(database: Database.Database, appearance: StoredAppearance): void {
  database.prepare("INSERT INTO settings(key, value) VALUES ('appearance', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(appearance))
}

function readProfileSetting(database: Database.Database): StoredProfile {
  const row = database.prepare("SELECT value FROM settings WHERE key = 'profile'").get() as { value?: string } | undefined
  try { return row?.value ? JSON.parse(row.value) as StoredProfile : {} }
  catch { return {} }
}

function writeProfileSetting(database: Database.Database, profile: StoredProfile): void {
  database.prepare("INSERT INTO settings(key, value) VALUES ('profile', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(profile))
}

function rollbackRestore(state: RestoreState): void {
  if (existsSync(state.databasePath) && existsSync(state.rollbackDatabasePath)) rmSync(state.databasePath, { force: true })
  if (existsSync(state.assetsPath) && existsSync(state.rollbackAssetsPath)) rmSync(state.assetsPath, { recursive: true, force: true })
  if (existsSync(state.rollbackDatabasePath) && !existsSync(state.databasePath)) renameSync(state.rollbackDatabasePath, state.databasePath)
  if (state.hadAssets && existsSync(state.rollbackAssetsPath) && !existsSync(state.assetsPath)) renameSync(state.rollbackAssetsPath, state.assetsPath)
  if (!state.hadAssets && existsSync(state.assetsPath)) rmSync(state.assetsPath, { recursive: true, force: true })
}

function cleanupRestore(state: RestoreState, statePath: string): void {
  rmSync(state.rollbackDatabasePath, { force: true })
  rmSync(state.rollbackAssetsPath, { recursive: true, force: true })
  rmSync(state.stagingPath, { recursive: true, force: true })
  rmSync(statePath, { force: true })
  fsyncDirectory(dirname(statePath))
}

function validateRestoreState(dataDir: string, state: RestoreState): void {
  if (state.version !== 1 || typeof state.hadAssets !== 'boolean' || !['staged', 'old-db-renamed', 'old-assets-renamed', 'new-db-installed', 'new-assets-installed', 'verified'].includes(state.phase)) throw new AppException('BACKUP_ERROR', '恢复状态日志版本无效')
  const paths = [state.databasePath, state.assetsPath, state.stagingPath, state.rollbackDatabasePath, state.rollbackAssetsPath]
  if (paths.some((path) => typeof path !== 'string')) throw new AppException('BACKUP_ERROR', '恢复状态日志路径无效')
  if (!samePath(state.databasePath, join(dataDir, 'doit.db')) || !samePath(state.assetsPath, join(dataDir, 'assets'))) throw new AppException('BACKUP_ERROR', '恢复状态日志目标路径无效')
  if (!samePath(dirname(state.stagingPath), dataDir) || !/^\.restore-stage-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(basename(state.stagingPath))) throw new AppException('BACKUP_ERROR', '恢复状态日志暂存路径无效')
  const rollbackDatabaseMatch = /^\.restore-old-db-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(basename(state.rollbackDatabasePath))
  if (!rollbackDatabaseMatch || !samePath(dirname(state.rollbackDatabasePath), dataDir) || !samePath(state.rollbackAssetsPath, join(dataDir, `.restore-old-assets-${rollbackDatabaseMatch[1]}`))) throw new AppException('BACKUP_ERROR', '恢复状态日志回滚路径无效')
}

function samePath(left: string, right: string): boolean {
  const normalizedLeft = resolve(left)
  const normalizedRight = resolve(right)
  return process.platform === 'win32' ? normalizedLeft.toLowerCase() === normalizedRight.toLowerCase() : normalizedLeft === normalizedRight
}

function writeRestoreState(statePath: string, state: RestoreState): void {
  const temporary = `${statePath}.tmp`
  writeFileSync(temporary, JSON.stringify(state, null, 2), 'utf8'); fsyncFile(temporary)
  renameSync(temporary, statePath); fsyncDirectory(dirname(statePath))
}

function assertPayloadQuota(files: Array<{ path: string; size: number }>): void {
  if (files.some((file) => typeof file.path !== 'string' || !Number.isSafeInteger(file.size) || file.size < 0)) throw new AppException('BACKUP_ERROR', '备份文件清单字段无效')
  if (files.length > MAX_PAYLOAD_FILES || files.reduce((sum, file) => sum + file.size, 0) > MAX_PAYLOAD_BYTES) throw new AppException('BACKUP_ERROR', '备份超过 950 MB / 999 个 payload 文件限制')
  if (!files.some((file) => file.path === 'doit.db')) throw new AppException('BACKUP_ERROR', '备份缺少 doit.db')
}

export function validatePayloadPath(path: string): void {
  if (path === 'doit.db') return
  if (!path.startsWith('assets/') || /[\x00-\x1f<>:"|?*]/.test(path) || path.includes('\\') || path.split('/').some((part) => !part || part === '..' || part === '.' || /[. ]$/.test(part) || isWindowsReservedPathPart(part)) || path.endsWith('/')) throw new AppException('BACKUP_ERROR', '备份包含不安全资源路径')
}

export function safeChild(root: string, child: string): string {
  const parts = child.split('/')
  if (!child || /[\x00-\x1f<>:"|?*]/.test(child) || child.includes('\\') || child.startsWith('/') || /^[A-Za-z]:/.test(child) || parts.some((part) => !part || part === '.' || part === '..' || /[. ]$/.test(part) || isWindowsReservedPathPart(part))) throw new AppException('BACKUP_ERROR', '路径越界')
  const target = resolve(root, ...parts)
  assertInside(root, target)
  return target
}

function assertInside(root: string, target: string): void {
  const resolvedRoot = resolve(root); const resolvedTarget = resolve(target)
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(`${resolvedRoot}${sep}`)) throw new AppException('BACKUP_ERROR', '恢复路径越界')
}

function listFiles(root: string): string[] {
  if (!existsSync(root)) return []
  const result: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const target = join(root, entry.name)
    if (entry.isSymbolicLink()) throw new AppException('BACKUP_ERROR', '资源目录包含不支持的符号链接')
    if (entry.isDirectory()) result.push(...listFiles(target))
    else if (entry.isFile() && !entry.name.endsWith('.tmp')) result.push(target)
  }
  return result
}

function isBackupFileName(fileName: string): boolean {
  return fileName.endsWith('.db') || fileName.endsWith('.doit-backup')
}

function listBackupFileNames(root: string): string[] {
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && isBackupFileName(entry.name))
    .map((entry) => entry.name)
}

export function cleanupOrphanedArchiveSnapshots(root: string): void {
  if (!existsSync(root)) return
  const archiveArtifact = /^archive-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.db(?:-(?:wal|shm))?$/i
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile() && archiveArtifact.test(entry.name)) rmSync(join(root, entry.name), { force: true })
  }
}

function removeDatabaseSnapshotArtifacts(databasePath: string): void {
  rmSync(databasePath, { force: true })
  rmSync(`${databasePath}-wal`, { force: true })
  rmSync(`${databasePath}-shm`, { force: true })
}

function fsyncFile(file: string): void { const descriptor = openSync(file, 'r+'); try { fsyncSync(descriptor) } finally { closeSync(descriptor) } }
function fsyncDirectory(directory: string): void { try { const descriptor = openSync(directory, 'r'); try { fsyncSync(descriptor) } finally { closeSync(descriptor) } } catch { /* Windows may reject directory fsync. */ } }
function sha256(value: Buffer): string { return createHash('sha256').update(value).digest('hex') }
function dateKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
export function localWeekStartKey(date: Date): string {
  const start = new Date(date)
  start.setHours(12, 0, 0, 0)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return dateKey(start)
}

function isZipSymbolicLink(attributes: number): boolean {
  return ((attributes >>> 16) & 0xf000) === 0xa000
}

function writeZipAtomically(destination: string, payload: Array<{ path: string; data: Buffer }>, manifest: BackupManifest): void {
  const temporary = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.tmp`)
  const previous = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.previous`)
  const zip = new AdmZip()
  for (const item of payload) zip.addFile(item.path, item.data)
  zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
  let movedPrevious = false
  let committed = false
  try {
    zip.writeZip(temporary); fsyncFile(temporary); validateV2ArchiveFile(temporary, manifest)
    if (existsSync(destination)) { renameSync(destination, previous); movedPrevious = true }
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

export function validateV2ArchiveFile(source: string, expected: BackupManifest): void {
  if (expected.version !== 2 || !expected.files?.length) throw new AppException('BACKUP_ERROR', 'v2 备份缺少文件清单')
  assertPayloadQuota(expected.files)
  const zip = new AdmZip(source)
  const entries = zip.getEntries()
  const fileEntries = entries.filter((entry) => !entry.isDirectory)
  const names = new Set(fileEntries.map((entry) => entry.entryName))
  if (names.size !== fileEntries.length || names.size !== expected.files.length + 1 || !names.has('manifest.json')) throw new AppException('BACKUP_ERROR', '写入后的备份文件清单不一致')
  const manifestEntry = zip.getEntry('manifest.json')
  if (!manifestEntry || manifestEntry.isDirectory || manifestEntry.header.size > 5 * 1024 * 1024) throw new AppException('BACKUP_ERROR', '写入后的备份清单无效')
  const actual = JSON.parse(manifestEntry.getData().toString('utf8')) as BackupManifest
  if (actual.format !== expected.format || actual.version !== expected.version || actual.appVersion !== expected.appVersion || actual.schemaVersion !== expected.schemaVersion || actual.createdAt !== expected.createdAt || JSON.stringify(actual.files) !== JSON.stringify(expected.files)) throw new AppException('BACKUP_ERROR', '写入后的备份清单校验失败')
  for (const file of expected.files) {
    validatePayloadPath(file.path)
    const entry = zip.getEntry(file.path)
    if (!entry || entry.isDirectory || entry.header.size !== file.size) throw new AppException('BACKUP_ERROR', `写入后的备份文件 ${file.path} 大小不一致`)
    const data = entry.getData()
    if (data.byteLength !== file.size || sha256(data) !== file.sha256) throw new AppException('BACKUP_ERROR', `写入后的备份文件 ${file.path} 校验失败`)
  }
}
