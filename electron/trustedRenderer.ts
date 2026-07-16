import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

export function isTrustedRendererUrl(value: string, rendererFile: string, developmentUrl?: string): boolean {
  try {
    const url = new URL(value)
    if (developmentUrl) {
      const development = new URL(developmentUrl)
      if (!['http:', 'https:'].includes(development.protocol) || !LOOPBACK_HOSTS.has(development.hostname)) return false
      if (url.origin === development.origin && ['http:', 'https:'].includes(url.protocol)) return true
    }
    if (url.protocol !== 'file:') return false
    return normalizePath(fileURLToPath(url)) === normalizePath(rendererFile)
  } catch {
    return false
  }
}

function normalizePath(value: string): string {
  const normalized = resolve(value)
  return process.platform === 'win32' ? normalized.toLocaleLowerCase('en-US') : normalized
}
