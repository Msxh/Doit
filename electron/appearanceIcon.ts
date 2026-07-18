import type { AppearanceAppIcon } from '../src/shared/types'

const iconColors: Record<AppearanceAppIcon, string> = {
  default: '#3974F6',
  rose: '#D85F73',
  sky: '#557AF4',
  mint: '#36C5AA',
  amber: '#EDAA50',
  purple: '#9476D3',
  navy: '#354A78',
  night: '#273142'
}

export function appearanceAppIconSvg(appIcon: AppearanceAppIcon): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="124" fill="${iconColors[appIcon]}"/><path d="M142 263l70 70 158-168" fill="none" stroke="#fff" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/><path d="M143 151h125" fill="none" stroke="#CFE0FF" stroke-width="38" stroke-linecap="round"/></svg>`
}
