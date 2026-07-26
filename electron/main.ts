import { join, resolve } from 'node:path'
import { existsSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, globalShortcut, Menu, nativeImage, nativeTheme, net, protocol, shell, Tray, type NativeImage } from 'electron'
import { BackupManager } from './backup'
import { AssetManager } from './assets'
import { DoitDatabase, LATEST_SCHEMA_VERSION } from './database'
import { broadcast, registerIpc } from './ipc'
import { configureLogger, log } from './logger'
import { ReminderScheduler } from './reminders'
import { FocusScheduler } from './focusScheduler'
import { taskIdFromArguments } from './deepLinks'
import { getRuntimeSettingsUpdate } from './settingsRuntime'
import { ShortcutFailureFeedback } from './shortcutFeedback'
import { appearanceAppIconFileName } from './appearanceIcon'
import { isTrustedRendererUrl } from './trustedRenderer'
import type { AppearanceAppIcon, EntityChangedEvent, SettingsDTO, SettingsPatchDTO } from '../src/shared/types'

let mainWindow: BrowserWindow | null = null
const stickyWindows = new Map<string, BrowserWindow>()
const scopeWindows = new Map<string, BrowserWindow>()
let tray: Tray | null = null
let database: DoitDatabase
let reminders: ReminderScheduler
let focusScheduler: FocusScheduler
let quitting = false
let pendingTaskLink = taskIdFromArguments(process.argv)
let trayRefreshTimer: NodeJS.Timeout | null = null
const shortcutFailureFeedback = new ShortcutFailureFeedback()

protocol.registerSchemesAsPrivileged([{ scheme: 'doit-asset', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

const portableDataDir = process.env.PORTABLE_EXECUTABLE_DIR
  ? join(process.env.PORTABLE_EXECUTABLE_DIR, 'DoitData')
  : null
if (portableDataDir) app.setPath('userData', portableDataDir)
if (process.env.DOIT_DISABLE_GPU === '1') app.disableHardwareAcceleration()

const allowSecondInstance = process.env.DOIT_ALLOW_SECOND_INSTANCE === '1'
const gotLock = allowSecondInstance || app.requestSingleInstanceLock()
if (!gotLock) app.quit()

if (process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient('doit', process.execPath, [resolve(process.argv[1])])
else app.setAsDefaultProtocolClient('doit')

app.setName('Doit')
app.setAppUserModelId('com.doit.desktop')

app.whenReady().then(async () => {
  if (!gotLock) return
  const dataDir = app.getPath('userData')
  configureLogger(dataDir)
  BackupManager.recoverInterruptedRestore(dataDir)
  const databasePath = join(dataDir, 'doit.db')
  const existingDatabase = existsSync(databasePath) && statSync(databasePath).size > 0
  let migrationProtectionFailed = false
  if (existingDatabase) {
    try { await BackupManager.createPreflightMigrationProtectionBackup(dataDir, databasePath, LATEST_SCHEMA_VERSION) }
    catch (error) {
      migrationProtectionFailed = true
      log.error('Database migration protection failed', { name: error instanceof Error ? error.name : 'Unknown', message: error instanceof Error ? error.message : String(error) })
    }
  }
  database = new DoitDatabase(databasePath, true, false, !migrationProtectionFailed)
  const backups = new BackupManager(database, dataDir)
  const assets = new AssetManager(database, dataDir)
  protocol.handle('doit-asset', (request) => {
    try {
      const id = new URL(request.url).pathname.replace(/^\//, '')
      return net.fetch(pathToFileURL(assets.fileForAsset(id)).toString())
    } catch { return new Response('Not found', { status: 404 }) }
  })
  if (migrationProtectionFailed) database.enterRecoveryMode()
  if (!database.requiresRecovery()) {
    try {
      database.migrateToLatest(true)
    } catch (error) {
      database.enterRecoveryMode()
      log.error('Database migration protection failed', { name: error instanceof Error ? error.name : 'Unknown', message: error instanceof Error ? error.message : String(error) })
    }
  }

  mainWindow = createWindow()
  let automaticBackupInFlight: Promise<void> | null = null
  let automaticBackupPending = false
  const ensureAutomaticBackup = (): void => {
    if (database.requiresRecovery()) return
    if (automaticBackupInFlight) { automaticBackupPending = true; return }
    automaticBackupPending = false
    automaticBackupInFlight = backups.runAutomaticBackup()
      .catch((error) => log.error('Automatic backup failed', { name: error instanceof Error ? error.name : 'Unknown', message: error instanceof Error ? error.message : String(error) }))
      .finally(() => {
        automaticBackupInFlight = null
        if (automaticBackupPending) ensureAutomaticBackup()
      })
  }
  const onDataChanged = (event: EntityChangedEvent) => {
    broadcast(event)
    if (!database.requiresRecovery()) reminders?.refresh()
    if (!database.requiresRecovery() && (event.entity === 'focus' || event.entity === 'settings')) focusScheduler?.refresh()
    if (event.entity === 'task' || event.entity === 'list' || event.entity === 'settings') updateTrayMenu()
    ensureAutomaticBackup()
  }

  reminders = new ReminderScheduler(database, () => mainWindow, onDataChanged)
  focusScheduler = new FocusScheduler(database, () => mainWindow, onDataChanged)

  registerIpc({
    database,
    backups,
    assets,
    getWindow: () => mainWindow,
    openStickyTask,
    openScopeWindow,
    consumePendingTaskLink: () => {
      const taskId = pendingTaskLink
      pendingTaskLink = null
      return taskId
    },
    onDataChanged,
    onSettingsChanged: applySettings,
    isTrustedRenderer: trustedRenderer
  })

  if (!database.requiresRecovery()) applySettings(database.getSettings())
  try {
    createTray()
    scheduleTrayRefresh()
  } catch (error) {
    log.error('Tray initialization failed during startup', {
      name: error instanceof Error ? error.name : 'Unknown',
      message: error instanceof Error ? error.message : String(error)
    })
    quitting = true
    app.quit()
    return
  }
  if (!database.requiresRecovery()) reminders.start()
  if (!database.requiresRecovery()) focusScheduler.start()

  if (database.requiresRecovery() || !database.integrityCheck()) mainWindow.webContents.once('did-finish-load', () => mainWindow?.webContents.send('doit:recovery-required'))
  ensureAutomaticBackup()
})

app.on('second-instance', (_event, commandLine) => {
  showWindow()
  const taskId = taskIdFromArguments(commandLine)
  if (!taskId) return
  if (mainWindow && !mainWindow.webContents.isLoadingMainFrame()) mainWindow.webContents.send('doit:open-task', taskId)
  else pendingTaskLink = taskId
})
app.on('activate', () => showWindow())
app.on('before-quit', () => { quitting = true; if (trayRefreshTimer) clearTimeout(trayRefreshTimer); trayRefreshTimer = null; reminders?.stop(); focusScheduler?.stop(); globalShortcut.unregisterAll(); stickyWindows.clear(); scopeWindows.clear() })
app.on('window-all-closed', () => { /* Tray owns the lifecycle on Windows. */ })

function resolveResourcePath(fileName: string): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'resources', fileName)
    : join(__dirname, '../../resources', fileName)
}

function createAppearanceAppIcon(appIcon: AppearanceAppIcon): NativeImage {
  const icon = nativeImage.createFromPath(resolveResourcePath(appearanceAppIconFileName(appIcon)))
  if (!icon.isEmpty()) return icon
  return nativeImage.createFromPath(resolveResourcePath('icon.ico'))
}

function applyAppearanceAppIcon(appIcon: AppearanceAppIcon): void {
  const icon = createAppearanceAppIcon(appIcon)
  mainWindow?.setIcon(icon)
  tray?.setImage(icon)
  for (const window of stickyWindows.values()) if (!window.isDestroyed()) window.setIcon(icon)
  for (const window of scopeWindows.values()) if (!window.isDestroyed()) window.setIcon(icon)
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    icon: createAppearanceAppIcon(database.getSettings().appearance?.appIcon ?? 'default'),
    backgroundColor: '#F7F8FA',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  if (!app.isPackaged) {
    window.webContents.on('console-message', (details) => {
      if (details.level === 'warning' || details.level === 'error') {
        process.stderr.write(`[renderer:${details.level}] ${details.message} (${details.sourceId}:${details.lineNumber})\n`)
      }
    })
    window.webContents.on('preload-error', (_event, preloadPath, error) => {
      process.stderr.write(`[preload] ${preloadPath}: ${error.message}\n`)
    })
    window.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
      if (isMainFrame) process.stderr.write(`[renderer-load] ${code} ${description} ${url}\n`)
    })
  }
  window.once('ready-to-show', () => window.show())
  window.on('close', (event) => {
    if (!quitting) { event.preventDefault(); window.hide() }
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  guardRendererNavigation(window)
  loadRenderer(window)
  return window
}

function openStickyTask(taskId: string): void {
  const existing = stickyWindows.get(taskId)
  if (existing && !existing.isDestroyed()) {
    existing.show()
    if (existing.isMinimized()) existing.restore()
    existing.focus()
    return
  }

  const window = new BrowserWindow({
    width: 380,
    height: 320,
    minWidth: 320,
    minHeight: 240,
    show: false,
    frame: false,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    title: 'Doit 便签',
    icon: createAppearanceAppIcon(database.getSettings().appearance?.appIcon ?? 'default'),
    backgroundColor: '#FFFDF4',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  stickyWindows.set(taskId, window)
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    if (stickyWindows.get(taskId) === window) stickyWindows.delete(taskId)
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  guardRendererNavigation(window)
  loadRenderer(window, { stickyTask: taskId })
}

function openScopeWindow(kind: 'list' | 'tag' | 'filter', id: string): void {
  const key = `${kind}:${id}`
  const existing = scopeWindows.get(key)
  if (existing && !existing.isDestroyed()) {
    existing.show()
    if (existing.isMinimized()) existing.restore()
    existing.focus()
    return
  }

  const label = kind === 'list'
    ? database.getLists(true).lists.find((list) => list.id === id)?.name
    : kind === 'tag'
      ? database.getTags().find((tag) => tag.id === id)?.name
      : database.getFilters().find((filter) => filter.id === id)?.name
  if (!label) throw new Error(`${kind === 'list' ? '清单' : kind === 'tag' ? '标签' : '过滤器'}不存在`)

  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 820,
    minHeight: 560,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    title: `Doit · ${label}`,
    icon: createAppearanceAppIcon(database.getSettings().appearance?.appIcon ?? 'default'),
    backgroundColor: '#F7F8FA',
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--doit-scope-kind=${kind}`, `--doit-scope-id=${id}`]
    }
  })
  scopeWindows.set(key, window)
  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    if (scopeWindows.get(key) === window) scopeWindows.delete(key)
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  guardRendererNavigation(window)
  loadRenderer(window, { scopeKind: kind, scopeId: id })
}

function loadRenderer(window: BrowserWindow, query: Record<string, string> = {}): void {
  if (process.env.ELECTRON_RENDERER_URL) {
    const rendererUrl = new URL(process.env.ELECTRON_RENDERER_URL)
    if (!trustedRenderer(rendererUrl.toString())) throw new Error('ELECTRON_RENDERER_URL must use a loopback HTTP(S) origin')
    for (const [key, value] of Object.entries(query)) rendererUrl.searchParams.set(key, value)
    void window.loadURL(rendererUrl.toString())
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'), { query })
  }
}

function rendererFilePath(): string { return join(__dirname, '../renderer/index.html') }

function trustedRenderer(url: string): boolean {
  return isTrustedRendererUrl(url, rendererFilePath(), process.env.ELECTRON_RENDERER_URL)
}

function guardRendererNavigation(window: BrowserWindow): void {
  window.webContents.on('will-navigate', (event, url) => { if (!trustedRenderer(url)) event.preventDefault() })
  window.webContents.on('will-attach-webview', (event) => event.preventDefault())
}

function createTray(): void {
  tray = new Tray(createAppearanceAppIcon(database.getSettings().appearance?.appIcon ?? 'default'))
  tray.setToolTip('Doit')
  tray.on('click', showWindow)
  tray.on('double-click', showWindow)
  updateTrayMenu()
}

function updateTrayMenu(): void {
  if (!tray || !database) return
  if (database.requiresRecovery()) {
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '安全恢复模式', enabled: false },
      { label: '打开 Doit', click: showWindow },
      { type: 'separator' },
      { label: '退出', click: () => { quitting = true; app.quit() } }
    ]))
    return
  }
  const todayCount = database.getLists().smartCounts.today
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `今天 · ${todayCount} 项`, enabled: false },
    { label: '打开 Doit', click: showWindow },
    { label: '快速添加', accelerator: 'CommandOrControl+Shift+A', click: () => { showWindow(); mainWindow?.webContents.send('doit:quick-add') } },
    { type: 'separator' },
    { label: '设置', click: () => { showWindow(); mainWindow?.webContents.send('doit:open-settings') } },
    { label: '退出', click: () => { quitting = true; app.quit() } }
  ]))
}

function scheduleTrayRefresh(): void {
  if (trayRefreshTimer) clearTimeout(trayRefreshTimer)
  const nextDay = new Date()
  nextDay.setHours(24, 0, 0, 100)
  trayRefreshTimer = setTimeout(() => {
    updateTrayMenu()
    scheduleTrayRefresh()
  }, Math.max(500, nextDay.getTime() - Date.now()))
}

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.show()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.focus()
}

function applySettings(settings: SettingsDTO, patch?: SettingsPatchDTO): void {
  const runtimeUpdate = getRuntimeSettingsUpdate(patch)
  if (runtimeUpdate.theme) nativeTheme.themeSource = settings.theme
  if (runtimeUpdate.launchAtLogin) app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin })
  if (!patch || patch.appearance?.appIcon !== undefined) applyAppearanceAppIcon(settings.appearance?.appIcon ?? 'default')
  if (!runtimeUpdate.globalShortcut) return
  globalShortcut.unregisterAll()
  let registered = false
  try {
    registered = globalShortcut.register(settings.globalShortcut, () => {
      showWindow()
      mainWindow?.webContents.send('doit:quick-add')
    })
  } catch (error) {
    log.warn('Global shortcut registration failed', {
      shortcut: settings.globalShortcut,
      name: error instanceof Error ? error.name : 'Unknown',
      message: error instanceof Error ? error.message : String(error)
    })
  }
  if (shortcutFailureFeedback.shouldAnnounce(settings.globalShortcut, registered, runtimeUpdate.announceShortcutFailure)) {
    mainWindow?.webContents.send('doit:entity-changed', { entity: 'settings', id: 'shortcut-unavailable' })
  }
}
