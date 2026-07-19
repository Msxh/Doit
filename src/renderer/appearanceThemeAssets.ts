import { findAppearanceBackgroundPreset } from '../shared/appearancePresets'
import type { AppearanceBackgroundPreset } from '../shared/types'

export function resolveAppearanceImageTheme(id: AppearanceBackgroundPreset | null | undefined) {
  const preset = findAppearanceBackgroundPreset(id)
  return preset ? { ...preset, imageUrl: new URL(`themes/${preset.imageFile}`, window.location.href).href } : null
}

export const CUSTOM_IMAGE_THEME = {
  accentColor: '#5D8E84',
  sidebarTone: 'dark' as const,
  contentOpacity: 88,
  detailOpacity: 89,
  sidebarScrimOpacity: 58,
  sidebarBlur: 12,
  contentBlur: 4,
  detailBlur: 6,
  contentTint: '#F7FBF9',
  contentText: '#25352F',
  contentMuted: '#64766E',
  backgroundPosition: 'center'
}
