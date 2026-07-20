// @vitest-environment node
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'

const electronMocks = vi.hoisted(() => ({ showOpenDialog: vi.fn(), openPath: vi.fn(async () => '') }))
vi.mock('electron', () => ({
  dialog: { showOpenDialog: electronMocks.showOpenDialog },
  shell: { openPath: electronMocks.openPath }
}))

import { AssetManager } from './assets'
import { DoitDatabase } from './database'

const directories: string[] = []

afterEach(() => {
  electronMocks.showOpenDialog.mockReset()
  electronMocks.openPath.mockClear()
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

describe('AssetManager integration', () => {
  it('imports, references, opens, and removes synthetic font/background/avatar/attachment resources', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'doit-assets-integration-'))
    directories.push(dataDir)
    const sourceDir = mkdtempSync(join(tmpdir(), 'doit-assets-source-'))
    directories.push(sourceDir)
    const fontSource = join(sourceDir, 'DoitAcceptance.ttf')
    const fontData = Buffer.alloc(16)
    fontData.writeUInt32BE(0x00010000, 0)
    writeFileSync(fontSource, fontData)
    const backgroundSource = join(sourceDir, 'acceptance.png')
    writeFileSync(backgroundSource, Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]))
    const avatarSource = join(sourceDir, 'avatar.webp')
    writeFileSync(avatarSource, Buffer.from('RIFF\x00\x00\x00\x00WEBP\x00\x00\x00\x00', 'binary'))
    const attachmentSource = join(sourceDir, 'acceptance.pdf')
    writeFileSync(attachmentSource, Buffer.from('%PDF-1.7\nsynthetic acceptance payload', 'ascii'))

    const database = new DoitDatabase(join(dataDir, 'doit.db'))
    try {
      database.removeSampleWorkspace()
      const task = database.createTask({ title: '资源验收任务' })
      const manager = new AssetManager(database, dataDir)
      electronMocks.showOpenDialog
        .mockResolvedValueOnce({ canceled: false, filePaths: [fontSource] })
        .mockResolvedValueOnce({ canceled: false, filePaths: [backgroundSource] })
        .mockResolvedValueOnce({ canceled: false, filePaths: [avatarSource] })
        .mockResolvedValueOnce({ canceled: false, filePaths: [attachmentSource] })

      const font = await manager.importFont()
      const background = await manager.importBackground()
      const avatar = await manager.importAvatar()
      const attachment = await manager.importTaskAttachment(task.id)
      expect(font).toMatchObject({ kind: 'font', family: 'DoitAcceptance', mimeType: 'font/ttf' })
      expect(background).toMatchObject({ kind: 'background', mimeType: 'image/png' })
      expect(avatar).toMatchObject({ kind: 'avatar', mimeType: 'image/webp' })
      expect(attachment).toMatchObject({ taskId: task.id, name: 'acceptance.pdf', mimeType: 'application/pdf' })
      expect(manager.importedFonts()).toContainEqual(expect.objectContaining({ id: font!.id, family: 'DoitAcceptance' }))
      expect(manager.taskAttachments(task.id)).toContainEqual(expect.objectContaining({ id: attachment!.id }))
      expect(existsSync(manager.fileForAsset(font!.id))).toBe(true)
      expect(existsSync(manager.fileForAsset(background!.id))).toBe(true)
      expect(existsSync(manager.fileForAsset(avatar!.id))).toBe(true)

      await manager.open(attachment!.assetId)
      expect(electronMocks.openPath).toHaveBeenCalledOnce()
      const settings = database.getSettings()
      database.updateSettings({ appearance: { ...settings.appearance!, fontAssetId: font!.id, fontFamily: font!.family, backgroundAssetId: background!.id } })
      database.updateSettings({ profile: { ...settings.profile!, avatarAssetId: avatar!.id } })
      expect(() => manager.remove(font!.id)).toThrow('资源正在使用')
      expect(() => manager.remove(background!.id)).toThrow('资源正在使用')
      expect(() => manager.remove(avatar!.id)).toThrow('头像正在使用')

      const attachmentPath = manager.fileForAsset(attachment!.assetId)
      manager.removeTaskAttachment(attachment!.id)
      expect(existsSync(attachmentPath)).toBe(false)
      database.updateSettings({ appearance: { ...database.getSettings().appearance!, fontAssetId: null, backgroundAssetId: null } })
      database.updateSettings({ profile: { ...database.getSettings().profile!, avatarAssetId: null } })
      const fontPath = manager.fileForAsset(font!.id)
      const backgroundPath = manager.fileForAsset(background!.id)
      const avatarPath = manager.fileForAsset(avatar!.id)
      manager.remove(font!.id)
      manager.remove(background!.id)
      manager.remove(avatar!.id)
      expect(existsSync(fontPath)).toBe(false)
      expect(existsSync(backgroundPath)).toBe(false)
      expect(existsSync(avatarPath)).toBe(false)

      const systemFonts = await manager.systemFonts()
      expect(systemFonts).toEqual(expect.arrayContaining(['Segoe UI']))
      expect(systemFonts.every((family) => family.trim() === family && family.length > 0)).toBe(true)
    } finally { database.close() }
  })
})
