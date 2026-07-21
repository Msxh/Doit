import type { AppearanceAppIcon } from '../src/shared/types'

export { appearanceAppIconSvg } from '../src/shared/appearanceAppIcon'

export function appearanceAppIconFileName(appIcon: AppearanceAppIcon): string {
  return `generated/app-icons/${appIcon}.ico`
}
