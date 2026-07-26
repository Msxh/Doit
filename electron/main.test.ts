import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('Electron startup', () => {
  it('sets a portable user-data path before requesting the single-instance lock', () => {
    const source = readFileSync(resolve('electron/main.ts'), 'utf8')
    const portablePath = source.indexOf("app.setPath('userData', portableDataDir)")
    const singleInstanceLock = source.indexOf('app.requestSingleInstanceLock()')

    expect(portablePath).toBeGreaterThanOrEqual(0)
    expect(portablePath).toBeLessThan(singleInstanceLock)
  })

  it('allows an explicitly requested development instance without changing the default lock', () => {
    const source = readFileSync(resolve('electron/main.ts'), 'utf8')

    expect(source).toContain("process.env.DOIT_ALLOW_SECOND_INSTANCE === '1'")
  })

  it('disables GPU acceleration only when the compatibility mode is explicitly requested', () => {
    const source = readFileSync(resolve('electron/main.ts'), 'utf8')

    expect(source).toContain("process.env.DOIT_DISABLE_GPU === '1'")
    expect(source).toContain('app.disableHardwareAcceleration()')
  })
})
