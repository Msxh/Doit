// @vitest-environment node
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import AdmZip from 'adm-zip'
import type { BackupManifest } from '../src/shared/types'
import { AssetManager, inspectAssetFile, validateAssetRelativePath } from './assets'
import { BackupManager, cleanupOrphanedArchiveSnapshots, localWeekStartKey, safeChild, validatePayloadPath, validateV2ArchiveFile } from './backup'

const directories: string[] = []

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('resource and backup path security', () => {
  it('uses the local Monday as a stable weekly backup key', () => {
    const sunday = new Date(2026, 6, 19, 23, 30)
    expect(localWeekStartKey(sunday)).toBe('2026-07-13')
    expect(localWeekStartKey(new Date(2026, 6, 20, 0, 30))).toBe('2026-07-20')
    expect(sunday.getDate()).toBe(19)
  })

  it('accepts generated asset paths and rejects absolute, nested, and traversal paths', () => {
    expect(() => validateAssetRelativePath('attachment/6f5d23ef.pdf')).not.toThrow()
    expect(() => validateAssetRelativePath('avatar/profile.webp')).not.toThrow()
    for (const value of ['../outside', 'attachment/../outside', 'C:/outside.txt', '/outside.txt', 'attachment//file.txt', 'attachment/nested/file.txt', 'attachment/file.txt:stream', 'attachment/CON.txt', 'unknown/file.txt', 'font\\file.ttf']) {
      expect(() => validateAssetRelativePath(value), value).toThrow('资源路径无效')
    }

    const dataDir = mkdtempSync(join(tmpdir(), 'doit-assets-path-'))
    directories.push(dataDir)
    const manager = new AssetManager({} as never, dataDir)
    expect(manager.assetPath('font/custom.ttf')).toBe(resolve(dataDir, 'assets', 'font', 'custom.ttf'))
  })

  it('validates resource contents and hashes the accepted payload', () => {
    const root = mkdtempSync(join(tmpdir(), 'doit-assets-inspect-'))
    directories.push(root)
    const png = join(root, 'background.png')
    const payload = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00])
    writeFileSync(png, payload)
    expect(inspectAssetFile(png, 'background')).toEqual({
      extension: '.png',
      mimeType: 'image/png',
      size: payload.byteLength,
      sha256: createHash('sha256').update(payload).digest('hex')
    })
    expect(inspectAssetFile(png, 'avatar')).toMatchObject({ extension: '.png', mimeType: 'image/png', size: payload.byteLength })
    const disguised = join(root, 'background.jpg')
    writeFileSync(disguised, payload)
    expect(() => inspectAssetFile(disguised, 'background')).toThrow('扩展名与文件内容不一致')
    expect(inspectAssetFile(disguised, 'avatar')).toMatchObject({ extension: '.png', mimeType: 'image/png' })
    const jpegNamedPng = join(root, 'avatar-mislabeled.png')
    writeFileSync(jpegNamedPng, Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]))
    expect(inspectAssetFile(jpegNamedPng, 'avatar')).toMatchObject({ extension: '.jpg', mimeType: 'image/jpeg' })
    const fakeImage = join(root, 'fake.png')
    writeFileSync(fakeImage, Buffer.from('not an image'))
    expect(() => inspectAssetFile(fakeImage, 'avatar')).toThrow('仅支持 PNG、JPEG、WebP、BMP')
    const animatedPng = join(root, 'animated.png')
    const animationChunk = Buffer.alloc(20)
    animationChunk.writeUInt32BE(8, 0)
    animationChunk.write('acTL', 4, 'ascii')
    writeFileSync(animatedPng, Buffer.concat([payload.subarray(0, 8), animationChunk]))
    expect(() => inspectAssetFile(animatedPng, 'avatar')).toThrow('仅支持静态图片')
    const animatedWebp = join(root, 'animated.webp')
    const webpPayload = Buffer.alloc(30)
    webpPayload.write('RIFF', 0, 'ascii')
    webpPayload.writeUInt32LE(22, 4)
    webpPayload.write('WEBP', 8, 'ascii')
    webpPayload.write('VP8X', 12, 'ascii')
    webpPayload.writeUInt32LE(10, 16)
    webpPayload[20] = 0x02
    writeFileSync(animatedWebp, webpPayload)
    expect(() => inspectAssetFile(animatedWebp, 'avatar')).toThrow('仅支持静态图片')
    const oversizedAvatar = join(root, 'avatar.png')
    writeFileSync(oversizedAvatar, Buffer.alloc(10 * 1024 * 1024 + 1))
    expect(() => inspectAssetFile(oversizedAvatar, 'avatar')).toThrow('10 MB')
  })

  it('lists and restores only ordinary backup files from the backup directory', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'doit-backup-files-'))
    directories.push(dataDir)
    const manager = new BackupManager({} as never, dataDir)
    mkdirSync(join(dataDir, 'backups', 'daily-fake.doit-backup'))
    writeFileSync(join(dataDir, 'backups', 'daily-real.db'), Buffer.from('not a database'))
    expect(manager.list().map((backup) => backup.fileName)).toEqual(['daily-real.db'])
    await expect(manager.restore('../daily-real.db')).rejects.toThrow('备份文件名无效')
    await expect(manager.restore('daily-fake.doit-backup')).rejects.toThrow('备份文件不是普通文件')
  })

  it('removes only orphaned internal archive snapshots and their SQLite sidecars', () => {
    const root = mkdtempSync(join(tmpdir(), 'doit-backup-orphans-'))
    directories.push(root)
    const token = '384c1f0b-1239-4d54-92f6-367d8207ab79'
    for (const suffix of ['.db', '.db-wal', '.db-shm']) writeFileSync(join(root, `archive-${token}${suffix}`), suffix)
    const retained = ['daily-2026-07-17.doit-backup', 'archive-not-a-uuid.db-wal', `manual-${token}.db-shm`]
    for (const name of retained) writeFileSync(join(root, name), name)

    cleanupOrphanedArchiveSnapshots(root)

    for (const suffix of ['.db', '.db-wal', '.db-shm']) expect(existsSync(join(root, `archive-${token}${suffix}`))).toBe(false)
    for (const name of retained) expect(existsSync(join(root, name))).toBe(true)
  })

  it('keeps every backup payload beneath its staging directory', () => {
    const root = mkdtempSync(join(tmpdir(), 'doit-backup-path-'))
    directories.push(root)
    mkdirSync(join(root, 'assets'), { recursive: true })
    expect(safeChild(root, 'assets/background/image.png')).toBe(resolve(root, 'assets', 'background', 'image.png'))
    expect(() => safeChild(root, '../outside')).toThrow('路径越界')
    expect(() => safeChild(root, 'C:/outside')).toThrow('路径越界')
    expect(() => validatePayloadPath('assets/background/image.png')).not.toThrow()
    for (const value of ['outside.txt', 'assets/../outside', 'assets//file', 'assets/file.txt:stream', 'assets/background/NUL.png', 'assets\\file']) expect(() => validatePayloadPath(value), value).toThrow('不安全资源路径')
    expect(() => safeChild(root, 'assets/COM1.txt')).toThrow('路径越界')
  })

  it('reopens a written v2 archive and verifies its manifest payload', () => {
    const root = mkdtempSync(join(tmpdir(), 'doit-backup-verify-'))
    directories.push(root)
    const archive = join(root, 'backup.doit-backup')
    const database = Buffer.from('sqlite snapshot')
    const manifest: BackupManifest = {
      format: 'doit-backup', version: 2, appVersion: 'test', schemaVersion: 7, createdAt: '2026-07-16T00:00:00.000Z',
      files: [{ path: 'doit.db', size: database.byteLength, sha256: createHash('sha256').update(database).digest('hex') }]
    }
    const zip = new AdmZip()
    zip.addFile('doit.db', database)
    zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest), 'utf8'))
    zip.writeZip(archive)
    expect(() => validateV2ArchiveFile(archive, manifest)).not.toThrow()
    expect(() => validateV2ArchiveFile(archive, { ...manifest, createdAt: '2026-07-17T00:00:00.000Z' })).toThrow('清单校验失败')
  })

  it('rejects a restore journal that aliases the whole data directory as assets', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'doit-restore-state-'))
    directories.push(dataDir)
    const token = '12345678-1234-4123-8123-123456789abc'
    writeFileSync(join(dataDir, 'restore-state.json'), JSON.stringify({
      version: 1,
      phase: 'old-assets-renamed',
      hadAssets: true,
      databasePath: join(dataDir, 'doit.db'),
      assetsPath: dataDir,
      stagingPath: join(dataDir, `.restore-stage-${token}`),
      rollbackDatabasePath: join(dataDir, `.restore-old-db-${token}`),
      rollbackAssetsPath: join(dataDir, `.restore-old-assets-${token}`)
    }))
    expect(() => BackupManager.recoverInterruptedRestore(dataDir)).toThrow('目标路径无效')
    expect(existsSync(dataDir)).toBe(true)
  })
})
