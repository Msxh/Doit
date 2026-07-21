import type { AppearanceAppIcon } from './types'
import appIconColors from '../../resources/app-icon-colors.json'

export const APPEARANCE_APP_ICON_COLORS: Record<AppearanceAppIcon, string> = appIconColors

export const APPEARANCE_APP_ICON_OPTIONS = [
  ['default', '默认'],
  ['rose', '玫瑰'],
  ['sky', '晴蓝'],
  ['mint', '竹青'],
  ['amber', '杏黄'],
  ['purple', '暮山紫'],
  ['navy', '藏蓝'],
  ['night', '暗夜']
] as const satisfies ReadonlyArray<readonly [AppearanceAppIcon, string]>

export function appearanceAppIconSvg(appIcon: AppearanceAppIcon): string {
  const color = APPEARANCE_APP_ICON_COLORS[appIcon]

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="120" fill="#EAF1EF"/><rect x="4" y="4" width="504" height="504" rx="116" fill="none" stroke="#C7D4D1" stroke-width="8"/><rect x="106" y="106" width="136" height="136" rx="38" fill="${color}" fill-opacity="0.46"/><rect x="270" y="106" width="136" height="136" rx="38" fill="${color}"/><rect x="106" y="270" width="136" height="136" rx="38" fill="${color}" fill-opacity="0.68"/><rect x="270" y="270" width="136" height="136" rx="38" fill="${color}" fill-opacity="0.28"/><circle cx="338" cy="174" r="22" fill="#EAF1EF"/></svg>`
}
