import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { app, dialog } from 'electron'
import AdmZip from 'adm-zip'
import Database from 'better-sqlite3'
import type { BackupInfoDTO, BackupManifest } from '../src/shared/types'
import { AppException } from './errors'
import { DoitDatabase } from './database'

export class BackupManager {
  private readonly backupDir: string

  constructor(
    private readonly database: DoitDatabase,
    private readonly dataDir: string
  ) {
    this.backupDir = join(dataDir, 'backups')
    mkdirSync(this.backupDir, { recursive: true })
  }

  async runAutomaticBackup(): Promise<void> {
    const today = dateKey(new Date())
    const existing = readdirSync(this.backupDir).some((file) => file.startsWith(`daily-${today}`))
    if (!existing) await this.createDatabaseBackup('daily')
    if (new Date().getDay() === 0) {
      const weeklyExists = readdirSync(this.backupDir).some((file) => file.startsWith(`weekly-${today}`))
      if (!weeklyExists) await this.createDatabaseBackup('weekly')
    }
    this.prune('daily', 7)
    this.prune('weekly', 4)
  }

  list(): BackupInfoDTO[] {
    return readdirSync(this.backupDir)
      .filter((file) => file.endsWith('.db'))
      .map((file) => {
        const stats = statSync(join(this.backupDir, file))
        const kind: BackupInfoDTO['kind'] = file.startsWith('weekly-') ? 'weekly' : file.startsWith('protection-') ? 'protection' : 'daily'
        return { fileName: file, createdAt: stats.birthtime.toISOString(), size: stats.size, kind }
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async export(): Promise<string | null> {
    const result = await dialog.showSaveDialog({
      title: '导出 Doit 完整备份',
      defaultPath: `Doit-${dateKey(new Date())}.doit-backup`,
      filters: [{ name: 'Doit 备份', extensions: ['doit-backup'] }]
    })
    if (result.canceled || !result.filePath) return null
    const temporary = join(this.backupDir, `export-${Date.now()}.db`)
    try {
      await this.database.backupTo(temporary)
      const manifest: BackupManifest = {
        format: 'doit-backup',
        version: 1,
        appVersion: app.getVersion(),
        schemaVersion: this.database.schemaVersion(),
        createdAt: new Date().toISOString()
      }
      const zip = new AdmZip()
      zip.addLocalFile(temporary, '', 'doit.db')
      zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
      zip.writeZip(result.filePath)
      return result.filePath
    } finally {
      rmSync(temporary, { force: true })
    }
  }

  health(): boolean {
    return this.database.integrityCheck()
  }

  async import(): Promise<boolean> {
    const result = await dialog.showOpenDialog({
      title: '导入 Doit 完整备份',
      properties: ['openFile'],
      filters: [{ name: 'Doit 备份', extensions: ['doit-backup'] }]
    })
    if (result.canceled || !result.filePaths[0]) return false
    const zip = new AdmZip(result.filePaths[0])
    const manifestEntry = zip.getEntry('manifest.json')
    const databaseEntry = zip.getEntry('doit.db')
    if (!manifestEntry || !databaseEntry) throw new AppException('BACKUP_ERROR', '备份包缺少必要文件')
    const manifest = JSON.parse(manifestEntry.getData().toString('utf8')) as BackupManifest
    if (manifest.format !== 'doit-backup' || manifest.version !== 1) throw new AppException('BACKUP_ERROR', '不支持的备份格式')
    if (manifest.schemaVersion > this.database.schemaVersion()) throw new AppException('BACKUP_ERROR', '备份来自更高版本的 Doit，请先更新应用')
    const temporary = join(this.backupDir, `import-${Date.now()}.db`)
    writeFileSync(temporary, databaseEntry.getData())
    try {
      this.validateDatabase(temporary)
      await this.createDatabaseBackup('protection')
      this.replaceAndRestart(temporary)
      return true
    } finally {
      rmSync(temporary, { force: true })
    }
  }

  async restore(fileName: string): Promise<boolean> {
    const safeName = basename(fileName)
    const source = join(this.backupDir, safeName)
    if (!existsSync(source) || !source.endsWith('.db')) throw new AppException('BACKUP_ERROR', '备份文件不存在')
    this.validateDatabase(source)
    await this.createDatabaseBackup('protection')
    this.replaceAndRestart(source)
    return true
  }

  private async createDatabaseBackup(kind: BackupInfoDTO['kind']): Promise<string> {
    const suffix = kind === 'protection' ? `${dateKey(new Date())}-${Date.now()}` : dateKey(new Date())
    const destination = join(this.backupDir, `${kind}-${suffix}.db`)
    await this.database.backupTo(destination)
    return destination
  }

  private validateDatabase(file: string): void {
    const candidate = new Database(file, { readonly: true })
    try {
      if (candidate.pragma('integrity_check', { simple: true }) !== 'ok') throw new AppException('BACKUP_ERROR', '备份数据库完整性校验失败')
      const tables = candidate.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN ('tasks','notes','lists')`).all()
      if (tables.length !== 3) throw new AppException('BACKUP_ERROR', '备份数据库结构不完整')
    } finally {
      candidate.close()
    }
  }

  private replaceAndRestart(source: string): void {
    this.database.close()
    rmSync(`${this.database.filePath}-wal`, { force: true })
    rmSync(`${this.database.filePath}-shm`, { force: true })
    copyFileSync(source, this.database.filePath)
    app.relaunch()
    setTimeout(() => app.exit(0), 100)
  }

  private prune(kind: 'daily' | 'weekly', keep: number): void {
    const files = readdirSync(this.backupDir)
      .filter((file) => file.startsWith(`${kind}-`) && file.endsWith('.db'))
      .map((file) => ({ file, time: statSync(join(this.backupDir, file)).mtimeMs }))
      .sort((a, b) => b.time - a.time)
    for (const item of files.slice(keep)) rmSync(join(this.backupDir, item.file), { force: true })
  }
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
