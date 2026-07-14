import { join } from 'node:path'
import { app, BrowserWindow, globalShortcut, Menu, nativeImage, shell, Tray, type NativeImage } from 'electron'
import { BackupManager } from './backup'
import { DoitDatabase } from './database'
import { broadcast, registerIpc } from './ipc'
import { configureLogger, log } from './logger'
import { ReminderScheduler } from './reminders'
import type { EntityChangedEvent, SettingsDTO } from '../src/shared/types'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let database: DoitDatabase
let reminders: ReminderScheduler
let quitting = false

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

app.setName('Doit')
app.setAppUserModelId('com.doit.desktop')

app.whenReady().then(async () => {
  const dataDir = process.env.PORTABLE_EXECUTABLE_DIR
    ? join(process.env.PORTABLE_EXECUTABLE_DIR, 'DoitData')
    : app.getPath('userData')
  configureLogger(dataDir)
  database = new DoitDatabase(join(dataDir, 'doit.db'))

  mainWindow = createWindow()
  const backups = new BackupManager(database, dataDir)
  reminders = new ReminderScheduler(database, () => mainWindow)

  const onDataChanged = (event: EntityChangedEvent) => {
    broadcast(event)
    reminders.refresh()
    if (event.entity === 'task') updateTrayMenu()
  }

  registerIpc({
    database,
    backups,
    getWindow: () => mainWindow,
    onDataChanged,
    onSettingsChanged: applySettings
  })

  applySettings(database.getSettings())
  try {
    createTray()
  } catch (error) {
    log.error('Tray initialization failed during startup', {
      name: error instanceof Error ? error.name : 'Unknown',
      message: error instanceof Error ? error.message : String(error)
    })
    quitting = true
    app.quit()
    return
  }
  reminders.start()

  if (!database.integrityCheck()) mainWindow.webContents.once('did-finish-load', () => mainWindow?.webContents.send('doit:recovery-required'))
  backups.runAutomaticBackup().catch((error) => log.error('Automatic backup failed', { name: error instanceof Error ? error.name : 'Unknown' }))
})

app.on('second-instance', () => showWindow())
app.on('activate', () => showWindow())
app.on('before-quit', () => { quitting = true; reminders?.stop(); globalShortcut.unregisterAll() })
app.on('window-all-closed', () => { /* Tray owns the lifecycle on Windows. */ })

function resolveResourcePath(fileName: string): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'resources', fileName)
    : join(__dirname, '../../resources', fileName)
}

function loadTrayIcon(): NativeImage {
  const trayIconPath = resolveResourcePath('tray-icon.ico')
  const fallbackIconPath = resolveResourcePath('icon.ico')
  const trayIcon = nativeImage.createFromPath(trayIconPath)
  if (!trayIcon.isEmpty()) return trayIcon

  log.warn('Tray icon is unavailable; falling back to application icon', { trayIconPath, fallbackIconPath })
  const fallbackIcon = nativeImage.createFromPath(fallbackIconPath)
  if (!fallbackIcon.isEmpty()) return fallbackIcon

  throw new Error(`Tray resources are unavailable: ${trayIconPath}; ${fallbackIconPath}`)
}

function createWindow(): BrowserWindow {
  const icon = resolveResourcePath('icon.ico')
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    icon,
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
  if (process.env.ELECTRON_RENDERER_URL) window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else window.loadFile(join(__dirname, '../renderer/index.html'))
  return window
}

function createTray(): void {
  tray = new Tray(loadTrayIcon())
  tray.setToolTip('Doit')
  tray.on('double-click', showWindow)
  updateTrayMenu()
}

function updateTrayMenu(): void {
  if (!tray || !database) return
  const todayCount = database.listTasks({ view: 'today', limit: 10000 }).length
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `今天 · ${todayCount} 项`, enabled: false },
    { label: '打开 Doit', click: showWindow },
    { label: '快速添加', accelerator: 'CommandOrControl+Shift+A', click: () => { showWindow(); mainWindow?.webContents.send('doit:quick-add') } },
    { type: 'separator' },
    { label: '设置', click: () => { showWindow(); mainWindow?.webContents.send('doit:open-settings') } },
    { label: '退出', click: () => { quitting = true; app.quit() } }
  ]))
}

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.show()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.focus()
}

function applySettings(settings: SettingsDTO): void {
  app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin })
  globalShortcut.unregisterAll()
  const registered = globalShortcut.register(settings.globalShortcut, () => {
    showWindow()
    mainWindow?.webContents.send('doit:quick-add')
  })
  if (!registered) mainWindow?.webContents.send('doit:entity-changed', { entity: 'settings', id: 'shortcut-unavailable' })
}
