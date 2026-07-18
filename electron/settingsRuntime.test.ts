// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { getRuntimeSettingsUpdate } from './settingsRuntime'

describe('runtime settings updates', () => {
  it('does not re-register a global shortcut when only appearance settings change', () => {
    expect(getRuntimeSettingsUpdate({ appearance: { colorTheme: 'rose' } })).toEqual({
      theme: false,
      launchAtLogin: false,
      globalShortcut: false,
      announceShortcutFailure: false
    })
  })

  it('only applies the native setting that was explicitly changed', () => {
    expect(getRuntimeSettingsUpdate({ theme: 'dark' })).toEqual({
      theme: true,
      launchAtLogin: false,
      globalShortcut: false,
      announceShortcutFailure: false
    })
    expect(getRuntimeSettingsUpdate({ globalShortcut: 'CommandOrControl+Alt+N' })).toEqual({
      theme: false,
      launchAtLogin: false,
      globalShortcut: true,
      announceShortcutFailure: true
    })
  })

  it('initializes every native preference without showing a renderer toast', () => {
    expect(getRuntimeSettingsUpdate()).toEqual({
      theme: true,
      launchAtLogin: true,
      globalShortcut: true,
      announceShortcutFailure: false
    })
  })
})
