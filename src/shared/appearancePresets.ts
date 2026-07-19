import type { AppearanceBackgroundPreset } from './types'

export interface AppearanceBackgroundPresetOption {
  id: AppearanceBackgroundPreset
  label: string
  series: '春节系列' | '城市系列' | '摄影系列'
  imageFile: string
  accentColor: string
  sidebarTone: 'light' | 'dark'
  backgroundPosition?: string
}

export const APPEARANCE_BACKGROUND_PRESETS: readonly AppearanceBackgroundPresetOption[] = [
  { id: 'spring-lantern', label: '灯火新春', series: '春节系列', imageFile: 'spring-lantern.webp', accentColor: '#C94E4A', sidebarTone: 'light' },
  { id: 'spring-garden', label: '春日庭院', series: '春节系列', imageFile: 'spring-garden.webp', accentColor: '#C96882', sidebarTone: 'dark' },
  { id: 'spring-fireworks', label: '星河贺岁', series: '春节系列', imageFile: 'spring-fireworks.webp', accentColor: '#D8904B', sidebarTone: 'light' },
  { id: 'city-tokyo', label: '东京', series: '城市系列', imageFile: 'city-tokyo.webp', accentColor: '#D66E89', sidebarTone: 'dark' },
  { id: 'city-newyork', label: '纽约', series: '城市系列', imageFile: 'city-newyork.webp', accentColor: '#D98256', sidebarTone: 'light' },
  { id: 'city-guangzhou', label: '广州', series: '城市系列', imageFile: 'city-guangzhou.webp', accentColor: '#258CA6', sidebarTone: 'light' },
  { id: 'city-shenzhen', label: '深圳', series: '城市系列', imageFile: 'city-shenzhen.webp', accentColor: '#2B8E72', sidebarTone: 'light' },
  { id: 'photo-tower', label: '高楼光影', series: '摄影系列', imageFile: 'photo-tower.webp', accentColor: '#7EA9C5', sidebarTone: 'light' },
  { id: 'photo-tide', label: '浩若烟海', series: '摄影系列', imageFile: 'photo-tide.webp', accentColor: '#9FC7D3', sidebarTone: 'light' },
  { id: 'photo-dune', label: '无垠广漠', series: '摄影系列', imageFile: 'photo-dune.webp', accentColor: '#B66C46', sidebarTone: 'dark' },
  { id: 'photo-leaves', label: '绿叶成荫', series: '摄影系列', imageFile: 'photo-leaves.webp', accentColor: '#69AD88', sidebarTone: 'light' },
  { id: 'photo-birds', label: '自由', series: '摄影系列', imageFile: 'photo-birds.webp', accentColor: '#5B9B91', sidebarTone: 'dark' },
  { id: 'photo-night', label: '拂晓', series: '摄影系列', imageFile: 'photo-night.webp', accentColor: '#D28E6B', sidebarTone: 'light' },
  { id: 'photo-bloom', label: '忽尔春风', series: '摄影系列', imageFile: 'photo-bloom.webp', accentColor: '#71A99D', sidebarTone: 'dark' },
  { id: 'photo-snow', label: '玄序有时', series: '摄影系列', imageFile: 'photo-snow.webp', accentColor: '#6A98BD', sidebarTone: 'dark' },
  { id: 'photo-meadow', label: '山野千里', series: '摄影系列', imageFile: 'photo-meadow.webp', accentColor: '#6F9860', sidebarTone: 'dark' },
  { id: 'photo-ridge', label: '静默如谜', series: '摄影系列', imageFile: 'photo-ridge.webp', accentColor: '#6F91A5', sidebarTone: 'light' }
]

export function findAppearanceBackgroundPreset(id: AppearanceBackgroundPreset | null | undefined) {
  return APPEARANCE_BACKGROUND_PRESETS.find((preset) => preset.id === id) ?? null
}
