import type { AppearanceBackgroundPreset } from './types'

export interface AppearanceBackgroundPresetOption {
  id: AppearanceBackgroundPreset
  label: string
  series: '春节系列' | '城市系列' | '摄影系列'
  imageFile: string
  accentColor: string
  sidebarTone: 'light' | 'dark'
  contentOpacity: number
  detailOpacity: number
  sidebarScrimOpacity: number
  sidebarBlur: number
  contentBlur: number
  detailBlur: number
  contentTint: string
  contentText: string
  contentMuted: string
  backgroundPosition?: string
}

export const APPEARANCE_BACKGROUND_PRESETS: readonly AppearanceBackgroundPresetOption[] = [
  { id: 'spring-lantern', label: '灯火新春', series: '春节系列', imageFile: 'spring-lantern.webp', accentColor: '#C94E4A', sidebarTone: 'light', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 74, sidebarBlur: 16, contentBlur: 4, detailBlur: 6, contentTint: '#FFF9F5', contentText: '#382823', contentMuted: '#7D6860' },
  { id: 'spring-garden', label: '春日庭院', series: '春节系列', imageFile: 'spring-garden.webp', accentColor: '#C96882', sidebarTone: 'dark', contentOpacity: 87, detailOpacity: 88, sidebarScrimOpacity: 56, sidebarBlur: 10, contentBlur: 3, detailBlur: 4, contentTint: '#FFFAFC', contentText: '#342A31', contentMuted: '#7D6871' },
  { id: 'spring-fireworks', label: '星河贺岁', series: '春节系列', imageFile: 'spring-fireworks.webp', accentColor: '#D8904B', sidebarTone: 'light', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 76, sidebarBlur: 18, contentBlur: 4, detailBlur: 6, contentTint: '#FCFAFF', contentText: '#302A3C', contentMuted: '#736A7D' },
  { id: 'city-tokyo', label: '东京', series: '城市系列', imageFile: 'city-tokyo.webp', accentColor: '#D66E89', sidebarTone: 'dark', contentOpacity: 89, detailOpacity: 90, sidebarScrimOpacity: 54, sidebarBlur: 8, contentBlur: 3, detailBlur: 4, contentTint: '#FFF9FB', contentText: '#342A31', contentMuted: '#7D6871' },
  { id: 'city-newyork', label: '纽约', series: '城市系列', imageFile: 'city-newyork.webp', accentColor: '#D98256', sidebarTone: 'light', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 72, sidebarBlur: 16, contentBlur: 4, detailBlur: 6, contentTint: '#FFFAF7', contentText: '#382B25', contentMuted: '#806D63' },
  { id: 'city-guangzhou', label: '广州', series: '城市系列', imageFile: 'city-guangzhou.webp', accentColor: '#258CA6', sidebarTone: 'light', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 69, sidebarBlur: 14, contentBlur: 3, detailBlur: 5, contentTint: '#F7FCFD', contentText: '#23333A', contentMuted: '#62777E' },
  { id: 'city-shenzhen', label: '深圳', series: '城市系列', imageFile: 'city-shenzhen.webp', accentColor: '#2B8E72', sidebarTone: 'light', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 67, sidebarBlur: 14, contentBlur: 3, detailBlur: 5, contentTint: '#F7FCFA', contentText: '#24352F', contentMuted: '#627A70' },
  { id: 'photo-tower', label: '高楼光影', series: '摄影系列', imageFile: 'photo-tower.webp', accentColor: '#7EA9C5', sidebarTone: 'light', contentOpacity: 88, detailOpacity: 89, sidebarScrimOpacity: 78, sidebarBlur: 18, contentBlur: 6, detailBlur: 8, contentTint: '#F7F9FC', contentText: '#27323D', contentMuted: '#657687' },
  { id: 'photo-tide', label: '浩若烟海', series: '摄影系列', imageFile: 'photo-tide.webp', accentColor: '#9FC7D3', sidebarTone: 'light', contentOpacity: 85, detailOpacity: 86, sidebarScrimOpacity: 78, sidebarBlur: 18, contentBlur: 5, detailBlur: 8, contentTint: '#F4F9FA', contentText: '#203138', contentMuted: '#5D747D' },
  { id: 'photo-dune', label: '无垠广漠', series: '摄影系列', imageFile: 'photo-dune.webp', accentColor: '#B66C46', sidebarTone: 'dark', contentOpacity: 87, detailOpacity: 88, sidebarScrimOpacity: 59, sidebarBlur: 10, contentBlur: 3, detailBlur: 4, contentTint: '#FFF9F1', contentText: '#3A2E25', contentMuted: '#806C5D' },
  { id: 'photo-leaves', label: '绿叶成荫', series: '摄影系列', imageFile: 'photo-leaves.webp', accentColor: '#69AD88', sidebarTone: 'light', contentOpacity: 82, detailOpacity: 84, sidebarScrimOpacity: 80, sidebarBlur: 20, contentBlur: 5, detailBlur: 8, contentTint: '#F2FAF6', contentText: '#1E342C', contentMuted: '#5B7569' },
  { id: 'photo-birds', label: '自由', series: '摄影系列', imageFile: 'photo-birds.webp', accentColor: '#5B9B91', sidebarTone: 'dark', contentOpacity: 85, detailOpacity: 86, sidebarScrimOpacity: 52, sidebarBlur: 10, contentBlur: 3, detailBlur: 4, contentTint: '#F6FCFA', contentText: '#243730', contentMuted: '#60786E' },
  { id: 'photo-night', label: '拂晓', series: '摄影系列', imageFile: 'photo-night.webp', accentColor: '#D28E6B', sidebarTone: 'light', contentOpacity: 87, detailOpacity: 88, sidebarScrimOpacity: 78, sidebarBlur: 18, contentBlur: 6, detailBlur: 8, contentTint: '#F7F9FC', contentText: '#27313D', contentMuted: '#65717F' },
  { id: 'photo-bloom', label: '忽尔春风', series: '摄影系列', imageFile: 'photo-bloom.webp', accentColor: '#71A99D', sidebarTone: 'dark', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 57, sidebarBlur: 10, contentBlur: 3, detailBlur: 4, contentTint: '#FFFCFA', contentText: '#303832', contentMuted: '#6E786D' },
  { id: 'photo-snow', label: '玄序有时', series: '摄影系列', imageFile: 'photo-snow.webp', accentColor: '#6A98BD', sidebarTone: 'dark', contentOpacity: 86, detailOpacity: 87, sidebarScrimOpacity: 54, sidebarBlur: 8, contentBlur: 2, detailBlur: 3, contentTint: '#FAFCFF', contentText: '#2A3541', contentMuted: '#687888' },
  { id: 'photo-meadow', label: '山野千里', series: '摄影系列', imageFile: 'photo-meadow.webp', accentColor: '#6F9860', sidebarTone: 'dark', contentOpacity: 85, detailOpacity: 86, sidebarScrimOpacity: 56, sidebarBlur: 10, contentBlur: 3, detailBlur: 4, contentTint: '#F8FCF7', contentText: '#29362A', contentMuted: '#667763' },
  { id: 'photo-ridge', label: '静默如谜', series: '摄影系列', imageFile: 'photo-ridge.webp', accentColor: '#6F91A5', sidebarTone: 'light', contentOpacity: 87, detailOpacity: 88, sidebarScrimOpacity: 77, sidebarBlur: 18, contentBlur: 5, detailBlur: 8, contentTint: '#F6F9FB', contentText: '#26343C', contentMuted: '#62747E' }
]

export function findAppearanceBackgroundPreset(id: AppearanceBackgroundPreset | null | undefined) {
  return APPEARANCE_BACKGROUND_PRESETS.find((preset) => preset.id === id) ?? null
}
