import { createHash, randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, fsyncSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs'
import { basename, extname, join, resolve, sep } from 'node:path'
import { dialog, shell } from 'electron'
import type { AssetDTO, AttachmentDTO, FontAssetDTO } from '../src/shared/types'
import { AppException } from './errors'
import { DoitDatabase } from './database'
import { log } from './logger'
import { isWindowsReservedPathPart } from './windowsPaths'

const MAX_FILE_COUNT = 999
const MAX_PAYLOAD_BYTES = 950 * 1024 * 1024
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024
const MAX_FONT_BYTES = 20 * 1024 * 1024
const MAX_BACKGROUND_BYTES = 50 * 1024 * 1024
const MAX_AVATAR_BYTES = 10 * 1024 * 1024

export type ImportKind = 'attachment' | 'font' | 'background' | 'avatar'

export interface InspectedFile {
  extension: string
  mimeType: string
  size: number
  sha256: string
}

export class AssetManager {
  private readonly assetDir: string

  constructor(private readonly database: DoitDatabase, private readonly dataDir: string) {
    this.assetDir = join(dataDir, 'assets')
    mkdirSync(this.assetDir, { recursive: true })
  }

  taskAttachments(taskId: string): AttachmentDTO[] {
    return this.database.taskAttachments(taskId)
  }

  async importTaskAttachment(taskId: string): Promise<AttachmentDTO | null> {
    const result = await dialog.showOpenDialog({ title: '添加附件', properties: ['openFile'] })
    const source = result.filePaths[0]
    if (result.canceled || !source) return null
    const asset = this.importFile(source, 'attachment')
    try { return this.database.attachAssetToTask(taskId, asset.id, basename(source)) }
    catch (error) { this.removeUnreferencedAsset(asset); throw error }
  }

  async importBackground(): Promise<AssetDTO | null> {
    const result = await dialog.showOpenDialog({
      title: '选择背景图片', properties: ['openFile'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }]
    })
    const source = result.filePaths[0]
    if (result.canceled || !source) return null
    return this.importFile(source, 'background')
  }

  async importAvatar(): Promise<AssetDTO | null> {
    const result = await dialog.showOpenDialog({
      title: '选择头像图片', properties: ['openFile'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }]
    })
    const source = result.filePaths[0]
    if (result.canceled || !source) return null
    return this.importFile(source, 'avatar')
  }

  async importFont(): Promise<FontAssetDTO | null> {
    const result = await dialog.showOpenDialog({
      title: '导入字体', properties: ['openFile'], filters: [{ name: '字体', extensions: ['ttf', 'otf'] }]
    })
    const source = result.filePaths[0]
    if (result.canceled || !source) return null
    const family = basename(source, extname(source)).trim()
    const asset = this.importFile(source, 'font', { family })
    return { ...asset, kind: 'font', family }
  }

  importedFonts(): FontAssetDTO[] {
    return this.database.listImportedFonts()
  }

  async systemFonts(): Promise<string[]> {
    try {
      const moduleName = 'font-list'
      const loaded = await import(moduleName) as unknown as { getFonts?: (options?: { disableQuoting?: boolean }) => Promise<string[]>; default?: { getFonts?: (options?: { disableQuoting?: boolean }) => Promise<string[]> } }
      const getFonts = loaded.getFonts ?? loaded.default?.getFonts
      if (!getFonts) throw new Error('font-list getFonts is unavailable')
      const fonts = await getFonts({ disableQuoting: true })
      return [...new Set(fonts.map((font) => font.replace(/^['"]|['"]$/g, '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b))
    } catch {
      return ['Segoe UI Variable', 'Microsoft YaHei UI', 'Segoe UI']
    }
  }

  remove(id: string): void {
    const asset = this.database.removeAsset(id)
    this.removeStoredFiles([asset])
  }

  fileForAsset(id: string): string {
    const file = this.assetPath(this.database.getAsset(id).relativePath)
    if (!existsSync(file) || !lstatSync(file).isFile() || lstatSync(file).isSymbolicLink()) throw new AppException('NOT_FOUND', '资源文件不存在')
    assertRealPathInside(this.assetDir, file)
    return file
  }

  async open(id: string): Promise<void> {
    const error = await shell.openPath(this.fileForAsset(id))
    if (error) throw new AppException('PERMISSION_ERROR', `无法打开附件：${error}`)
  }

  removeTaskAttachment(id: string): string {
    const result = this.database.removeTaskAttachment(id)
    if (result.asset) this.removeStoredFiles([result.asset])
    return result.taskId
  }

  removeStoredFiles(assets: AssetDTO[]): void {
    for (const asset of assets) {
      try { this.removeAssetFile(asset.relativePath) }
      catch (error) {
        log.warn('Unreferenced asset file cleanup failed', {
          assetId: asset.id,
          relativePath: asset.relativePath,
          name: error instanceof Error ? error.name : 'Unknown',
          message: error instanceof Error ? error.message : String(error)
        })
      }
    }
  }

  assetPath(relativePath: string): string {
    validateAssetRelativePath(relativePath)
    const target = resolve(this.assetDir, ...relativePath.split('/'))
    const root = resolve(this.assetDir)
    if (target !== root && !target.startsWith(`${root}${sep}`)) throw new AppException('PERMISSION_ERROR', '资源路径越界')
    return target
  }

  private importFile(source: string, kind: ImportKind, metadata: Record<string, unknown> = {}): AssetDTO {
    const inspected = inspectAssetFile(source, kind)
    this.assertQuota(inspected.size)
    const directory = join(this.assetDir, kind)
    mkdirSync(directory, { recursive: true })
    assertRealPathInside(this.assetDir, directory)
    const relativePath = `${kind}/${randomUUID()}${inspected.extension}`
    const destination = this.assetPath(relativePath)
    const temporary = `${destination}.tmp`
    let created: AssetDTO | null = null
    try {
      copyFileSync(source, temporary)
      fsyncFile(temporary)
      const copied = inspectAssetFile(temporary, kind, inspected.extension)
      if (copied.size !== inspected.size || copied.sha256 !== inspected.sha256) throw new AppException('PERMISSION_ERROR', '资源复制校验失败')
      renameSync(temporary, destination)
      const asset = this.database.createAsset({ kind, relativePath, originalName: basename(source), mimeType: inspected.mimeType, size: inspected.size, sha256: inspected.sha256 }, metadata)
      created = asset
      this.assertQuota(0)
      return asset
    } catch (error) {
      if (created) { try { this.database.removeAsset(created.id) } catch { /* Preserve the original error. */ } }
      rmSync(temporary, { force: true })
      this.removeAssetFile(relativePath)
      throw error
    }
  }

  private assertQuota(incomingBytes: number): void {
    const files = listFiles(this.assetDir)
    const payloadCount = 1 + files.length + (incomingBytes > 0 ? 1 : 0)
    const payloadBytes = (existsSync(this.database.filePath) ? statSync(this.database.filePath).size : 0) + files.reduce((sum, file) => sum + statSync(file).size, 0) + incomingBytes
    if (payloadCount > MAX_FILE_COUNT || payloadBytes > MAX_PAYLOAD_BYTES) throw new AppException('CONFLICT', '本地数据已达到 950 MB / 999 文件配额')
  }

  private removeUnreferencedAsset(asset: AssetDTO): void {
    try { this.database.removeAsset(asset.id) } finally { this.removeStoredFiles([asset]) }
  }

  private removeAssetFile(relativePath: string): void {
    const file = this.assetPath(relativePath)
    if (!existsSync(file)) return
    if (lstatSync(file).isSymbolicLink()) throw new AppException('PERMISSION_ERROR', '拒绝操作符号链接资源')
    assertRealPathInside(this.assetDir, file)
    rmSync(file, { force: true })
  }
}

export function validateAssetRelativePath(relativePath: string): void {
  const parts = relativePath.split('/')
  if (!relativePath || /[\x00-\x1f<>:"|?*]/.test(relativePath) || relativePath.includes('\\') || relativePath.startsWith('/') || /^[A-Za-z]:/.test(relativePath)
    || parts.length !== 2 || !['attachment', 'font', 'background', 'avatar'].includes(parts[0]) || parts.some((part) => !part || part === '.' || part === '..' || /[. ]$/.test(part) || isWindowsReservedPathPart(part))) {
    throw new AppException('PERMISSION_ERROR', '资源路径无效')
  }
}

function assertRealPathInside(root: string, target: string): void {
  const resolvedRoot = realpathSync(root)
  const resolvedTarget = realpathSync(target)
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(`${resolvedRoot}${sep}`)) throw new AppException('PERMISSION_ERROR', '资源路径越界')
}

export function inspectAssetFile(file: string, kind: ImportKind, expectedExtension?: string): InspectedFile {
  const stats = statSync(file)
  if (!stats.isFile()) throw new AppException('VALIDATION_ERROR', '请选择普通文件')
  const max = kind === 'background' ? MAX_BACKGROUND_BYTES : kind === 'avatar' ? MAX_AVATAR_BYTES : kind === 'font' ? MAX_FONT_BYTES : MAX_ATTACHMENT_BYTES
  if (stats.size <= 0 || stats.size > max) throw new AppException('VALIDATION_ERROR', `文件大小必须在 1 字节到 ${max / 1024 / 1024} MB 之间`)
  const extension = expectedExtension ?? extname(file).toLowerCase()
  const data = readFileSync(file)
  const header = data.subarray(0, 16)
  const mimeType = detectMime(extension, header, kind)
  if (kind === 'avatar') assertStaticAvatar(data, mimeType)
  const sha256 = createHash('sha256').update(data).digest('hex')
  const storedExtension = kind === 'avatar' ? extensionForRasterMime(mimeType) : extension
  return { extension: storedExtension, mimeType, size: stats.size, sha256 }
}

function extensionForRasterMime(mimeType: string): string {
  if (mimeType === 'image/png') return '.png'
  if (mimeType === 'image/jpeg') return '.jpg'
  if (mimeType === 'image/webp') return '.webp'
  if (mimeType === 'image/bmp') return '.bmp'
  throw new AppException('VALIDATION_ERROR', '不支持的头像图片格式')
}

function assertStaticAvatar(data: Buffer, mimeType: string): void {
  if (mimeType === 'image/png') {
    for (let offset = 8; offset + 12 <= data.length;) {
      const length = data.readUInt32BE(offset)
      const nextOffset = offset + 12 + length
      if (!Number.isSafeInteger(nextOffset) || nextOffset > data.length) break
      if (data.toString('ascii', offset + 4, offset + 8) === 'acTL') throw new AppException('VALIDATION_ERROR', '头像仅支持静态图片')
      offset = nextOffset
    }
  }
  if (mimeType === 'image/webp') {
    for (let offset = 12; offset + 8 <= data.length;) {
      const chunk = data.toString('ascii', offset, offset + 4)
      const length = data.readUInt32LE(offset + 4)
      const payloadOffset = offset + 8
      const nextOffset = payloadOffset + length + (length % 2)
      if (!Number.isSafeInteger(nextOffset) || nextOffset > data.length) break
      if (chunk === 'ANIM' || chunk === 'ANMF' || (chunk === 'VP8X' && length > 0 && (data[payloadOffset] & 0x02) !== 0)) {
        throw new AppException('VALIDATION_ERROR', '头像仅支持静态图片')
      }
      offset = nextOffset
    }
  }
}

function detectMime(extension: string, header: Buffer, kind: ImportKind): string {
  const ascii = header.toString('ascii')
  const isPng = header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
  const isJpeg = header[0] === 0xFF && header[1] === 0xD8 && header[2] === 0xFF
  const isWebp = ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP'
  const isBmp = ascii.startsWith('BM')
  const imageMime = isPng ? 'image/png' : isJpeg ? 'image/jpeg' : isWebp ? 'image/webp' : isBmp ? 'image/bmp' : null
  const expectedImageMime = extension === '.png' ? 'image/png' : ['.jpg', '.jpeg'].includes(extension) ? 'image/jpeg' : extension === '.webp' ? 'image/webp' : extension === '.bmp' ? 'image/bmp' : null
  if (kind === 'avatar') {
    if (!expectedImageMime || !imageMime) throw new AppException('VALIDATION_ERROR', '头像仅支持 PNG、JPEG、WebP、BMP 图片')
    return imageMime
  }
  if (kind === 'background') {
    if (!expectedImageMime || imageMime !== expectedImageMime) throw new AppException('VALIDATION_ERROR', '图片扩展名与文件内容不一致')
    return expectedImageMime
  }
  if (kind === 'font') {
    const mime = extension === '.otf' && ascii.startsWith('OTTO') ? 'font/otf'
      : extension === '.ttf' && (header.readUInt32BE(0) === 0x00010000 || ascii.startsWith('true')) ? 'font/ttf' : null
    if (!mime) throw new AppException('VALIDATION_ERROR', '字体扩展名与文件头不一致')
    return mime
  }
  if (imageMime) return imageMime
  if (extension === '.pdf' && ascii.startsWith('%PDF-')) return 'application/pdf'
  if (['.zip', '.docx', '.xlsx', '.pptx'].includes(extension) && header[0] === 0x50 && header[1] === 0x4B) return extension === '.zip' ? 'application/zip' : 'application/vnd.openxmlformats-officedocument'
  if (['.txt', '.md', '.csv', '.json', '.ics'].includes(extension) && !header.includes(0)) return 'text/plain'
  throw new AppException('VALIDATION_ERROR', '不支持的附件格式或文件头不匹配')
}

function listFiles(root: string): string[] {
  if (!existsSync(root)) return []
  const result: string[] = []
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const target = join(root, entry.name)
    if (entry.isDirectory()) result.push(...listFiles(target))
    else if (entry.isFile() && !entry.name.endsWith('.tmp')) result.push(target)
  }
  return result
}

function fsyncFile(file: string): void {
  const descriptor = openSync(file, 'r+')
  try { fsyncSync(descriptor) } finally { closeSync(descriptor) }
}
