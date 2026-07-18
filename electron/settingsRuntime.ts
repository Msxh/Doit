import type { SettingsPatchDTO } from '../src/shared/types'

export interface RuntimeSettingsUpdate {
  theme: boolean
  launchAtLogin: boolean
  globalShortcut: boolean
  announceShortcutFailure: boolean
}

export function getRuntimeSettingsUpdate(patch?: SettingsPatchDTO): RuntimeSettingsUpdate {
  if (!patch) {
    return { theme: true, launchAtLogin: true, globalShortcut: true, announceShortcutFailure: false }
  }
  const globalShortcut = patch.globalShortcut !== undefined
  return {
    theme: patch.theme !== undefined,
    launchAtLogin: patch.launchAtLogin !== undefined,
    globalShortcut,
    announceShortcutFailure: globalShortcut
  }
}
