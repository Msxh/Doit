// @vitest-environment node
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AssetManager, validateAssetRelativePath } from './assets'
import { BackupManager, safeChild, validatePayloadPath } from './backup'

const directories: string[] = []

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('resource and backup path security', () => {
  it('accepts generated asset paths and rejects absolute, nested, and traversal paths', () => {
    expect(() => validateAssetRelativePath('attachment/6f5d23ef.pdf')).not.toThrow()
    for (const value of ['../outside', 'attachment/../outside', 'C:/outside.txt', '/outside.txt', 'attachment//file.txt', 'attachment/nested/file.txt', 'attachment/file.txt:stream', 'attachment/CON.txt', 'unknown/file.txt', 'font\\file.ttf']) {
      expect(() => validateAssetRelativePath(value), value).toThrow('资源路径无效')
    }

    const dataDir = mkdtempSync(join(tmpdir(), 'doit-assets-path-'))
    directories.push(dataDir)
    const manager = new AssetManager({} as never, dataDir)
    expect(manager.assetPath('font/custom.ttf')).toBe(resolve(dataDir, 'assets', 'font', 'custom.ttf'))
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
