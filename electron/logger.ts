import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import log from 'electron-log/main'

export function configureLogger(dataDir: string): void {
  const logDir = join(dataDir, 'logs')
  mkdirSync(logDir, { recursive: true })
  log.transports.file.resolvePathFn = () => join(logDir, 'doit.log')
  log.transports.file.maxSize = 2 * 1024 * 1024
  log.transports.console.level = process.env.NODE_ENV === 'development' ? 'debug' : 'warn'
  pruneLogs(logDir)
}

function pruneLogs(logDir: string): void {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
  for (const file of readdirSync(logDir)) {
    const path = join(logDir, file)
    try {
      if (statSync(path).isFile() && statSync(path).mtimeMs < cutoff) unlinkSync(path)
    } catch {
      // Logging cleanup must never prevent app startup.
    }
  }
}

export { log }

