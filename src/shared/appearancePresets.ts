import type { AppearanceBackgroundPreset } from './types'

export interface AppearanceBackgroundPresetOption {
  id: AppearanceBackgroundPreset
  label: string
  series: '春节系列' | '城市系列' | '摄影系列'
  background: string
}

export const APPEARANCE_BACKGROUND_PRESETS: readonly AppearanceBackgroundPresetOption[] = [
  { id: 'spring-lantern', label: '灯火新春', series: '春节系列', background: 'radial-gradient(circle at 17% 22%, #ffe09d 0 4%, transparent 4.5%), radial-gradient(circle at 79% 27%, #ffd0b0 0 6%, transparent 6.5%), linear-gradient(135deg, #f24f4b, #b31c43 58%, #6b183d)' },
  { id: 'spring-garden', label: '春日庭院', series: '春节系列', background: 'radial-gradient(ellipse at 70% 18%, #ffd5dc 0 18%, transparent 19%), radial-gradient(ellipse at 28% 78%, #f7a6b7 0 12%, transparent 13%), linear-gradient(145deg, #d95d7c, #f8a3a1 48%, #c65b89)' },
  { id: 'spring-fireworks', label: '星河贺岁', series: '春节系列', background: 'radial-gradient(circle at 19% 28%, #f8cd59 0 2%, transparent 2.5%), radial-gradient(circle at 75% 20%, #ff8e63 0 3%, transparent 3.5%), radial-gradient(circle at 58% 70%, #f7c97a 0 1.7%, transparent 2.2%), linear-gradient(145deg, #1f2c66, #563871 55%, #d55462)' },
  { id: 'city-tokyo', label: '东京', series: '城市系列', background: 'linear-gradient(150deg, #f8a6c2 0 34%, #75bdd9 35% 53%, #4c648e 54% 100%), repeating-linear-gradient(90deg, transparent 0 15%, rgb(255 255 255 / 22%) 16% 18%, transparent 19% 28%)' },
  { id: 'city-newyork', label: '纽约', series: '城市系列', background: 'linear-gradient(180deg, #f19a56 0 46%, #6f4253 47% 63%, #1f3157 64% 100%), linear-gradient(90deg, transparent 0 34%, rgb(30 39 66 / 65%) 35% 45%, transparent 46% 66%, rgb(34 41 67 / 70%) 67% 83%, transparent 84%)' },
  { id: 'city-guangzhou', label: '广州', series: '城市系列', background: 'radial-gradient(ellipse at 49% 73%, #58d6cf 0 20%, transparent 21%), linear-gradient(160deg, #175e8f, #3599b5 54%, #9bd5aa)' },
  { id: 'city-shenzhen', label: '深圳', series: '城市系列', background: 'radial-gradient(circle at 76% 25%, #f0dc71 0 10%, transparent 11%), linear-gradient(145deg, #1a765f 0 36%, #4aa779 37% 61%, #9ecf70 62% 100%)' },
  { id: 'photo-tower', label: '高楼光影', series: '摄影系列', background: 'repeating-linear-gradient(55deg, #172839 0 7px, #27445a 8px 11px, #0d1926 12px 18px)' },
  { id: 'photo-tide', label: '浩若烟海', series: '摄影系列', background: 'radial-gradient(ellipse at 34% 31%, rgb(205 227 240 / 28%) 0 14%, transparent 15%), linear-gradient(155deg, #24292f, #090d12 48%, #52616a)' },
  { id: 'photo-dune', label: '无垠广漠', series: '摄影系列', background: 'radial-gradient(ellipse at 18% 112%, #bd7046 0 48%, transparent 49%), radial-gradient(ellipse at 90% 105%, #dfaa78 0 56%, transparent 57%), linear-gradient(145deg, #e8bc94, #ba6e4a)' },
  { id: 'photo-leaves', label: '绿叶成荫', series: '摄影系列', background: 'radial-gradient(ellipse at 22% 25%, #314e45 0 12%, transparent 13%), radial-gradient(ellipse at 77% 63%, #355d50 0 16%, transparent 17%), linear-gradient(145deg, #132b2e, #315a4c)' },
  { id: 'photo-birds', label: '自由', series: '摄影系列', background: 'radial-gradient(ellipse at 32% 58%, #8aafa7 0 3%, transparent 4%), radial-gradient(ellipse at 62% 38%, #2d3f46 0 2%, transparent 3%), linear-gradient(145deg, #6f9a95, #436369)' },
  { id: 'photo-night', label: '拂晓', series: '摄影系列', background: 'radial-gradient(ellipse at 76% 84%, #b55c49 0 20%, transparent 21%), linear-gradient(160deg, #081421, #1c3147 52%, #36465e)' },
  { id: 'photo-bloom', label: '忽尔春风', series: '摄影系列', background: 'radial-gradient(circle at 43% 57%, #f9d6df 0 5%, transparent 5.5%), radial-gradient(circle at 65% 41%, #f2c6d7 0 7%, transparent 7.5%), linear-gradient(145deg, #e6f5f4, #b5d7d0)' },
  { id: 'photo-snow', label: '玄序有时', series: '摄影系列', background: 'linear-gradient(155deg, #cbddeb, #f7f9fb 48%, #9fb9d0)' },
  { id: 'photo-meadow', label: '山野千里', series: '摄影系列', background: 'linear-gradient(165deg, #99b9c2 0 22%, #d5dfbd 23% 45%, #94aa5b 46% 100%)' },
  { id: 'photo-ridge', label: '静默如谜', series: '摄影系列', background: 'linear-gradient(160deg, #aec6d0 0 35%, #637783 36% 56%, #243640 57% 100%)' }
]

export function findAppearanceBackgroundPreset(id: AppearanceBackgroundPreset | null | undefined) {
  return APPEARANCE_BACKGROUND_PRESETS.find((preset) => preset.id === id) ?? null
}
